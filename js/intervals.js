/*
 * KinetikPulse · Intervalos
 * Configuración, presets, temporizador exacto, bloqueo anti-toque y resumen.
 * Las sesiones de intervalos comparten historial y racha con el gimnasio.
 */
(function () {
  'use strict';

  const KP = window.KP;
  const U = KP.util;
  const esc = U.esc;
  KP.actions = KP.actions || {};

  const BUILTIN = [
    { id: 'combate', nombre: 'Combate', preparacionSeg: 10, trabajoSeg: 180, descansoSeg: 60, rondas: 5, descansoLargoCada: 0, descansoLargoSeg: 60 },
    { id: 'hiit', nombre: 'HIIT', preparacionSeg: 10, trabajoSeg: 40, descansoSeg: 20, rondas: 8, descansoLargoCada: 0, descansoLargoSeg: 60 },
    { id: 'tabata', nombre: 'Tabata', preparacionSeg: 10, trabajoSeg: 20, descansoSeg: 10, rondas: 8, descansoLargoCada: 0, descansoLargoSeg: 60 }
  ];

  const config = {
    nombre: 'Personalizado',
    preparacionSeg: 10,
    trabajoSeg: 60,
    descansoSeg: 30,
    rondas: 6,
    descansoLargoCada: 0,
    descansoLargoSeg: 60
  };

  let run = null;

  /* ─────────────────────────────── Configuración ─────────────────────────────── */

  function allPresets() {
    return BUILTIN.concat(KP.state.presets || []);
  }

  function presetById(id) {
    return allPresets().find((p) => p.id === id) || null;
  }

  function loadPreset(preset) {
    config.nombre = preset.nombre;
    config.preparacionSeg = preset.preparacionSeg;
    config.trabajoSeg = preset.trabajoSeg;
    config.descansoSeg = preset.descansoSeg;
    config.rondas = preset.rondas;
    config.descansoLargoCada = preset.descansoLargoCada || 0;
    config.descansoLargoSeg = preset.descansoLargoSeg || 60;
    KP.render();
    const panel = document.querySelector('.config-panel');
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function presetSpecs(p) {
    return '<span><b>' + U.fmtClock(p.preparacionSeg) + '</b> prep</span>' +
      '<span><b>' + U.fmtClock(p.trabajoSeg) + '</b> trabajo</span>' +
      '<span><b>' + U.fmtClock(p.descansoSeg) + '</b> descanso</span>' +
      '<span><b>' + p.rondas + '</b> ' + (p.rondas === 1 ? 'ronda' : 'rondas') + '</span>' +
      (p.descansoLargoCada ? '<span><b>' + U.fmtClock(p.descansoLargoSeg) + '</b> cada ' + p.descansoLargoCada + ' rondas</span>' : '');
  }

  function presetCard(p) {
    const isUser = !!p.custom;
    return '<div class="preset-card' + (isUser ? ' user' : '') + '">' +
      '<div class="preset-top">' +
        '<h3>' + esc(p.nombre) + '</h3>' +
        (isUser ? '<span class="preset-tag">Propio</span>' : '') +
      '</div>' +
      '<div class="preset-specs">' + presetSpecs(p) + '</div>' +
      '<div class="preset-actions">' +
        '<button type="button" class="btn btn-primary" data-action="interval-start" data-id="' + p.id + '">Empezar</button>' +
        '<button type="button" class="btn btn-ghost" data-action="interval-load" data-id="' + p.id + '">Editar</button>' +
        (isUser ? '<button type="button" class="icon-btn" data-action="interval-delete" data-id="' + p.id + '" aria-label="Borrar preset ' + esc(p.nombre) + '">🗑</button>' : '') +
      '</div>' +
    '</div>';
  }

  /* Duraciones del formulario: se eligen con dos ruedas (minutos y segundos)
     que se deslizan con el dedo o con la rueda del ratón, con snap al valor
     centrado. Sin flechitas, sin botones y sin teclear: la rueda es la única
     vía de edición. Internamente todo sigue guardándose en segundos. */
  const DUR_MAX = {
    preparacionSeg: 600,
    trabajoSeg: 3600,
    descansoSeg: 1800,
    descansoLargoSeg: 1800
  };

  const WHEEL_ITEM = 36; // px por valor; debe coincidir con .wheel-item en CSS

  function wheelColumn(idBase, labelId, field, part, max, value, unit) {
    let items = '<div class="wheel-spacer" aria-hidden="true"></div>';
    for (let v = 0; v <= max; v++) {
      items += '<div class="wheel-item' + (v === value ? ' is-active' : '') + '" data-v="' + v + '">' + v + '</div>';
    }
    items += '<div class="wheel-spacer" aria-hidden="true"></div>';
    return '<div class="wheel-col">' +
      '<div class="wheel" id="' + idBase + '" data-wheel data-field="' + field + '" data-part="' + part + '" data-max="' + max + '" tabindex="0" role="spinbutton" aria-labelledby="' + labelId + ' ' + idBase + 'U" aria-valuemin="0" aria-valuemax="' + max + '" aria-valuenow="' + value + '">' + items + '</div>' +
      '<span class="wheel-unit" id="' + idBase + 'U">' + unit + '</span>' +
    '</div>';
  }

  function durField(idBase, label, field) {
    const total = Math.min(Math.max(0, Math.round(config[field] || 0)), DUR_MAX[field]);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return '<div class="field">' +
      '<span class="field-label" id="' + idBase + 'Lbl">' + label + '</span>' +
      '<div class="dur-wheels" role="group" aria-labelledby="' + idBase + 'Lbl">' +
        wheelColumn(idBase + 'Min', idBase + 'Lbl', field, 'min', Math.floor(DUR_MAX[field] / 60), mins, 'min') +
        wheelColumn(idBase + 'Sec', idBase + 'Lbl', field, 'sec', 59, secs, 'seg') +
      '</div>' +
    '</div>';
  }

  function wheelValue(wheel) {
    const max = parseInt(wheel.dataset.max, 10) || 0;
    return Math.max(0, Math.min(max, Math.round(wheel.scrollTop / WHEEL_ITEM)));
  }

  function paintWheel(wheel) {
    const value = wheelValue(wheel);
    wheel.setAttribute('aria-valuenow', String(value));
    wheel.querySelectorAll('.wheel-item').forEach((item) => {
      item.classList.toggle('is-active', parseInt(item.dataset.v, 10) === value);
    });
    return value;
  }

  function commitWheels(wrap) {
    const minWheel = wrap.querySelector('[data-part="min"]');
    const secWheel = wrap.querySelector('[data-part="sec"]');
    if (!minWheel || !secWheel) return;
    const field = minWheel.dataset.field;
    const mins = paintWheel(minWheel);
    const secs = paintWheel(secWheel);
    config[field] = Math.min(mins * 60 + secs, DUR_MAX[field]);
  }

  function setWheel(wheel, value, smooth) {
    const max = parseInt(wheel.dataset.max, 10) || 0;
    const v = Math.max(0, Math.min(max, Math.round(value)));
    wheel.scrollTo({ top: v * WHEEL_ITEM, behavior: smooth ? 'smooth' : 'auto' });
    paintWheel(wheel);
  }

  function bindWheel(wheel) {
    const wrap = wheel.closest('.field');
    const field = wheel.dataset.field;
    const total = Math.min(Math.max(0, Math.round(config[field] || 0)), DUR_MAX[field]);
    const initial = wheel.dataset.part === 'min' ? Math.floor(total / 60) : total % 60;
    // Posición inicial: la rueda arranca en el valor actual de la duración.
    wheel.scrollTop = initial * WHEEL_ITEM;
    requestAnimationFrame(() => { wheel.scrollTop = initial * WHEEL_ITEM; paintWheel(wheel); });
    paintWheel(wheel);
    let raf = 0;
    wheel.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; if (wrap) commitWheels(wrap); });
    }, { passive: true });
    wheel.addEventListener('click', (ev) => {
      const item = ev.target.closest('.wheel-item');
      if (item) setWheel(wheel, parseInt(item.dataset.v, 10), true);
    });
    wheel.addEventListener('keydown', (ev) => {
      const step = (ev.key === 'PageUp' || ev.key === 'PageDown') ? 5 : 1;
      let next = null;
      if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') next = wheelValue(wheel) - step;
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') next = wheelValue(wheel) + step;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = parseInt(wheel.dataset.max, 10) || 0;
      if (next !== null) { ev.preventDefault(); setWheel(wheel, next, true); }
    });
  }

  function renderIntervals() {
    const user = KP.state.presets || [];
    const html =
      '<section class="view" aria-labelledby="intervalTitle">' +
        '<p class="eyebrow accent">Entrenamiento por intervalos</p>' +
        '<h1 class="h2" id="intervalTitle" style="margin:6px 0 6px">Intervalos</h1>' +
        '<p class="lede">Preparación, trabajo, descanso y rondas. Un toque y a entrenar.</p>' +
        '<div class="section">' +
          '<div class="section-head"><h2 class="h3">Presets</h2><span class="small">' + (BUILTIN.length + user.length) + ' disponibles</span></div>' +
          '<div class="preset-grid">' + BUILTIN.map(presetCard).join('') + user.map(presetCard).join('') + '</div>' +
          '<p class="config-help">Guarda tantos presets propios como quieras, sin límites ni cuenta.</p>' +
        '</div>' +
        '<div class="card config-panel" aria-labelledby="customTitle">' +
          '<div class="section-head"><h2 class="h3" id="customTitle">Configuración</h2><span class="badge">' + esc(config.nombre) + '</span></div>' +
          '<div class="config-grid">' +
            durField('cfgPrep', 'Preparación', 'preparacionSeg') +
            durField('cfgWork', 'Trabajo', 'trabajoSeg') +
            durField('cfgRest', 'Descanso', 'descansoSeg') +
            '<div class="field"><label for="cfgRounds">Rondas</label><input class="input" id="cfgRounds" data-cfg="rondas" type="number" inputmode="numeric" min="1" max="99" step="1" value="' + config.rondas + '"></div>' +
            '<div class="field"><label for="cfgLongEvery">Descanso largo cada (rondas)</label><input class="input" id="cfgLongEvery" data-cfg="descansoLargoCada" type="number" inputmode="numeric" min="0" max="99" step="1" value="' + config.descansoLargoCada + '"></div>' +
            durField('cfgLong', 'Descanso largo', 'descansoLargoSeg') +
          '</div>' +
          '<p class="config-help">El descanso largo es opcional: pon 0 en «cada» para desactivarlo.</p>' +
          '<div class="btn-row mt-16">' +
            '<button type="button" class="btn btn-ghost" data-action="interval-save-preset">Guardar como preset</button>' +
            '<button type="button" class="btn btn-primary" data-action="interval-start-custom">Empezar intervalos</button>' +
          '</div>' +
        '</div>' +
        '<p class="local-note mt-12"><span aria-hidden="true">◉</span> La sesión de intervalos se guarda en el mismo historial y cuenta para la misma racha que las de gimnasio.</p>' +
      '</section>';
    const app = document.getElementById('app');
    app.innerHTML = html;
    app.querySelectorAll('[data-cfg]').forEach((input) => {
      input.addEventListener('input', () => {
        const field = input.dataset.cfg;
        const value = Math.max(0, Math.round(U.parseNum(input.value)));
        config[field] = value;
      });
    });
    app.querySelectorAll('[data-wheel]').forEach(bindWheel);
  }

  function savePreset() {
    let name = config.nombre === 'Personalizado' ? '' : config.nombre;
    KP.modal({
      title: 'Guardar preset',
      html: '<div class="field"><label for="presetName">Nombre del preset</label>' +
        '<input class="input" id="presetName" maxlength="40" placeholder="Ej. Combate 5×3" value="' + esc(name) + '" autocomplete="off"></div>' +
        '<p class="small">Se guardan la preparación, el trabajo, el descanso, las rondas y el descanso largo.</p>',
      actions: [
        { label: 'Cancelar', value: false, kind: 'ghost' },
        { label: 'Guardar preset', value: true, kind: 'primary' }
      ],
      onMount: (dlg) => {
        const input = dlg.querySelector('#presetName');
        input.addEventListener('input', () => { name = input.value; });
        setTimeout(() => input.focus(), 50);
      }
    }).then((ok) => {
      if (!ok) return;
      const clean = (name || '').trim();
      if (!clean) { KP.toast('Pon un nombre al preset.'); return; }
      const preset = {
        id: U.uid('p'), custom: true, nombre: clean,
        preparacionSeg: config.preparacionSeg,
        trabajoSeg: config.trabajoSeg,
        descansoSeg: config.descansoSeg,
        rondas: config.rondas,
        descansoLargoCada: config.descansoLargoCada,
        descansoLargoSeg: config.descansoLargoSeg
      };
      KP.state.presets.push(preset);
      config.nombre = clean;
      KP.store.save();
      KP.render();
      KP.toast('Preset «' + clean + '» guardado.');
    });
  }

  function deletePreset(id) {
    const preset = (KP.state.presets || []).find((p) => p.id === id);
    if (!preset) return;
    KP.confirm({
      title: '¿Borrar el preset?',
      message: 'Se borrará «' + preset.nombre + '». Las sesiones ya guardadas no cambian.',
      confirmLabel: 'Borrar preset',
      danger: true
    }).then((ok) => {
      if (!ok) return;
      KP.state.presets = KP.state.presets.filter((p) => p.id !== id);
      KP.store.save();
      KP.render();
    });
  }

  /* ─────────────────────────────── Motor del temporizador ─────────────────────────────── */

  const PHASE_LABEL = {
    preparacion: 'PREPARACIÓN',
    trabajo: 'TRABAJO',
    descanso: 'DESCANSO',
    'descanso-largo': 'DESCANSO LARGO'
  };
  const PHASE_ICON = {
    preparacion: '◌',
    trabajo: '▸',
    descanso: '❚❚',
    'descanso-largo': '≡'
  };

  function phaseSeconds(phase) {
    if (!run) return 0;
    const c = run.config;
    if (phase === 'preparacion') return Math.max(0, c.preparacionSeg);
    if (phase === 'trabajo') return Math.max(1, c.trabajoSeg);
    if (phase === 'descanso') return Math.max(0, c.descansoSeg);
    return Math.max(0, c.descansoLargoSeg || 0);
  }

  function startPhase(phase) {
    run.phase = phase;
    run.phaseStartedAt = Date.now();
    run.lastBeep = null;
    run.duration = phaseSeconds(phase);
    run.remaining = run.duration * 1000;
    run.target = Date.now() + run.remaining;
    run.paused = false;
    if (phase === 'trabajo' || phase === 'descanso' || phase === 'descanso-largo') {
      if (phase === 'trabajo') KP.audio.work(); else KP.audio.rest();
      KP.vibrate(phase === 'trabajo' ? [60, 40, 60] : 80);
    }
    const announce = document.getElementById('phaseAnnounce');
    if (announce) {
      announce.textContent = PHASE_LABEL[phase] + ', ronda ' + run.round + ' de ' + run.config.rondas;
    }
    paintRunner();
  }

  function elapsedWorkMs() {
    if (!run || run.phase !== 'trabajo') return 0;
    return Math.max(0, run.duration * 1000 - Math.max(0, run.remaining));
  }

  function advancePhase(manual) {
    if (!run || run.done) return;
    if (run.phase === 'trabajo') {
      const work = manual ? elapsedWorkMs() : run.duration * 1000;
      run.workMs += work;
      run.roundsCompleted += 1;
      if (run.round >= run.config.rondas) {
        finishRun(true);
        return;
      }
      const every = run.config.descansoLargoCada || 0;
      const long = every > 0 && run.round % every === 0 && (run.config.descansoLargoSeg || 0) > 0;
      startPhase(long ? 'descanso-largo' : 'descanso');
      if (!run.paused && run.remaining <= 0) advancePhase(true);
      return;
    }
    if (run.phase === 'preparacion') {
      run.round = 1;
      startPhase('trabajo');
      return;
    }
    // descanso o descanso largo → siguiente ronda
    run.round += 1;
    if (run.round > run.config.rondas) { finishRun(false); return; }
    startPhase('trabajo');
  }

  function tick() {
    if (!run || run.done) return;
    if (!run.paused) run.remaining = Math.max(0, run.target - Date.now());
    const secs = Math.ceil(run.remaining / 1000);
    if (!run.paused && secs > 0 && secs <= 3 && secs !== run.lastBeep) {
      run.lastBeep = secs;
      KP.audio.countdown();
      KP.vibrate(35);
    }
    if (!run.paused && run.remaining <= 0) {
      advancePhase(false);
      return;
    }
    paintRunner();
  }

  function nextPhaseInfo() {
    if (!run) return '';
    if (run.phase === 'preparacion') return 'Trabajo · ronda 1';
    if (run.phase === 'trabajo') {
      if (run.round >= run.config.rondas) return 'Fin de la sesión';
      const every = run.config.descansoLargoCada || 0;
      const long = every > 0 && run.round % every === 0 && (run.config.descansoLargoSeg || 0) > 0;
      return (long ? 'Descanso largo' : 'Descanso') + ' · ronda ' + (run.round + 1);
    }
    return 'Trabajo · ronda ' + Math.min(run.config.rondas, run.round + 1);
  }

  function paintRunner() {
    if (!run) return;
    const el = document.getElementById('runner');
    if (!el) return;
    el.dataset.phase = run.phase;
    const count = document.getElementById('phaseCount');
    const label = document.getElementById('phaseLabel');
    const icon = document.getElementById('phaseIcon');
    const round = document.getElementById('phaseRound');
    const next = document.getElementById('phaseNext');
    const bar = document.getElementById('phaseBar');
    const pause = document.getElementById('runPause');
    if (count) count.textContent = U.fmtClock(run.remaining / 1000);
    if (label) label.textContent = PHASE_LABEL[run.phase];
    if (icon) icon.textContent = PHASE_ICON[run.phase];
    if (round) round.textContent = run.phase === 'preparacion'
      ? 'Preparación · ' + run.config.rondas + (run.config.rondas === 1 ? ' ronda' : ' rondas')
      : 'Ronda ' + run.round + ' de ' + run.config.rondas;
    if (next) next.innerHTML = 'Siguiente: <b>' + esc(nextPhaseInfo()) + '</b>';
    if (bar) {
      const pct = run.duration > 0 ? Math.max(0, Math.min(100, (run.remaining / (run.duration * 1000)) * 100)) : 0;
      bar.style.width = pct + '%';
    }
    if (pause) pause.textContent = run.paused ? 'Reanudar' : 'Pausa';
  }

  function renderRunner() {
    if (!run) return;
    let root = document.getElementById('overlayRoot');
    if (!root) return;
    let el = document.getElementById('runner');
    if (!el) {
      el = document.createElement('div');
      el.className = 'runner';
      el.id = 'runner';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Sesión de intervalos');
      root.appendChild(el);
    }
    if (run.done) {
      el.innerHTML = summaryHTML();
      el.dataset.phase = 'trabajo';
      return;
    }
    el.innerHTML =
      '<div class="runner-inner">' +
        '<div class="runner-top">' +
          '<button type="button" class="icon-btn" data-action="interval-stop" aria-label="Terminar sesión">✕</button>' +
          '<span class="runner-name">' + esc(run.config.nombre || 'Intervalos') + '</span>' +
          '<button type="button" class="icon-btn" data-action="interval-lock" aria-label="Bloquear pantalla contra toques">🔒</button>' +
        '</div>' +
        '<div class="phase-box">' +
          '<div class="phase-icon" id="phaseIcon" aria-hidden="true">' + PHASE_ICON[run.phase] + '</div>' +
          '<div class="phase-label" id="phaseLabel">' + PHASE_LABEL[run.phase] + '</div>' +
          '<div class="phase-count" id="phaseCount">' + U.fmtClock(run.remaining / 1000) + '</div>' +
          '<div class="phase-round" id="phaseRound">Ronda ' + run.round + ' de ' + run.config.rondas + '</div>' +
          '<div class="phase-next" id="phaseNext"></div>' +
        '</div>' +
        '<div class="phase-bar"><i id="phaseBar"></i></div>' +
        '<div class="runner-controls">' +
          '<button type="button" class="btn btn-ghost" id="runPause" data-action="interval-pause">' + (run.paused ? 'Reanudar' : 'Pausa') + '</button>' +
          '<button type="button" class="btn btn-ghost" data-action="interval-skip">Saltar fase</button>' +
          '<button type="button" class="btn btn-danger" data-action="interval-stop">Terminar</button>' +
        '</div>' +
        '<p class="sr-only" id="phaseAnnounce" aria-live="polite"></p>' +
        (run.locked ? lockLayerHTML() : '') +
      '</div>';
    if (run.locked) bindLock();
    paintRunner();
    document.body.classList.add('is-locked');
  }

  function lockLayerHTML() {
    return '<div class="lock-layer" id="unlockZone" role="button" tabindex="0">' +
      '<div class="lock-icon" aria-hidden="true">🔒</div>' +
      '<div class="lock-title">Pantalla bloqueada</div>' +
      '<div class="lock-sub">Mantén pulsado aquí unos instantes para desbloquear. Un toque simple no basta.</div>' +
      '<div class="lock-progress"><i id="lockBar"></i></div>' +
    '</div>';
  }

  function bindLock() {
    const zone = document.getElementById('unlockZone');
    const bar = document.getElementById('lockBar');
    if (!zone) return;
    let holdTimer = null;
    let raf = null;
    let started = 0;
    const clear = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      zone.classList.remove('is-holding');
      if (bar) bar.style.width = '0%';
    };
    const complete = () => {
      clear();
      if (!run) return;
      run.locked = false;
      renderRunner();
      KP.toast('Pantalla desbloqueada.');
      paintRunner();
    };
    const step = () => {
      const p = Math.min(1, (performance.now() - started) / 900);
      if (bar) bar.style.width = (p * 100) + '%';
      if (p < 1) raf = requestAnimationFrame(step);
    };
    const begin = (ev) => {
      if (ev && ev.cancelable) ev.preventDefault();
      if (holdTimer) return;
      started = performance.now();
      zone.classList.add('is-holding');
      step();
      holdTimer = setTimeout(complete, 920);
    };
    zone.addEventListener('pointerdown', begin);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => zone.addEventListener(name, clear));
    zone.addEventListener('keydown', (ev) => {
      if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); begin(ev); }
    });
    zone.addEventListener('keyup', clear);
    zone.addEventListener('blur', clear);
  }

  function summaryHTML() {
    const totalSec = Math.round((Date.now() - run.startedAt) / 1000);
    return '<div class="runner-inner" style="justify-content:center">' +
      '<div class="runner-summary">' +
        '<p class="eyebrow accent">' + (run.saved ? 'Sesión guardada' : 'Sesión terminada') + '</p>' +
        '<div class="summary-big">' + run.roundsCompleted + (run.roundsCompleted === 1 ? ' ronda' : ' rondas') + '</div>' +
        '<p class="lede" style="margin:6px auto 0">' + esc(run.config.nombre || 'Intervalos') + '</p>' +
        '<div class="summary-grid">' +
          '<div><strong>' + run.roundsCompleted + '</strong><span>rondas</span></div>' +
          '<div><strong>' + U.fmtClock(run.workMs / 1000) + '</strong><span>trabajo</span></div>' +
          '<div><strong>' + U.fmtDuration(totalSec * 1000) + '</strong><span>total</span></div>' +
        '</div>' +
        (run.saved
          ? '<div class="notice accent">Guardada en el historial y cuenta para la racha semanal.</div>'
          : '<div class="notice">No se guardó porque no llegaste a completar trabajo.</div>') +
        '<div class="btn-row mt-16" style="justify-content:center">' +
          (run.saved ? '' : '<button type="button" class="btn btn-ghost" data-action="interval-close-summary">Cerrar</button>') +
          (run.saved ? '<button type="button" class="btn btn-primary btn-block" data-action="interval-close-summary">Ver en historial</button>' : '') +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function startRun(preset) {
    const cfg = Object.assign({}, preset);
    if (!cfg.preparacionSeg && cfg.preparacionSeg !== 0) cfg.preparacionSeg = 0;
    cfg.trabajoSeg = Math.max(1, Math.round(cfg.trabajoSeg || 30));
    cfg.rondas = Math.max(1, Math.round(cfg.rondas || 1));
    if (!cfg.nombre) cfg.nombre = 'Intervalos';
    if (KP.workout && KP.workout.hasRest && KP.workout.hasRest()) KP.workout.closeRest();
    run = {
      config: cfg,
      phase: 'preparacion',
      round: 1,
      duration: cfg.preparacionSeg,
      remaining: cfg.preparacionSeg * 1000,
      target: Date.now() + cfg.preparacionSeg * 1000,
      paused: false,
      locked: false,
      done: false,
      roundsCompleted: 0,
      workMs: 0,
      startedAt: Date.now(),
      phaseStartedAt: Date.now(),
      timer: null,
      lastBeep: null,
      saved: false
    };
    KP.audio.unlock();
    KP.wake.acquire();
    document.body.classList.add('is-locked');
    renderRunner();
    if (cfg.preparacionSeg <= 0) {
      startPhase('trabajo');
    }
    run.timer = setInterval(tick, 200);
    KP.wake.acquire();
  }

  function togglePause() {
    if (!run || run.done) return;
    if (run.paused) {
      run.target = Date.now() + run.remaining;
      run.paused = false;
    } else {
      run.remaining = Math.max(0, run.target - Date.now());
      run.paused = true;
    }
    paintRunner();
  }

  function finishRun(alreadyCounted) {
    if (!run || run.done) return;
    if (!alreadyCounted && run.phase === 'trabajo') {
      run.workMs += elapsedWorkMs();
      run.roundsCompleted += 1;
    }
    run.done = true;
    clearInterval(run.timer);
    run.timer = null;
    run.locked = false;
    KP.wake.release();
    KP.audio.done();
    KP.vibrate([150, 80, 150, 80, 300]);
    if (run.workMs >= 1000) {
      const session = {
        id: U.uid('s'),
        tipo: 'intervalos',
        inicio: run.startedAt,
        fin: Date.now(),
        estado: 'terminada',
        nombre: (run.config.nombre || 'Intervalos'),
        ejercicios: [],
        intervalo: {
          config: Object.assign({}, run.config),
          rondasCompletadas: run.roundsCompleted,
          trabajoTotalSeg: Math.round(run.workMs / 1000)
        }
      };
      KP.state.sessions.push(session);
      KP.store.save();
      run.saved = true;
    }
    renderRunner();
  }

  function closeRunner() {
    if (!run) return;
    clearInterval(run.timer);
    const el = document.getElementById('runner');
    if (el) el.remove();
    const wasSaved = run.saved;
    run = null;
    document.body.classList.remove('is-locked');
    KP.wake.release();
    if (wasSaved) location.hash = '#/historial';
    else KP.render();
  }

  function stopRun() {
    if (!run || run.done) return;
    const extra = run.phase === 'trabajo' ? elapsedWorkMs() : 0;
    const work = run.workMs + extra;
    const rounds = run.roundsCompleted + (run.phase === 'trabajo' ? 1 : 0);
    KP.confirm({
      title: '¿Terminar la sesión?',
      message: work >= 1000
        ? 'Se guardará el trabajo completado hasta ahora (' + rounds + (rounds === 1 ? ' ronda).' : ' rondas).')
        : 'Todavía no hay trabajo completado, así que no se guardará la sesión.',
      confirmLabel: 'Terminar',
      danger: true
    }).then((ok) => { if (ok) finishRun(false); });
  }

  function toggleLock() {
    if (!run || run.done) return;
    run.locked = !run.locked;
    renderRunner();
    if (run.locked) {
      const zone = document.getElementById('unlockZone');
      if (zone) setTimeout(() => zone.focus(), 40);
    }
  }

  /* ─────────────────────────────── API y acciones ─────────────────────────────── */

  KP.intervals = {
    render: renderIntervals,
    isRunning: () => !!run && !run.done,
    stopAll() {
      if (run) { clearInterval(run.timer); run = null; document.body.classList.remove('is-locked'); KP.wake.release(); }
      const el = document.getElementById('runner');
      if (el) el.remove();
    }
  };

  KP.actions['interval-start'] = (el) => {
    const preset = presetById(el.dataset.id);
    if (!preset) return;
    startRun(preset);
  };
  KP.actions['interval-start-custom'] = () => startRun(Object.assign({}, config, { nombre: config.nombre || 'Personalizado' }));
  KP.actions['interval-load'] = (el) => {
    const preset = presetById(el.dataset.id);
    if (preset) loadPreset(preset);
  };
  KP.actions['interval-delete'] = (el) => deletePreset(el.dataset.id);
  KP.actions['interval-save-preset'] = () => savePreset();
  KP.actions['interval-pause'] = () => togglePause();
  KP.actions['interval-skip'] = () => advancePhase(true);
  KP.actions['interval-stop'] = () => stopRun();
  KP.actions['interval-lock'] = () => toggleLock();
  KP.actions['interval-close-summary'] = () => closeRunner();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && run && !run.done) tick();
  });
})();
