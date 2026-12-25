/*
 * KinetikPulse · Sesión de gimnasio
 * Biblioteca, registro de series con teclado propio, deshacer y descanso.
 */
(function () {
  'use strict';

  const KP = window.KP;
  const U = KP.util;
  const esc = U.esc;
  KP.actions = KP.actions || {};

  /* ─────────────────────────────── Estado local ─────────────────────────────── */

  const drafts = new Map();     // borradores por sessionExercise
  let focusId = null;           // ejercicio expandido
  let lastUndo = null;          // { seId, setId }
  let rest = null;              // estado del descanso

  const active = () => KP.activeSession();
  const goSession = () => { if (location.hash === '#/sesion') KP.render(); else location.hash = '#/sesion'; };

  function getDraft(se) {
    if (drafts.has(se.id)) return drafts.get(se.id);
    const ex = KP.byId(se.exerciseId);
    const ownLast = se.series.length ? se.series[se.series.length - 1] : null;
    const prev = KP.lastPerformance(se.exerciseId);
    const prevLast = prev && prev.series.length ? prev.series[prev.series.length - 1] : null;
    const src = ownLast || prevLast || {};
    const isTime = ex && ex.tipo === 'tiempo';
    const isDistance = ex && ex.tipo === 'distancia_tiempo';
    const draft = {
      weight: Number(src.pesoKg) || 0,
      reps: Number(src.reps) || (isTime || isDistance ? 0 : 8),
      time: Number(src.tiempoSeg) || (isTime ? 60 : 0),
      dist: Number(src.distanciaM) || 0
    };
    drafts.set(se.id, draft);
    return draft;
  }

  /* ─────────────────────────────── Descanso inteligente ─────────────────────────────── */

  function restSeconds(exerciseId) {
    const remembered = KP.state.restMemory[exerciseId];
    if (remembered) return remembered;
    const ex = KP.byId(exerciseId);
    return (ex && ex.descanso) || KP.state.settings.descansoDefectoSeg || 90;
  }

  function rememberRest(exerciseId, seconds) {
    KP.state.restMemory[exerciseId] = Math.round(seconds);
    KP.store.save();
  }

  const PRESETS = [30, 60, 90, 120, 150, 180];

  function startRest(opts) {
    cancelRest();
    const ex = KP.byId(opts.exerciseId);
    const seconds = restSeconds(opts.exerciseId);
    const root = document.getElementById('overlayRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'rest-overlay';
    el.id = 'restOverlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Descanso entre series');
    el.innerHTML =
      '<div class="rest-inner">' +
        '<div class="rest-top">' +
          '<div class="rest-ex">' +
            '<div class="rest-label">Descanso</div>' +
            '<h2>' + esc(ex ? KP.baseName(ex) : 'Serie') + '</h2>' +
            '<p>' + (opts.lastLabel ? 'Última serie: ' + esc(opts.lastLabel) : 'Recupera y vuelve más fuerte') + '</p>' +
          '</div>' +
          '<button type="button" class="icon-btn" data-rest="close" aria-label="Cerrar descanso">✕</button>' +
        '</div>' +
        '<div class="rest-ring" id="restRing">' +
          '<div>' +
            '<div class="rest-time" id="restTime" aria-live="off">' + U.fmtClock(seconds) + '</div>' +
            '<div class="rest-state" id="restState">en curso</div>' +
          '</div>' +
        '</div>' +
        '<div class="rest-last" id="restLast">' + (opts.lastLabel ? 'Serie hecha: <strong>' + esc(opts.lastLabel) + '</strong>' : '&nbsp;') + '</div>' +
        '<div class="rest-presets" role="group" aria-label="Duración del descanso">' +
          PRESETS.map((p) => '<button type="button" data-preset="' + p + '" aria-pressed="false">' + U.fmtClock(p) + '</button>').join('') +
        '</div>' +
        '<button type="button" class="text-btn" data-rest="custom">Duración personalizada</button>' +
        '<div class="rest-controls">' +
          '<button type="button" class="btn btn-ghost" data-rest="minus" aria-label="Restar 15 segundos">−15 s</button>' +
          '<button type="button" class="btn btn-ghost" data-rest="pause" id="restPause">Pausa</button>' +
          '<button type="button" class="btn btn-ghost" data-rest="plus" aria-label="Sumar 15 segundos">+15 s</button>' +
          '<button type="button" class="btn btn-primary skip" data-rest="skip">Saltar descanso</button>' +
        '</div>' +
        '<p class="rest-remember" id="restRemember">El descanso se recuerda para este ejercicio.</p>' +
      '</div>';
    root.appendChild(el);
    rest = {
      el, exerciseId: opts.exerciseId, duration: seconds,
      remaining: seconds * 1000, target: Date.now() + seconds * 1000,
      paused: false, done: false, timer: null, autoClose: null
    };
    el.addEventListener('click', onRestClick);
    document.body.classList.add('is-locked');
    paintRest();
    rest.timer = setInterval(tickRest, 200);
    KP.wake.acquire();
    KP.audio.unlock();
  }

  function paintRest() {
    if (!rest) return;
    const el = rest.el;
    const timeEl = el.querySelector('#restTime');
    const stateEl = el.querySelector('#restState');
    const ring = el.querySelector('#restRing');
    const pauseBtn = el.querySelector('#restPause');
    if (!timeEl) return;
    const secs = Math.max(0, rest.remaining / 1000);
    timeEl.textContent = U.fmtClock(secs);
    const pct = rest.duration > 0 ? Math.max(0, Math.min(100, (rest.remaining / (rest.duration * 1000)) * 100)) : 0;
    if (ring) ring.style.setProperty('--p', String(pct.toFixed(1)));
    if (rest.done) {
      el.classList.add('rest-done');
      stateEl.textContent = 'Descanso terminado · a por la siguiente serie';
      if (pauseBtn) { pauseBtn.disabled = true; pauseBtn.textContent = 'Pausa'; }
      const remember = el.querySelector('#restRemember');
      if (remember) remember.textContent = 'Cuando quieras, vuelve a la serie.';
    } else {
      el.classList.remove('rest-done');
      stateEl.textContent = rest.paused ? 'en pausa' : 'en curso';
      if (pauseBtn) { pauseBtn.disabled = false; pauseBtn.textContent = rest.paused ? 'Reanudar' : 'Pausa'; }
      el.querySelectorAll('[data-preset]').forEach((b) => {
        b.setAttribute('aria-pressed', Number(b.dataset.preset) * 1000 === rest.remaining ? 'true' : 'false');
      });
    }
  }

  function tickRest() {
    if (!rest) return;
    if (rest.done) return;
    if (!rest.paused) rest.remaining = Math.max(0, rest.target - Date.now());
    if (rest.remaining <= 0) {
      finishRest();
      return;
    }
    paintRest();
  }

  function finishRest() {
    if (!rest || rest.done) return;
    rest.done = true;
    rest.remaining = 0;
    clearInterval(rest.timer);
    rest.timer = null;
    paintRest();
    KP.audio.restEnd();
    KP.vibrate([180, 90, 180, 90, 320]);
    rest.autoClose = setTimeout(closeRest, 6500);
  }

  function setRestSeconds(seconds) {
    if (!rest) return;
    const value = U.clamp(Math.round(seconds), 5, 900);
    rest.duration = value;
    rest.remaining = value * 1000;
    rest.target = Date.now() + value * 1000;
    rest.done = false;
    clearTimeout(rest.autoClose);
    if (!rest.timer) rest.timer = setInterval(tickRest, 200);
    rememberRest(rest.exerciseId, value);
    paintRest();
  }

  function onRestClick(ev) {
    const preset = ev.target.closest('[data-preset]');
    if (preset) { setRestSeconds(Number(preset.dataset.preset)); return; }
    const btn = ev.target.closest('[data-rest]');
    if (!btn || !rest) return;
    const action = btn.dataset.rest;
    if (action === 'close' || action === 'skip') { closeRest(); return; }
    if (action === 'pause') {
      if (rest.done) return;
      if (rest.paused) {
        rest.target = Date.now() + rest.remaining;
        rest.paused = false;
      } else {
        rest.remaining = Math.max(0, rest.target - Date.now());
        rest.paused = true;
      }
      paintRest();
      return;
    }
    if (action === 'minus' || action === 'plus') {
      if (rest.done) return;
      const current = rest.paused ? rest.remaining : Math.max(0, rest.target - Date.now());
      setRestSeconds(current / 1000 + (action === 'plus' ? 15 : -15));
      return;
    }
    if (action === 'custom') {
      KP.keypad({
        title: 'Duración del descanso',
        label: 'Segundos',
        unit: 's',
        value: Math.round(rest.remaining / 1000),
        decimals: false,
        max: 900
      }).then((value) => { if (value != null && rest) setRestSeconds(value); });
    }
  }

  function closeRest() {
    if (!rest) return;
    clearInterval(rest.timer);
    clearTimeout(rest.autoClose);
    if (rest.el && rest.el.parentNode) rest.el.remove();
    rest = null;
    if (!document.querySelector('.rest-overlay, .runner')) document.body.classList.remove('is-locked');
    if (!KP.activeSession()) KP.wake.release();
  }

  function cancelRest() {
    if (!rest) return;
    clearInterval(rest.timer);
    clearTimeout(rest.autoClose);
    if (rest.el && rest.el.parentNode) rest.el.remove();
    rest = null;
    if (!document.querySelector('.rest-overlay, .runner')) document.body.classList.remove('is-locked');
  }

  /* ─────────────────────────────── Recálculo de récords ─────────────────────────────── */

  function prSetIds(exerciseId) {
    const ex = KP.byId(exerciseId);
    if (!ex || ex.tipo === 'tiempo' || ex.tipo === 'distancia_tiempo') return new Set();
    const ids = new Set();
    let bestW = -1;
    let bestR = -1;
    const sessions = KP.state.sessions.filter((s) => s.tipo === 'gimnasio')
      .sort((a, b) => a.inicio - b.inicio);
    for (const s of sessions) {
      for (const se of s.ejercicios || []) {
        if (se.exerciseId !== exerciseId) continue;
        for (const set of se.series || []) {
          const w = set.pesoKg || 0;
          const r = set.reps || 0;
          if (w > bestW || (w === bestW && r > bestR)) {
            ids.add(set.id);
            bestW = w;
            bestR = r;
          }
        }
      }
    }
    return ids;
  }

  /* ─────────────────────────────── Render de la sesión ─────────────────────────────── */

  function lastSummary(se, ex) {
    const prev = KP.lastPerformance(se.exerciseId);
    if (!prev) {
      return '<div class="last-line"><span>Primera vez con esta variante. La última carga se precargará a partir de ahora.</span></div>';
    }
    const labels = prev.series.slice(0, 5).map((set) => KP.setLabel(ex, set));
    const extra = prev.series.length > 5 ? ' +' + (prev.series.length - 5) + ' más' : '';
    const best = KP.bestPerformance(se.exerciseId);
    return '<div class="last-line">' +
      '<span>Última vez · ' + esc(U.fmtDate(prev.fecha)) + ':</span> ' +
      labels.map((l) => '<strong>' + esc(l) + '</strong>').join(' · ') +
      '<span>' + extra + '</span>' +
      (best ? '<span class="best">Mejor: ' + esc(KP.setLabel(ex, best)) + '</span>' : '') +
      '</div>';
  }

  function stepperHTML(se, ex, field, label, value, unit, decimals) {
    return '<div class="stepper-field">' +
      '<label>' + esc(label) + '</label>' +
      '<div class="stepper">' +
        '<button type="button" data-action="session-step" data-se="' + se.id + '" data-field="' + field + '" data-dir="-1" aria-label="Restar ' + esc(label) + '">−</button>' +
        '<button type="button" class="value" data-action="session-keypad" data-se="' + se.id + '" data-field="' + field + '">' +
          '<span class="sr-only">Editar ' + esc(label) + ': </span>' +
          '<strong>' + (decimals ? U.fmtNum(value) : U.fmtInt(value)) + '</strong><span>' + esc(unit) + '</span>' +
        '</button>' +
        '<button type="button" data-action="session-step" data-se="' + se.id + '" data-field="' + field + '" data-dir="1" aria-label="Sumar ' + esc(label) + '">+</button>' +
      '</div>' +
    '</div>';
  }

  function exerciseCard(se, index) {
    const ex = KP.byId(se.exerciseId);
    if (!ex) return '';
    const isActive = focusId === se.id;
    const draft = getDraft(se);
    const prs = prSetIds(se.exerciseId);
    const volume = se.series.reduce((sum, set) => sum + KP.setVolume(ex, set), 0);
    const meta = se.series.length
      ? se.series.length + (se.series.length === 1 ? ' serie' : ' series') + (volume ? ' · ' + U.fmtInt(volume) + ' kg' : '')
      : 'Sin series todavía';

    let setHTML = '';
    if (se.series.length) {
      setHTML = '<div class="set-list" aria-label="Series registradas">' + se.series.map((set) =>
        '<span class="set-chip">' +
          (prs.has(set.id) ? '<span class="pr">Récord</span>' : '') +
          esc(KP.setLabel(ex, set)) +
          '<button type="button" class="del" data-action="session-del-set" data-se="' + se.id + '" data-set="' + set.id + '" aria-label="Borrar serie ' + esc(KP.setLabel(ex, set)) + '">✕</button>' +
        '</span>').join('') + '</div>';
    } else {
      setHTML = '<p class="set-empty">Todavía no hay series. Ajusta la carga y pulsa registrar.</p>';
    }

    let controls = '';
    if (ex.tipo === 'tiempo') {
      controls = '<div class="steppers single">' +
        stepperHTML(se, ex, 'time', 'Tiempo', draft.time, 's', false) + '</div>';
    } else if (ex.tipo === 'distancia_tiempo') {
      controls = '<div class="steppers">' +
        stepperHTML(se, ex, 'dist', 'Distancia', draft.dist, 'm', false) +
        stepperHTML(se, ex, 'time', 'Tiempo', draft.time, 's', false) + '</div>';
    } else if (ex.tipo === 'reps') {
      controls = '<div class="steppers">' +
        stepperHTML(se, ex, 'weight', 'Lastre', draft.weight, 'kg', true) +
        stepperHTML(se, ex, 'reps', 'Repeticiones', draft.reps, 'reps', false) + '</div>';
    } else {
      controls = '<div class="steppers">' +
        stepperHTML(se, ex, 'weight', 'Peso', draft.weight, 'kg', true) +
        stepperHTML(se, ex, 'reps', 'Repeticiones', draft.reps, 'reps', false) + '</div>';
    }

    const confirmLabel = ex.tipo === 'tiempo' ? 'Registrar tiempo'
      : ex.tipo === 'distancia_tiempo' ? 'Registrar distancia'
      : 'Registrar serie';

    const body = isActive ? (
      '<div class="ex-body">' +
        lastSummary(se, ex) +
        setHTML +
        controls +
        '<button type="button" class="btn btn-primary btn-block confirm-set" data-action="session-confirm" data-se="' + se.id + '">' +
          '<span aria-hidden="true">＋</span> ' + confirmLabel +
        '</button>' +
        '<div class="ex-actions">' +
          (ex.custom ? '' : '<button type="button" class="text-btn" data-action="session-change-variant" data-se="' + se.id + '">Cambiar variante</button>') +
          '<button type="button" class="text-btn danger" data-action="session-remove-ex" data-se="' + se.id + '">Quitar ejercicio</button>' +
        '</div>' +
      '</div>'
    ) : '';

    return '<article class="exercise-card' + (isActive ? ' is-active' : '') + '" aria-labelledby="ex-title-' + se.id + '">' +
      '<div class="ex-head-row">' +
        (KP.pictogramThumbHTML ? KP.pictogramThumbHTML(ex, 'ex-pic') : '') +
        '<button type="button" class="ex-head" data-action="session-focus" data-se="' + se.id + '" aria-expanded="' + isActive + '">' +
          '<span class="ex-titles">' +
            '<span class="ex-name" id="ex-title-' + se.id + '">' + esc(ex.nombre) + '</span>' +
            (ex.variante ? '<span class="ex-variant">' + esc(ex.variante) + '</span>' : '') +
            '<span class="ex-meta">' + esc(meta) + '</span>' +
          '</span>' +
          '<span class="chev" aria-hidden="true">▾</span>' +
        '</button>' +
      '</div>' +
      body +
    '</article>';
  }

  function renderSession() {
    const s = active();
    if (!s) {
      location.hash = '#/entrenar';
      return;
    }
    const totalSets = KP.sessionSets(s);
    const volume = KP.sessionVolume(s);
    if (!focusId && s.ejercicios.length) {
      const pending = s.ejercicios.find((se) => !se.series.length);
      focusId = (pending || s.ejercicios[s.ejercicios.length - 1]).id;
    }
    const html =
      '<section class="view" aria-labelledby="sessionTitle">' +
        '<div class="session-bar">' +
          '<span class="live-pill"><span class="dot" aria-hidden="true"></span> En curso <time data-live-start="' + s.inicio + '">0:00</time></span>' +
          '<span class="spacer"></span>' +
          '<button type="button" class="btn btn-quiet" data-action="session-discard">Descartar</button>' +
          '<button type="button" class="btn btn-primary" data-action="session-finish">Terminar</button>' +
        '</div>' +
        '<p class="eyebrow">Sesión de gimnasio</p>' +
        '<h1 class="h2" id="sessionTitle" style="margin:4px 0 6px">' + esc(s.nombre || 'Entrenando') + '</h1>' +
        '<p class="small">' + s.ejercicios.length + (s.ejercicios.length === 1 ? ' ejercicio' : ' ejercicios') +
          ' · ' + totalSets + (totalSets === 1 ? ' serie' : ' series') +
          (volume ? ' · ' + U.fmtInt(volume) + ' kg de volumen' : '') + '</p>' +
        '<div class="section" style="margin-top:18px">' +
          (s.ejercicios.length
            ? s.ejercicios.map(exerciseCard).join('')
            : '<div class="empty"><strong>Tu sesión está vacía</strong>Añade un ejercicio para registrar la primera serie.</div>') +
        '</div>' +
        '<div class="add-exercise-bar">' +
          '<button type="button" class="btn btn-block" data-action="add-exercise">＋ Añadir ejercicio</button>' +
        '</div>' +
      '</section>';
    document.getElementById('app').innerHTML = html;
    KP.wake.acquire();
  }

  /* ─────────────────────────────── Acciones de sesión ─────────────────────────────── */

  function startSession() {
    let s = active();
    if (s) { goSession(); return s; }
    s = {
      id: U.uid('s'), tipo: 'gimnasio', inicio: Date.now(), fin: null, lastActivity: Date.now(),
      estado: 'en_curso', nombre: 'Sesión de gimnasio', ejercicios: [], intervalo: null
    };
    KP.state.sessions.push(s);
    KP.state.activeSessionId = s.id;
    KP.store.save();
    KP.audio.unlock();
    KP.wake.acquire();
    goSession();
    return s;
  }

  function addExercise(ex) {
    const s = active() || startSession();
    if (!s) return;
    let se = s.ejercicios.find((x) => x.exerciseId === ex.id);
    if (!se) {
      se = { id: U.uid('se'), exerciseId: ex.id, orden: s.ejercicios.length, series: [] };
      s.ejercicios.push(se);
    }
    focusId = se.id;
    s.lastActivity = Date.now();
    KP.state.lastVariant[ex.baseId || ex.id] = ex.varianteId || null;
    KP.store.save();
    goSession();
    setTimeout(() => {
      const el = document.querySelector('.exercise-card.is-active');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
  }

  function addExerciseFromLibrary() {
    KP.openLibrary({ onPick: (ex) => addExercise(ex) });
  }

  function stepField(seId, field, dir) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    const ex = KP.byId(se.exerciseId);
    const d = getDraft(se);
    const sign = Number(dir) < 0 ? -1 : 1;
    if (field === 'weight') {
      const step = Number(KP.state.settings.pasoPesoKg) || 2.5;
      d.weight = Math.max(0, Math.round((d.weight + step * sign) * 100) / 100);
    } else if (field === 'reps') {
      d.reps = Math.max(0, Math.round(d.reps + sign));
    } else if (field === 'time') {
      d.time = Math.max(0, Math.round(d.time + sign * (ex && ex.tipo === 'tiempo' ? 15 : 60)));
    } else if (field === 'dist') {
      d.dist = Math.max(0, Math.round(d.dist + sign * 100));
    }
    KP.render();
  }

  function openFieldKeypad(seId, field) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    const ex = KP.byId(se.exerciseId);
    const d = getDraft(se);
    const meta = {
      weight: { title: 'Peso', label: 'Peso', unit: 'kg', decimals: true, value: d.weight, max: 1000, min: 0 },
      reps: { title: 'Repeticiones', label: 'Reps', unit: 'reps', decimals: false, value: d.reps, max: 500, min: 0 },
      time: { title: 'Tiempo', label: 'Segundos', unit: 's', decimals: false, value: d.time, max: 7200, min: 0 },
      dist: { title: 'Distancia', label: 'Metros', unit: 'm', decimals: false, value: d.dist, max: 100000, min: 0 }
    }[field];
    if (!meta) return;
    if (field === 'weight' && ex && ex.tipo === 'reps') meta.label = 'Lastre';
    KP.keypad(meta).then((value) => {
      if (value == null) return;
      if (field === 'weight') d.weight = Math.max(0, Math.round(value * 100) / 100);
      else if (field === 'reps') d.reps = Math.max(0, Math.round(value));
      else if (field === 'time') d.time = Math.max(0, Math.round(value));
      else if (field === 'dist') d.dist = Math.max(0, Math.round(value));
      KP.render();
    });
  }

  function confirmSet(seId) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    const ex = KP.byId(se.exerciseId);
    if (!ex) return;
    const d = getDraft(se);
    const set = {
      id: U.uid('set'), orden: se.series.length, pesoKg: 0, reps: 0,
      tiempoSeg: null, distanciaM: null, descansoSeg: restSeconds(se.exerciseId),
      completadaEn: Date.now()
    };
    if (ex.tipo === 'peso_reps' || ex.tipo === 'reps') {
      if (!d.reps || d.reps < 1) { KP.toast('Indica al menos 1 repetición.'); return; }
      if (ex.tipo === 'reps' && !d.weight) { /* peso corporal sin lastre */ }
      set.pesoKg = Math.max(0, Number(d.weight) || 0);
      set.reps = Math.max(1, Math.round(d.reps));
    } else if (ex.tipo === 'tiempo') {
      if (!d.time || d.time < 1) { KP.toast('Indica un tiempo mayor que cero.'); return; }
      set.tiempoSeg = Math.max(1, Math.round(d.time));
    } else {
      if (!d.time || d.time < 1) { KP.toast('Indica un tiempo mayor que cero.'); return; }
      set.tiempoSeg = Math.max(1, Math.round(d.time));
      set.distanciaM = Math.max(0, Math.round(d.dist));
    }
    const record = KP.isRecord(se.exerciseId, set);
    se.series.push(set);
    s.lastActivity = set.completadaEn;
    lastUndo = { seId: se.id, setId: set.id };
    KP.store.save();
    focusId = se.id;
    KP.render();
    KP.audio.tick();
    const label = KP.setLabel(ex, set);
    startRest({
      exerciseId: se.exerciseId,
      lastLabel: label
    });
    KP.toast('Serie registrada' + (record ? ' · ¡Récord personal!' : ''), {
      actionLabel: 'Deshacer',
      duration: 6000,
      onAction: () => undoSet(set.id)
    });
  }

  function undoSet(setId) {
    const s = active();
    if (!s) return;
    let removed = false;
    for (const se of s.ejercicios) {
      const idx = se.series.findIndex((x) => x.id === setId);
      if (idx >= 0) {
        se.series.splice(idx, 1);
        removed = true;
        focusId = se.id;
        break;
      }
    }
    if (!removed) return;
    lastUndo = null;
    s.lastActivity = Date.now();
    cancelRest();
    KP.store.save();
    KP.render();
    KP.toast('Serie deshecha.');
  }

  function deleteSet(seId, setId) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    const set = se.series.find((x) => x.id === setId);
    if (!set) return;
    const ex = KP.byId(se.exerciseId);
    KP.confirm({
      title: '¿Borrar esta serie?',
      message: 'Se quitará ' + KP.setLabel(ex, set) + ' de la sesión.',
      confirmLabel: 'Borrar serie',
      danger: true
    }).then((ok) => {
      if (!ok) return;
      se.series = se.series.filter((x) => x.id !== setId);
      s.lastActivity = Date.now();
      cancelRest();
      KP.store.save();
      KP.render();
      KP.toast('Serie borrada.');
    });
  }

  function removeExercise(seId) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    const ex = KP.byId(se.exerciseId);
    KP.confirm({
      title: '¿Quitar el ejercicio?',
      message: 'Se quitará ' + KP.baseName(ex) + ' y sus ' + se.series.length + ' series de esta sesión.',
      confirmLabel: 'Quitar',
      danger: true
    }).then((ok) => {
      if (!ok) return;
      s.ejercicios = s.ejercicios.filter((x) => x.id !== seId);
      s.lastActivity = Date.now();
      drafts.delete(seId);
      cancelRest();
      if (focusId === seId) focusId = null;
      KP.store.save();
      KP.render();
    });
  }

  function changeVariant(seId) {
    const s = active();
    if (!s) return;
    const se = s.ejercicios.find((x) => x.id === seId);
    if (!se) return;
    if (se.series.length) {
      KP.toast('Borra las series de este ejercicio antes de cambiar de variante.');
      return;
    }
    const ex = KP.byId(se.exerciseId);
    if (!ex || ex.custom) return;
    const variants = KP.catalogo.ejercicios.filter((e) => e.baseId === ex.baseId);
    if (variants.length < 2) return;
    KP.modal({
      title: 'Cambiar variante',
      html: '<p class="last-variant-hint">Cada variante guarda su propio historial y récords.</p>' +
        '<div class="variant-list">' + variants.map((v) =>
          '<button type="button" class="variant-btn" data-vid="' + v.id + '">' +
            '<span class="v-name">' + esc(v.variante) + '</span>' +
            (v.id === ex.id ? '<span class="badge accent">Actual</span>' : '<span class="v-meta">' + U.fmtClock(v.descanso) + '</span>') +
          '</button>').join('') + '</div>',
      onMount: (dlg, finish) => {
        dlg.querySelectorAll('[data-vid]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const next = KP.byId(btn.dataset.vid);
            if (next) {
              se.exerciseId = next.id;
              s.lastActivity = Date.now();
              drafts.delete(seId);
              KP.state.lastVariant[next.baseId] = next.varianteId || null;
              KP.store.save();
              finish(true);
              KP.render();
            }
          });
        });
      }
    });
  }

  function finishSession() {
    const s = active();
    if (!s) return;
    const sets = KP.sessionSets(s);
    if (!sets) {
      KP.confirm({
        title: 'Sesión sin series',
        message: 'No has registrado ninguna serie. ¿Descartar la sesión?',
        confirmLabel: 'Descartar sesión',
        danger: true
      }).then((ok) => {
        if (ok) discardSession(true);
      });
      return;
    }
    let name = s.nombre || 'Sesión de gimnasio';
    KP.modal({
      title: 'Terminar sesión',
      html:
        '<div class="finish-summary">' +
          '<div class="summary-grid">' +
            '<div><strong>' + s.ejercicios.length + '</strong><span>' + (s.ejercicios.length === 1 ? 'ejercicio' : 'ejercicios') + '</span></div>' +
            '<div><strong>' + sets + '</strong><span>' + (sets === 1 ? 'serie' : 'series') + '</span></div>' +
            '<div><strong>' + U.fmtInt(KP.sessionVolume(s)) + '</strong><span>kg volumen</span></div>' +
          '</div>' +
          '<p class="small mb-12">Duración: ' + U.fmtDuration(Date.now() - s.inicio) + '</p>' +
          '<div class="field"><label for="finishName">Nombre de la sesión</label>' +
            '<input class="input" id="finishName" maxlength="60" value="' + esc(name) + '" autocomplete="off"></div>' +
        '</div>',
      actions: [
        { label: 'Seguir entrenando', value: false, kind: 'ghost' },
        { label: 'Guardar sesión', value: true, kind: 'primary' }
      ],
      onMount: (dlg) => {
        const input = dlg.querySelector('#finishName');
        input.addEventListener('input', () => { name = input.value; });
        input.select();
      }
    }).then((ok) => {
      if (!ok) return;
      s.estado = 'terminada';
      s.fin = Date.now();
      s.nombre = (name || '').trim() || 'Sesión de gimnasio';
      KP.state.activeSessionId = null;
      drafts.clear();
      focusId = null;
      cancelRest();
      KP.wake.release();
      KP.store.save();
      KP.toast('Sesión guardada · ' + U.fmtInt(KP.sessionVolume(s)) + ' kg de volumen.');
      location.hash = '#/historial';
    });
  }

  function discardSession(skipConfirm) {
    const s = active();
    if (!s) { location.hash = '#/entrenar'; return; }
    const go = () => {
      KP.state.sessions = KP.state.sessions.filter((x) => x.id !== s.id);
      KP.state.activeSessionId = null;
      drafts.clear();
      focusId = null;
      cancelRest();
      KP.wake.release();
      KP.store.save();
      location.hash = '#/entrenar';
    };
    if (skipConfirm) { go(); return; }
    KP.confirm({
      title: '¿Descartar la sesión?',
      message: 'Se perderán las ' + KP.sessionSets(s) + ' series registradas. Esta acción no se puede deshacer.',
      confirmLabel: 'Descartar sesión',
      danger: true
    }).then((ok) => { if (ok) go(); });
  }

  function repeatSession(sessionId) {
    const src = KP.state.sessions.find((s) => s.id === sessionId && s.estado === 'terminada' && s.tipo === 'gimnasio');
    if (!src) return;
    if (active()) { KP.toast('Ya tienes una sesión en curso. Termínala o descártala primero.'); return; }
    const session = {
      id: U.uid('s'), tipo: 'gimnasio', inicio: Date.now(), fin: null, lastActivity: Date.now(),
      estado: 'en_curso', nombre: src.nombre || 'Sesión de gimnasio',
      ejercicios: (src.ejercicios || []).filter((se) => KP.byId(se.exerciseId)).map((se, i) => ({
        id: U.uid('se'), exerciseId: se.exerciseId, orden: i, series: []
      })),
      intervalo: null
    };
    if (!session.ejercicios.length) { KP.toast('Esta sesión no tiene ejercicios que repetir.'); return; }
    drafts.clear();
    focusId = session.ejercicios[0].id;
    KP.state.sessions.push(session);
    KP.state.activeSessionId = session.id;
    KP.store.save();
    KP.wake.acquire();
    location.hash = '#/sesion';
    KP.render();
    KP.toast('Sesión repetida con las últimas cargas precargadas.');
  }

  /* ─────────────────────────────── API ─────────────────────────────── */

  KP.workout = {
    render: renderSession,
    startSession,
    startWithExercise(exerciseId) {
      const ex = KP.byId(exerciseId);
      if (!ex) return;
      startSession();
      addExercise(ex);
    },
    addExercise,
    repeatSession,
    focusId() { return focusId; },
    resetFocus() { focusId = null; },
    hasRest: () => !!rest,
    closeRest,
    cancelRest,
    restSeconds
  };

  /* ─────────────────────────────── Acciones globales ─────────────────────────────── */

  KP.actions['session-start'] = () => { KP.audio.unlock(); startSession(); };
  KP.actions['session-continue'] = () => goSession();
  KP.actions['add-exercise'] = () => addExerciseFromLibrary();
  KP.actions['session-focus'] = (el) => {
    const id = el.dataset.se;
    focusId = focusId === id ? null : id;
    KP.render();
  };
  KP.actions['session-step'] = (el) => stepField(el.dataset.se, el.dataset.field, el.dataset.dir);
  KP.actions['session-keypad'] = (el) => openFieldKeypad(el.dataset.se, el.dataset.field);
  KP.actions['session-confirm'] = (el) => confirmSet(el.dataset.se);
  KP.actions['session-del-set'] = (el) => deleteSet(el.dataset.se, el.dataset.set);
  KP.actions['session-remove-ex'] = (el) => removeExercise(el.dataset.se);
  KP.actions['session-change-variant'] = (el) => changeVariant(el.dataset.se);
  KP.actions['session-finish'] = () => finishSession();
  KP.actions['session-discard'] = () => discardSession(false);
  KP.actions['quick-start'] = (el) => {
    KP.audio.unlock();
    KP.workout.startWithExercise(el.dataset.id);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && rest && !rest.done) tickRest();
  });
})();
