/*
 * KinetikPulse · Núcleo
 * Estado, persistencia local, cálculos, sonido y utilidades compartidas.
 * Sin dependencias externas. Se carga como script clásico para que la app
 * funcione también abierta con file:// (los módulos ES quedan bloqueados ahí).
 */
(function () {
  'use strict';

  const KP = window.KP = window.KP || {};
  const DAY = 86400000;
  const WEEK = 7 * DAY;

  /* ─────────────────────────────── Utilidades ─────────────────────────────── */

  const uid = (prefix) => {
    const rand = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
    return (prefix || 'id') + '_' + Date.now().toString(36) + rand;
  };

  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  // Números en el idioma activo: 62,5 · 1.250 (es) · 62.5 · 1,250 (en)
  const locale = () => (window.KP_I18N ? window.KP_I18N.locale() : 'es-ES');
  const fmtNum = (n, decimals) => {
    const num = Number(n);
    if (!isFinite(num)) return '0';
    const d = decimals == null ? (Math.abs(num % 1) > 0.001 ? 1 : 0) : decimals;
    return num.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString(locale());
  const parseNum = (str) => {
    const n = parseFloat(String(str == null ? '' : str).replace(',', '.').replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : 0;
  };

  const fmtClock = (seconds) => {
    const s = Math.max(0, Math.round(seconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  };

  const fmtDuration = (ms) => {
    const total = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h) return h + ' h ' + String(m).padStart(2, '0') + ' min';
    if (m) return m + ' min ' + String(s).padStart(2, '0') + ' s';
    return s + ' s';
  };

  const startOfDay = (ts) => {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const startOfWeek = (ts) => {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    const offset = (d.getDay() + 6) % 7; // lunes = 0
    d.setDate(d.getDate() - offset);
    return d.getTime();
  };
  const isSameDay = (a, b) => startOfDay(a) === startOfDay(b);

  const fmtDate = (ts) => new Date(ts).toLocaleDateString(locale(), {
    weekday: 'short', day: 'numeric', month: 'short'
  });
  const fmtDateLong = (ts) => new Date(ts).toLocaleDateString(locale(), {
    weekday: 'long', day: 'numeric', month: 'long'
  });
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

  const capitalize = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  /* ─────────────────────────────── Estado ─────────────────────────────── */

  const defaultSettings = () => ({
    descansoDefectoSeg: 90,
    pasoPesoKg: 2.5,
    sonido: true,
    volumen: 0.7,
    vibracion: true,
    idioma: 'es',
    unidades: 'kg',
    objetivoSemanalSesiones: 3
  });

  const defaultState = () => ({
    version: 1,
    settings: defaultSettings(),
    customExercises: [],
    favoritos: [],
    sessions: [],
    activeSessionId: null,
    restMemory: {},
    lastVariant: {},
    presets: [],
    iosHintShown: false,
    autoCloseNotice: null
  });

  let state = defaultState();
  let mode = 'memory';        // 'idb' | 'local' | 'memory'
  let db = null;
  let saveTimer = null;
  let lastSaveError = null;

  const normalizeState = (raw) => {
    if (!raw || typeof raw !== 'object') throw new Error('Datos vacíos');
    const base = defaultState();
    const out = Object.assign(base, raw);
    out.settings = Object.assign(defaultSettings(), raw.settings || {});
    out.customExercises = Array.isArray(raw.customExercises) ? raw.customExercises : [];
    out.favoritos = Array.isArray(raw.favoritos) ? raw.favoritos : [];
    out.sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
    out.restMemory = raw.restMemory && typeof raw.restMemory === 'object' ? raw.restMemory : {};
    out.lastVariant = raw.lastVariant && typeof raw.lastVariant === 'object' ? raw.lastVariant : {};
    out.presets = Array.isArray(raw.presets) ? raw.presets : [];
    out.autoCloseNotice = raw.autoCloseNotice && typeof raw.autoCloseNotice === 'object' ? raw.autoCloseNotice : null;
    if (raw.activeSessionId && !out.sessions.some((s) => s.id === raw.activeSessionId)) {
      out.activeSessionId = null;
    }
    return out;
  };

  const openDB = () => new Promise((resolve) => {
    if (!('indexedDB' in window)) return resolve(null);
    let req;
    try {
      req = indexedDB.open('kinetikpulse', 1);
    } catch (err) {
      return resolve(null);
    }
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    req.onupgradeneeded = () => {
      try { req.result.createObjectStore('kv'); } catch (err) { /* ya existe */ }
    };
    req.onsuccess = () => done(req.result);
    req.onerror = () => done(null);
    req.onblocked = () => done(null);
    setTimeout(() => done(null), 2500);
  });

  const idbGet = (key) => new Promise((resolve) => {
    if (!db) return resolve(undefined);
    try {
      const tx = db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch (err) { resolve(undefined); }
  });

  const idbSet = (key, value) => new Promise((resolve, reject) => {
    if (!db) return reject(new Error('Sin IndexedDB'));
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Error de escritura'));
      tx.onabort = () => reject(tx.error || new Error('Escritura abortada'));
    } catch (err) { reject(err); }
  });

  const readLocal = () => {
    try {
      const raw = localStorage.getItem('kinetikpulse.state');
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  };
  const writeLocal = (snapshot) => {
    try {
      localStorage.setItem('kinetikpulse.state', JSON.stringify(snapshot));
      return true;
    } catch (err) {
      lastSaveError = err;
      return false;
    }
  };

  async function initStore() {
    db = await openDB();
    let raw = null;
    if (db) {
      raw = await idbGet('state');
      mode = 'idb';
    }
    if (!raw) {
      raw = readLocal();
      if (raw) mode = db ? 'idb' : 'local';
    }
    if (raw) {
      try {
        state = normalizeState(raw);
      } catch (err) {
        console.warn('KinetikPulse: datos guardados no válidos, se empieza de cero.', err);
        state = defaultState();
      }
    }
    // Migración de localStorage a IndexedDB si procede.
    if (db && !(await idbGet('state')) && raw) persistNow();
    return state;
  }

  const snapshot = () => JSON.parse(JSON.stringify(state));

  function persistNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const data = snapshot();
    if (mode === 'idb' && db) {
      idbSet('state', data).then(() => { lastSaveError = null; }).catch((err) => {
        lastSaveError = err;
        if (writeLocal(data)) mode = 'local';
      });
    } else if (writeLocal(data)) {
      if (mode === 'memory') mode = 'local';
    }
  }

  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 120);
  }

  /* ───────────────────────────── Catálogo / consultas ───────────────────────── */

  const catalogo = window.KP_CATALOGO;

  function allExercises() {
    // Catálogo estático + ejercicios personalizados del usuario.
    return catalogo.ejercicios.concat(state.customExercises.map((e) => ({
      id: e.id, baseId: e.id, nombre: e.nombre, variante: null, varianteId: null,
      grupo: e.grupo || 'Otro', tipo: e.tipo || 'peso_reps', lastre: !!e.lastre,
      descanso: e.descanso || 60, alias: [e.nombre], custom: true
    })));
  }

  function byId(id) {
    return allExercises().find((e) => e.id === id) || null;
  }

  function baseName(ex) {
    if (!ex) return 'Ejercicio';
    if (ex.custom) return ex.nombre;
    return ex.variante ? ex.nombre + ' · ' + ex.variante : ex.nombre;
  }

  function shortName(ex) {
    if (!ex) return 'Ejercicio';
    return ex.variante || ex.nombre;
  }

  /* ───────────────────────────── Sesiones / series ───────────────────────────── */

  function activeSession() {
    return state.sessions.find((s) => s.id === state.activeSessionId && s.estado === 'en_curso') || null;
  }

  function finishedSessions() {
    return state.sessions.filter((s) => s.estado === 'terminada');
  }

  /* ───────────────── Cierre automático por inactividad ─────────────────
   * Si una sesión queda abierta y no se registra actividad real del
   * entrenamiento (series, ejercicios, inicio) durante 15 minutos, la
   * sesión se cierra sola y su fin queda en la última actividad: el
   * tiempo muerto no cuenta en la duración. Los descansos normales
   * entre series son mucho más cortos que el umbral. */

  const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;

  /** Última actividad real de una sesión (con respaldo para sesiones antiguas sin el campo). */
  function lastActivityOf(session) {
    if (!session) return 0;
    if (session.lastActivity) return session.lastActivity;
    let last = session.inicio || 0;
    for (const se of session.ejercicios || []) {
      for (const set of se.series || []) {
        if (set.completadaEn && set.completadaEn > last) last = set.completadaEn;
      }
    }
    return last;
  }

  /** Marca actividad real en la sesión en curso (o en la indicada). */
  function touchActivity(session) {
    const s = session || activeSession();
    if (!s || s.estado !== 'en_curso') return;
    s.lastActivity = Date.now();
  }

  /**
   * Cierra la sesión en curso si lleva más de 15 min sin actividad.
   * Devuelve la sesión afectada (cerrada o descartada) o null si no tocaba.
   * La sesión con series queda guardada como terminada, con fin = última
   * actividad y marcada con cierreAuto: 'inactividad'; deja un aviso
   * pendiente (state.autoCloseNotice) para mostrarlo una sola vez.
   * Una sesión olvidada sin ninguna serie se descarta en silencio, igual
   * que al terminarla a mano sin series.
   */
  function checkInactivity(now) {
    const s = activeSession();
    if (!s) return null;
    const t = typeof now === 'number' ? now : Date.now();
    const last = lastActivityOf(s);
    if (!last || t - last <= INACTIVITY_LIMIT_MS) return null;
    if (sessionSets(s) > 0) {
      s.estado = 'terminada';
      s.fin = last;
      s.cierreAuto = 'inactividad';
      state.autoCloseNotice = { inicio: s.inicio, fin: last };
    } else {
      state.sessions = state.sessions.filter((x) => x.id !== s.id);
    }
    if (state.activeSessionId === s.id) state.activeSessionId = null;
    save();
    return s;
  }

  /** Volumen de una serie (criterio único en toda la app). */
  function setVolume(ex, set) {
    if (!ex) return 0;
    if (ex.tipo === 'peso_reps') return Math.max(0, (set.pesoKg || 0) * (set.reps || 0));
    if (ex.tipo === 'reps') return Math.max(0, (set.pesoKg || 0) * (set.reps || 0)); // solo lastre
    return 0; // tiempo / distancia no generan volumen en kg
  }

  function setLabel(ex, set) {
    if (!ex) return '';
    if (ex.tipo === 'tiempo') return fmtClock(set.tiempoSeg || 0);
    if (ex.tipo === 'distancia_tiempo') {
      const dist = set.distanciaM ? fmtInt(set.distanciaM) + ' m · ' : '';
      return dist + fmtClock(set.tiempoSeg || 0);
    }
    const weight = ex.tipo === 'reps'
      ? (set.pesoKg ? '+' + fmtNum(set.pesoKg) + ' kg' : (window.KP_I18N ? window.KP_I18N.t('PC') : 'PC'))
      : fmtNum(set.pesoKg) + ' kg';
    return weight + ' × ' + (set.reps || 0);
  }

  function sessionVolume(session) {
    let total = 0;
    for (const se of session.ejercicios || []) {
      const ex = byId(se.exerciseId);
      for (const set of se.series || []) total += setVolume(ex, set);
    }
    return Math.round(total);
  }

  function sessionSets(session) {
    return (session.ejercicios || []).reduce((n, se) => n + (se.series || []).length, 0);
  }

  /** Última sesión terminada (sin contar la actual) en la que aparece el ejercicio. */
  function lastPerformance(exerciseId) {
    const sessions = finishedSessions()
      .filter((s) => s.tipo === 'gimnasio')
      .sort((a, b) => (b.fin || b.inicio) - (a.fin || a.inicio));
    for (const s of sessions) {
      const se = (s.ejercicios || []).find((x) => x.exerciseId === exerciseId && (x.series || []).length);
      if (se) return { session: s, series: se.series, fecha: s.fin || s.inicio };
    }
    return null;
  }

  /** Mejor serie histórica de un ejercicio (peso, luego reps, luego 1RM). */
  function bestPerformance(exerciseId) {
    let best = null;
    for (const s of finishedSessions()) {
      if (s.tipo !== 'gimnasio') continue;
      for (const se of s.ejercicios || []) {
        if (se.exerciseId !== exerciseId) continue;
        for (const set of se.series || []) {
          const candidate = {
            pesoKg: set.pesoKg || 0,
            reps: set.reps || 0,
            tiempoSeg: set.tiempoSeg || 0,
            distanciaM: set.distanciaM || 0,
            fecha: s.fin || s.inicio,
            e1rm: estimate1RM(set.pesoKg, set.reps)
          };
          if (!best) { best = candidate; continue; }
          if (candidate.pesoKg > best.pesoKg ||
            (candidate.pesoKg === best.pesoKg && candidate.reps > best.reps) ||
            (candidate.pesoKg === best.pesoKg && candidate.reps === best.reps && candidate.e1rm > best.e1rm)) {
            best = candidate;
          }
        }
      }
    }
    return best;
  }

  /** ¿La serie candidata supera lo registrado hasta ahora? (incluye la sesión activa). */
  function isRecord(exerciseId, candidate) {
    let bestWeight = -1;
    let bestReps = -1;
    const consider = (set) => {
      const w = set.pesoKg || 0;
      const r = set.reps || 0;
      if (w > bestWeight || (w === bestWeight && r > bestReps)) {
        bestWeight = w;
        bestReps = r;
      }
    };
    for (const s of state.sessions) {
      if (s.tipo !== 'gimnasio') continue;
      for (const se of s.ejercicios || []) {
        if (se.exerciseId !== exerciseId) continue;
        for (const set of se.series || []) consider(set);
      }
    }
    const w = candidate.pesoKg || 0;
    const r = candidate.reps || 0;
    if (bestWeight < 0) return (w > 0 || r > 0);
    return w > bestWeight || (w === bestWeight && r > bestReps);
  }

  function estimate1RM(weight, reps) {
    const w = Number(weight) || 0;
    const r = Number(reps) || 0;
    if (w <= 0 || r < 1 || r > 12) return 0;
    return w * (1 + r / 30);
  }

  /* ───────────────────────────── Estadísticas ───────────────────────────── */

  function sessionsSince(days) {
    const cutoff = Date.now() - days * DAY;
    return finishedSessions().filter((s) => (s.fin || s.inicio) >= cutoff);
  }

  function stats(days) {
    const list = sessionsSince(days);
    const gym = list.filter((s) => s.tipo === 'gimnasio');
    const intervals = list.filter((s) => s.tipo === 'intervalos');
    let volume = 0;
    let sets = 0;
    const byGroup = {};
    for (const s of gym) {
      for (const se of s.ejercicios || []) {
        const ex = byId(se.exerciseId);
        const group = ex ? ex.grupo : 'Otro';
        for (const set of se.series || []) {
          const v = setVolume(ex, set);
          volume += v;
          sets += 1;
          byGroup[group] = (byGroup[group] || 0) + v;
        }
      }
    }
    return {
      sessions: list.length,
      gym: gym.length,
      intervals: intervals.length,
      volume: Math.round(volume),
      sets,
      byGroup
    };
  }

  /** Semanas consecutivas (lunes-domingo) con al menos una sesión. */
  function streakWeeks() {
    const weeks = new Set();
    for (const s of finishedSessions()) weeks.add(startOfWeek(s.fin || s.inicio));
    let cursor = startOfWeek(Date.now());
    if (!weeks.has(cursor)) cursor -= WEEK; // la semana en curso no rompe la racha
    let count = 0;
    while (weeks.has(cursor)) { count += 1; cursor -= WEEK; }
    return count;
  }

  function weekProgress() {
    const monday = startOfWeek(Date.now());
    const count = finishedSessions().filter((s) => (s.fin || s.inicio) >= monday).length;
    const goal = Math.max(1, state.settings.objetivoSemanalSesiones || 3);
    return { count, goal, ratio: Math.min(1, count / goal) };
  }

  function intervalStats(days) {
    const list = sessionsSince(days).filter((s) => s.tipo === 'intervalos');
    let rounds = 0;
    let work = 0;
    for (const s of list) {
      rounds += (s.intervalo && s.intervalo.rondasCompletadas) || 0;
      work += (s.intervalo && s.intervalo.trabajoTotalSeg) || 0;
    }
    return { sessions: list.length, rounds, work };
  }

  /** Datos por ejercicio para Progreso. */
  function exerciseProgress() {
    const map = new Map();
    const sessions = finishedSessions().filter((s) => s.tipo === 'gimnasio')
      .sort((a, b) => (a.fin || a.inicio) - (b.fin || b.inicio));
    for (const s of sessions) {
      for (const se of s.ejercicios || []) {
        if (!(se.series || []).length) continue;
        const ex = byId(se.exerciseId);
        if (!ex) continue;
        if (!map.has(se.exerciseId)) {
          map.set(se.exerciseId, {
            exerciseId: se.exerciseId, ex, sets: 0, volume: 0,
            best: null, e1rm: 0, last: 0, timeline: []
          });
        }
        const item = map.get(se.exerciseId);
        let sessionBest = null;
        for (const set of se.series) {
          item.sets += 1;
          item.volume += setVolume(ex, set);
          if (!item.best || (set.pesoKg || 0) > item.best.pesoKg ||
            ((set.pesoKg || 0) === item.best.pesoKg && (set.reps || 0) > item.best.reps)) {
            item.best = { pesoKg: set.pesoKg || 0, reps: set.reps || 0, fecha: s.fin || s.inicio };
          }
          const rm = estimate1RM(set.pesoKg, set.reps);
          if (rm > item.e1rm) item.e1rm = rm;
          if (!sessionBest || (set.pesoKg || 0) > sessionBest) sessionBest = set.pesoKg || 0;
        }
        item.last = s.fin || s.inicio;
        item.timeline.push({ fecha: item.last, value: sessionBest || 0 });
        if (item.timeline.length > 12) item.timeline.shift();
      }
    }
    return Array.from(map.values()).sort((a, b) => b.last - a.last);
  }

  function recentRecords(limit) {
    return exerciseProgress()
      .filter((p) => p.best && p.best.pesoKg > 0)
      .sort((a, b) => b.best.fecha - a.best.fecha)
      .slice(0, limit || 6);
  }

  /* ───────────────────────────── Sonido ───────────────────────────── */

  const audio = (() => {
    let ctx = null;
    let unlocked = false;

    function ensure() {
      if (!state.settings.sonido) return null;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        unlocked = true;
        return ctx;
      } catch (err) { return null; }
    }

    function tone(freq, duration, opts) {
      const c = ensure();
      if (!c) return;
      const o = opts || {};
      const when = c.currentTime + (o.delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, when);
      const vol = clamp((o.gain == null ? 0.5 : o.gain) * state.settings.volumen, 0.0001, 1);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(vol, when + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(gain).connect(c.destination);
      osc.start(when);
      osc.stop(when + duration + 0.03);
    }

    return {
      unlock() { ensure(); },
      get unlocked() { return unlocked; },
      tick() { tone(880, 0.06, { gain: 0.18, type: 'square' }); },
      countdown() { tone(880, 0.09, { gain: 0.32, type: 'square' }); },
      phase() { tone(660, 0.16, { gain: 0.4 }); tone(990, 0.22, { gain: 0.4, delay: 0.2 }); },
      work() { tone(520, 0.14, { gain: 0.45, type: 'triangle' }); tone(780, 0.22, { gain: 0.45, type: 'triangle', delay: 0.16 }); },
      rest() { tone(420, 0.2, { gain: 0.4, type: 'sine' }); tone(300, 0.26, { gain: 0.35, type: 'sine', delay: 0.22 }); },
      done() {
        [0, 0.18, 0.36].forEach((d, i) => tone(760 + i * 120, 0.22, { gain: 0.5, delay: d, type: 'triangle' }));
      },
      restEnd() {
        [0, 0.22, 0.44, 0.66].forEach((d) => tone(980, 0.16, { gain: 0.55, delay: d, type: 'square' }));
      }
    };
  })();

  /* ───────────────────────────── Vibración / Wake Lock ───────────────────────────── */

  function vibrate(pattern) {
    if (!state.settings.vibracion) return false;
    try {
      if (navigator.vibrate) { navigator.vibrate(pattern || 120); return true; }
    } catch (err) { /* no disponible */ }
    return false;
  }

  const wake = (() => {
    let sentinel = null;
    let wanted = false;
    let supported = 'wakeLock' in navigator;

    async function acquire() {
      wanted = true;
      if (!supported) return false;
      if (sentinel) return true;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        sentinel.addEventListener('release', () => { sentinel = null; });
        return true;
      } catch (err) {
        sentinel = null;
        return false;
      }
    }
    function release() {
      wanted = false;
      if (sentinel) {
        try { sentinel.release(); } catch (err) { /* ignorar */ }
        sentinel = null;
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && wanted) acquire();
    });
    return {
      acquire, release,
      get active() { return !!sentinel; },
      get supported() { return supported; }
    };
  })();

  /* ───────────────────────────── UI: toasts y modales ───────────────────────────── */

  function toast(message, opts) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const o = opts || {};
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="toast-msg">' + esc(message) + '</span>' +
      (o.actionLabel ? '<button type="button" class="toast-action">' + esc(o.actionLabel) + '</button>' : '');
    root.appendChild(el);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 220);
    };
    const timer = setTimeout(close, o.duration || 4200);
    if (o.actionLabel) {
      el.querySelector('.toast-action').addEventListener('click', () => {
        close();
        if (typeof o.onAction === 'function') o.onAction();
      });
    }
    return close;
  }

  let modalSeq = 0;

  function modal(options) {
    const o = options || {};
    const root = document.getElementById('modalRoot');
    const titleId = 'modalTitle-' + (++modalSeq);
    return new Promise((resolve) => {
      const dlg = document.createElement('dialog');
      dlg.className = 'modal' + (o.className ? ' ' + o.className : '');
      const actions = o.actions || [];
      dlg.innerHTML =
        '<div class="modal-head">' +
          '<h2 id="' + titleId + '">' + esc(o.title || '') + '</h2>' +
          '<button type="button" class="icon-btn modal-close" aria-label="Cerrar">✕</button>' +
        '</div>' +
        '<div class="modal-body">' + (o.html || '') + '</div>' +
        (actions.length ? '<div class="modal-actions">' + actions.map((a, i) =>
          '<button type="button" class="btn ' + (a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-ghost') +
          '" data-index="' + i + '">' + esc(a.label) + '</button>').join('') + '</div>' : '');
      dlg.setAttribute('aria-labelledby', titleId);
      root.appendChild(dlg);
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        try { dlg.close(); } catch (err) { /* ignorar */ }
        dlg.remove();
        resolve(value);
      };
      dlg.querySelector('.modal-close').addEventListener('click', () => finish(o.dismissValue === undefined ? null : o.dismissValue));
      dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); finish(o.dismissValue === undefined ? null : o.dismissValue); });
      dlg.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-index]');
        if (btn) finish(actions[Number(btn.dataset.index)].value);
        else if (ev.target === dlg) finish(o.dismissValue === undefined ? null : o.dismissValue);
      });
      if (typeof o.onMount === 'function') {
        try { o.onMount(dlg, finish); } catch (err) { console.error(err); }
      }
      try { dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); }
      const focusable = dlg.querySelector('[autofocus], input, textarea, button');
      if (focusable) setTimeout(() => { try { focusable.focus(); } catch (err) { /* ignorar */ } }, 30);
    });
  }

  function confirmDialog(options) {
    const o = options || {};
    return modal({
      title: o.title || '¿Seguro?',
      html: '<p class="modal-text">' + esc(o.message || '') + '</p>',
      actions: [
        { label: o.cancelLabel || 'Cancelar', value: false, kind: 'ghost' },
        { label: o.confirmLabel || 'Confirmar', value: true, kind: o.danger ? 'danger' : 'primary' }
      ],
      dismissValue: false
    }).then((v) => v === true);
  }

  /* ───────────────────────────── Persistencia de ajustes ───────────────────────────── */

  function updateSettings(patch) {
    Object.assign(state.settings, patch);
    save();
  }

  /* ───────────────────────────── API pública ───────────────────────────── */

  KP.util = {
    uid, esc, clamp, fmtNum, fmtInt, parseNum, fmtClock, fmtDuration,
    startOfDay, startOfWeek, isSameDay, fmtDate, fmtDateLong, fmtTime, capitalize, DAY, WEEK
  };
  KP.defaultState = defaultState;
  KP.normalizeState = normalizeState;
  KP.store = {
    init: initStore,
    save: save,
    flush: persistNow,
    get mode() { return mode; },
    get dbAvailable() { return !!db; },
    get lastError() { return lastSaveError; },
    snapshot: snapshot,
    replace(newState) {
      state = normalizeState(newState);
      persistNow();
      return state;
    },
    reset() {
      state = defaultState();
      persistNow();
      return state;
    }
  };
  Object.defineProperty(KP, 'state', { get: () => state });
  Object.defineProperty(KP, 'catalogo', { get: () => catalogo });

  KP.allExercises = allExercises;
  KP.byId = byId;
  KP.baseName = baseName;
  KP.shortName = shortName;
  KP.activeSession = activeSession;
  KP.finishedSessions = finishedSessions;
  KP.lastActivityOf = lastActivityOf;
  KP.touchActivity = touchActivity;
  KP.checkInactivity = checkInactivity;
  KP.INACTIVITY_LIMIT_MS = INACTIVITY_LIMIT_MS;
  KP.setVolume = setVolume;
  KP.setLabel = setLabel;
  KP.sessionVolume = sessionVolume;
  KP.sessionSets = sessionSets;
  KP.lastPerformance = lastPerformance;
  KP.bestPerformance = bestPerformance;
  KP.isRecord = isRecord;
  KP.estimate1RM = estimate1RM;
  KP.sessionsSince = sessionsSince;
  KP.stats = stats;
  KP.streakWeeks = streakWeeks;
  KP.weekProgress = weekProgress;
  KP.intervalStats = intervalStats;
  KP.exerciseProgress = exerciseProgress;
  KP.recentRecords = recentRecords;

  KP.audio = audio;
  KP.vibrate = vibrate;
  KP.wake = wake;

  KP.toast = toast;
  KP.modal = modal;
  KP.confirm = confirmDialog;
  KP.updateSettings = updateSettings;

  // Guardar al salir o al ocultar la pestaña: la sesión en curso nunca se pierde.
  window.addEventListener('pagehide', persistNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistNow();
  });
})();
