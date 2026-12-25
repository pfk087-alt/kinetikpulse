/*
 * KinetikPulse · Aplicación
 * Arranque, navegación, inicio, biblioteca, teclado numérico, progreso,
 * historial, ajustes, datos y PWA.
 */
(function () {
  'use strict';

  const KP = window.KP;
  const U = KP.util;
  const esc = U.esc;
  const qs = (sel, root) => (root || document).querySelector(sel);
  const app = () => document.getElementById('app');

  KP.actions = KP.actions || {};

  /* ─────────────────────────────── Pictogramas ─────────────────────────────── */

  // Clave de pictograma de un ejercicio (baseId) o de una base de biblioteca
  // (id). Los personalizados usan el pictograma genérico.
  function pictogramKey(ex) {
    if (!ex) return null;
    if (ex.custom) return 'generico';
    return ex.baseId || ex.id || null;
  }

  function pictogramURI(ex) {
    const pics = KP.pictogramas;
    if (!pics) return null;
    const key = pictogramKey(ex);
    return (key && pics[key]) || pics['generico'] || null;
  }

  // Miniatura junto al nombre. Al tocarla se abre el pictograma en grande
  // (acción global 'pictogram'): en la biblioteca, onLibraryClick la deja
  // pasar sin seleccionar el ejercicio; en el resto de vistas no hay
  // manejador intermedio y el [data-action] más cercano es la miniatura.
  // Dentro de un <button> (exItemHTML) se usa <span> para no anidar botones.
  function pictogramThumbHTML(ex, className, tag) {
    const uri = pictogramURI(ex);
    if (!uri) return '';
    const key = pictogramKey(ex) || 'generico';
    const attrs = ' class="' + className + '" data-action="pictogram" data-picto="' + esc(key) + '"' +
      ' data-name="' + esc(ex.nombre || '') + '"' +
      ' aria-label="Ver pictograma de ' + esc(ex.nombre || 'ejercicio') + '"';
    const img = '<img src="' + uri + '" alt="" loading="lazy">';
    if (tag === 'span') return '<span' + attrs + ' role="button">' + img + '</span>';
    return '<button type="button"' + attrs + '>' + img + '</button>';
  }

  KP.pictogramThumbHTML = pictogramThumbHTML;

  // Visor a pantalla completa en #overlayRoot (mismo patrón que el descanso).
  KP.openPictogram = function (key, name) {
    const pics = KP.pictogramas;
    const uri = (pics && (pics[key] || pics['generico'])) || null;
    if (!uri) return;
    const root = document.getElementById('overlayRoot');
    if (!root) return;
    const old = root.querySelector('.pic-overlay');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'pic-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Pictograma de ' + (name || 'ejercicio'));
    el.innerHTML =
      '<figure class="pic-figure">' +
        '<img src="' + uri + '" alt="">' +
        (name ? '<figcaption>' + esc(name) + '</figcaption>' : '') +
      '</figure>' +
      '<button type="button" class="icon-btn pic-close" aria-label="Cerrar pictograma">✕</button>';
    root.appendChild(el);
    document.body.classList.add('is-locked');
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    const close = () => {
      el.remove();
      document.body.classList.remove('is-locked');
      document.removeEventListener('keydown', onKey);
    };
    el.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  };

  KP.actions['pictogram'] = (el) => {
    KP.openPictogram(el.dataset.picto, el.dataset.name || '');
  };

  /* ─────────────────────────────── Iconos ─────────────────────────────── */

  const ICONS = {
    train: '<path d="M4 9v6M20 9v6M7 7v10M17 7v10M7 12h10"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
    chart: '<path d="M4 19V5M4 19h16"/><path d="M7 15l4-4 3 2 5-6"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>'
  };

  function icon(name, className) {
    return '<svg class="' + (className || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONS[name] || '') + '</svg>';
  }
  KP.icon = icon;

  /* ─────────────────────────────── Navegación ─────────────────────────────── */

  const ROUTES = ['entrenar', 'intervalos', 'progreso', 'historial', 'sesion'];
  let lastRoute = null;

  function currentRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return ROUTES.indexOf(raw) >= 0 ? raw : 'entrenar';
  }

  function navigate(route) {
    const hash = '#/' + route;
    if (location.hash === hash) { render(); return; }
    location.hash = hash;
  }

  function updateNav(route) {
    const navRoute = route === 'sesion' ? 'entrenar' : route;
    document.querySelectorAll('[data-route]').forEach((btn) => {
      if (btn.dataset.route === navRoute) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const chip = document.getElementById('sessionChip');
    const session = KP.activeSession();
    if (chip) {
      if (session && route !== 'sesion') {
        chip.hidden = false;
        chip.dataset.liveStart = String(session.inicio);
      } else {
        chip.hidden = true;
      }
    }
    const titles = {
      entrenar: 'KinetikPulse · Entrenar',
      intervalos: 'KinetikPulse · Intervalos',
      progreso: 'KinetikPulse · Progreso',
      historial: 'KinetikPulse · Historial',
      sesion: 'KinetikPulse · Sesión en curso'
    };
    document.title = window.KP_I18N ? window.KP_I18N.t(titles[route] || 'KinetikPulse') : (titles[route] || 'KinetikPulse');
  }

  function render() {
    let route = currentRoute();
    if (route === 'sesion' && !KP.activeSession()) {
      location.hash = '#/entrenar';
      return;
    }
    const same = route === lastRoute;
    const y = window.scrollY;
    try {
      if (route === 'entrenar') renderHome();
      else if (route === 'sesion') KP.workout.render();
      else if (route === 'intervalos') KP.intervals.render();
      else if (route === 'progreso') renderProgress();
      else if (route === 'historial') renderHistory();
    } catch (err) {
      console.error(err);
      app().innerHTML = '<div class="empty"><strong>Algo no ha ido bien</strong>Recarga la app. Tus datos siguen guardados en este dispositivo.</div>';
    }
    if (same) window.scrollTo(0, y);
    else window.scrollTo(0, 0);
    lastRoute = route;
    updateNav(route);
  }
  KP.render = render;

  function clockTick() {
    const now = Date.now();
    document.querySelectorAll('[data-live-start]').forEach((el) => {
      const start = Number(el.dataset.liveStart);
      if (!start) return;
      el.textContent = U.fmtClock((now - start) / 1000);
    });
  }

  /* ─────────────────────────────── Inicio ─────────────────────────────── */

  function recentExercises(limit) {
    const seen = new Set();
    const out = [];
    const sessions = KP.finishedSessions().filter((s) => s.tipo === 'gimnasio')
      .sort((a, b) => (b.fin || b.inicio) - (a.fin || a.inicio));
    for (const s of sessions) {
      for (const se of (s.ejercicios || []).slice().reverse()) {
        const ex = KP.byId(se.exerciseId);
        if (ex && !seen.has(ex.id)) {
          seen.add(ex.id);
          out.push(ex);
          if (out.length >= (limit || 4)) return out;
        }
      }
    }
    return out;
  }

  function statCard(label, value, sub) {
    return '<div class="stat-card">' +
      '<div class="stat-label">' + esc(label) + '</div>' +
      '<div class="stat-value">' + value + '</div>' +
      '<div class="stat-sub">' + esc(sub) + '</div>' +
    '</div>';
  }

  function renderHome() {
    const active = KP.activeSession();
    const week = KP.weekProgress();
    const s7 = KP.stats(7);
    const streak = KP.streakWeeks();
    const dateLabel = U.capitalize(U.fmtDateLong(Date.now()));
    const recent = active ? [] : recentExercises(4);

    let heroAction = '';
    let continueCard = '';
    if (active) {
      const sets = KP.sessionSets(active);
      continueCard =
        '<div class="continue-card">' +
          '<div class="continue-top"><span class="continue-label">Sesión en curso</span>' +
            '<span class="live-pill"><span class="dot" aria-hidden="true"></span><time data-live-start="' + active.inicio + '">0:00</time></span>' +
          '</div>' +
          '<h2 class="h3" style="margin-top:6px">' + esc(active.nombre || 'Sesión de gimnasio') + '</h2>' +
          '<div class="continue-stats">' +
            '<div><strong>' + active.ejercicios.length + '</strong><span>' + (active.ejercicios.length === 1 ? 'ejercicio' : 'ejercicios') + '</span></div>' +
            '<div><strong>' + sets + '</strong><span>' + (sets === 1 ? 'serie' : 'series') + '</span></div>' +
            '<div><strong>' + U.fmtInt(KP.sessionVolume(active)) + '</strong><span>kg volumen</span></div>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-lg btn-block" data-action="session-continue">Continuar sesión</button>' +
        '</div>';
      heroAction = '<button type="button" class="btn btn-primary btn-lg btn-block" data-action="session-continue">Continuar sesión</button>' +
        '<button type="button" class="btn btn-ghost btn-lg btn-block" data-route="intervalos">' + icon('timer') + ' Intervalos</button>';
    } else {
      heroAction = '<button type="button" class="btn btn-primary btn-lg btn-block" data-action="session-start">' + icon('plus') + ' Empezar sesión</button>' +
        '<button type="button" class="btn btn-ghost btn-lg btn-block" data-route="intervalos">' + icon('timer') + ' Intervalos</button>';
      continueCard = '';
    }

    const quick = recent.length ? (
      '<section class="section" aria-labelledby="quickTitle">' +
        '<div class="section-head"><h2 class="h3" id="quickTitle">Empezar rápido</h2><span class="small">2 toques hasta la primera serie</span></div>' +
        '<div class="quick-grid">' + recent.map((ex) => {
          const last = KP.lastPerformance(ex.id);
          const lastLabel = last && last.series.length ? KP.setLabel(ex, last.series[last.series.length - 1]) : 'Nuevo';
          return '<button type="button" class="quick-chip" data-action="quick-start" data-id="' + ex.id + '">' +
            '<span class="qc-name">' + esc(KP.baseName(ex)) + '</span>' +
            '<span class="qc-sub">' + esc(lastLabel) + '</span>' +
          '</button>';
        }).join('') + '</div>' +
      '</section>'
    ) : '';

    app().innerHTML =
      '<section class="view" aria-labelledby="homeTitle">' +
        '<div class="hero">' +
          '<p class="eyebrow">Hoy · ' + esc(dateLabel) + '</p>' +
          '<h1 class="display" id="homeTitle">Haz que cada serie cuente.</h1>' +
          '<p class="lede">Registra cargas sin fricción, descansa con temporizador automático y mira cómo progresa cada sesión. Fuerza y combate en un solo historial.</p>' +
          '<div class="hero-actions">' + heroAction + '</div>' +
          continueCard +
        '</div>' +
        '<div class="stats-grid">' +
          statCard('Sesiones · 7 días', String(s7.sessions), s7.gym + ' gym · ' + s7.intervals + (s7.intervals === 1 ? ' intervalo' : ' intervalos')) +
          statCard('Volumen · 7 días', U.fmtInt(s7.volume), 'kg · peso × reps') +
          statCard('Racha semanal', String(streak), streak === 1 ? 'semana seguida' : 'semanas seguidas') +
        '</div>' +
        '<div class="goal-card">' +
          '<div class="goal-top"><strong>' + week.count + ' de ' + week.goal + ' esta semana</strong>' +
            '<span>' + (week.ratio >= 1 ? 'Objetivo cumplido' : 'Objetivo semanal') + '</span></div>' +
          '<div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + week.goal + '" aria-valuenow="' + week.count + '" aria-label="Progreso del objetivo semanal"><i class="' + (week.ratio >= 1 ? 'full' : '') + '" style="width:' + (week.ratio * 100) + '%"></i></div>' +
          '<p class="goal-note">La semana en curso sin entrenar no rompe la racha. Sin mensajes de culpa.</p>' +
        '</div>' +
        quick +
        '<p class="local-note">' + icon('shield') + '<span><strong>Local y privado.</strong> Tus datos se guardan solo en este dispositivo. Sin cuenta, sin anuncios y sin límites artificiales.</span></p>' +
        '<section class="section" aria-labelledby="whyTitle">' +
          '<div class="section-head"><h2 class="h3" id="whyTitle">Pensada para el gimnasio</h2></div>' +
          '<div class="feature-grid">' +
            '<div class="feature"><strong>Registro en dos toques</strong><span>Última carga y última sesión de la variante siempre a la vista.</span></div>' +
            '<div class="feature"><strong>Descansos automáticos</strong><span>Sugeridos por ejercicio, recordados por variante, con −15/+15 y pausa.</span></div>' +
            '<div class="feature"><strong>Progreso real</strong><span>Récords, 1RM estimado, volumen y racha sin castigar.</span></div>' +
          '</div>' +
        '</section>' +
      '</section>';
  }

  /* ─────────────────────────────── Utilidades de datos ─────────────────────────────── */

  const norm = (s) => String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function libraryBases() {
    const custom = (KP.state.customExercises || []).map((e) => ({
      id: e.id, nombre: e.nombre, grupo: e.grupo || 'Otro',
      alias: [e.nombre], custom: true, variantes: []
    }));
    return KP.catalogo.bases().concat(custom);
  }

  function entryForBase(base) {
    if (base.custom) return KP.byId(base.id);
    if (!base.variantes || !base.variantes.length) return KP.catalogo.porId(base.id);
    return null;
  }

  function filteredBases(group, query) {
    const q = norm(query);
    return libraryBases().filter((b) => {
      if (group && group !== 'Todos' && b.grupo !== group) return false;
      if (!q) return true;
      const haystack = [b.nombre, b.grupo].concat(b.alias || [])
        .concat((b.variantes || []).map((v) => v.variante))
        .map(norm).join(' ');
      return haystack.indexOf(q) >= 0;
    });
  }

  function toggleFavorite(baseId) {
    const favs = KP.state.favoritos;
    const idx = favs.indexOf(baseId);
    if (idx >= 0) favs.splice(idx, 1);
    else favs.push(baseId);
    KP.store.save();
  }

  /* ─────────────────────────────── Biblioteca ─────────────────────────────── */

  let activeLibrary = null;
  let librarySeq = 0;

  function openLibrary(opts) {
    // Evita apilar dos bibliotecas si se pulsa dos veces seguidas.
    if (activeLibrary) return activeLibrary;
    const options = opts || {};
    const key = 'lib' + (++librarySeq);
    const dom = {
      search: key + 'Search', chips: key + 'Chips', results: key + 'Results',
      form: key + 'Form', name: key + 'Name', group: key + 'Group',
      type: key + 'Type', lastre: key + 'Lastre'
    };
    let group = 'Todos';
    let query = '';
    let view = 'list';
    let base = null;
    let finishModal = null;

    activeLibrary = KP.modal({
      title: 'Añadir ejercicio',
      className: 'modal-lib',
      html:
        '<div class="search-wrap">' + icon('search') +
          '<input class="search-input" id="' + dom.search + '" type="search" placeholder="Busca press banca, dominada, remo…" autocomplete="off" spellcheck="false" aria-label="Buscar ejercicio">' +
        '</div>' +
        '<div class="chips" id="' + dom.chips + '" role="group" aria-label="Filtrar por grupo muscular">' +
          KP.catalogo.grupos.map((g) => '<button type="button" class="chip" data-group="' + esc(g) + '" aria-pressed="' + (g === 'Todos') + '">' + esc(g) + '</button>').join('') +
        '</div>' +
        '<div id="' + dom.results + '"></div>',
      actions: [],
      onMount: (dlg, finish) => {
        finishModal = finish;
        const body = dlg.querySelector('.modal-body');
        const search = dlg.querySelector('#' + dom.search);
        // Corrige el aria-pressed inicial del chip Todos.
        dlg.querySelectorAll('[data-group]').forEach((chip) => {
          chip.setAttribute('aria-pressed', chip.dataset.group === 'Todos' ? 'true' : 'false');
          chip.addEventListener('click', () => {
            group = chip.dataset.group;
            dlg.querySelectorAll('[data-group]').forEach((c) => c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'));
            renderResults();
          });
        });
        search.addEventListener('input', () => { query = search.value; renderResults(); });
        body.addEventListener('click', onLibraryClick);
        body.addEventListener('submit', onLibrarySubmit);

        function setView(next) {
          view = next;
          renderResults();
          body.scrollTop = 0;
        }

        function pick(ex) {
          if (!ex) return;
          finishModal(ex);
        }

        function baseItemHTML(b) {
          const fav = KP.state.favoritos.indexOf(b.id) >= 0;
          const count = b.custom ? 'Personalizado' : (b.variantes && b.variantes.length ? b.variantes.length + ' variantes' : 'Ejercicio');
          return '<div class="lib-item">' +
            pictogramThumbHTML(b, 'lib-pic') +
            '<button type="button" class="lib-main-btn" data-base="' + esc(b.id) + '">' +
              '<span class="lib-main"><span class="lib-name">' + esc(b.nombre) + '</span>' +
              '<span class="lib-sub">' + esc(b.grupo) + ' · ' + esc(count) + '</span></span>' +
              '<span class="lib-add" aria-hidden="true">＋</span>' +
            '</button>' +
            '<button type="button" class="star' + (fav ? ' on' : '') + '" data-fav="' + esc(b.id) + '" aria-label="' + (fav ? 'Quitar de favoritos' : 'Añadir a favoritos') + '" aria-pressed="' + fav + '">' + (fav ? '★' : '☆') + '</button>' +
          '</div>';
        }

        function exItemHTML(ex) {
          return '<button type="button" class="lib-item" data-pick-ex="' + esc(ex.id) + '">' +
            pictogramThumbHTML(ex, 'lib-pic', 'span') +
            '<span class="lib-main"><span class="lib-name">' + esc(KP.baseName(ex)) + '</span>' +
            '<span class="lib-sub">' + esc(ex.grupo) + (ex.variante ? ' · variante' : '') + '</span></span>' +
            '<span class="lib-add" aria-hidden="true">＋</span>' +
          '</button>';
        }

        function renderResults() {
          const root = dlg.querySelector('#' + dom.results);
          if (!root) return;
          if (view === 'create') {
            root.innerHTML = createFormHTML();
            return;
          }
          if (view === 'variants' && base) {
            const lastVariant = KP.state.lastVariant[base.id];
            const lastEntry = lastVariant ? (base.variantes || []).find((v) => v.varianteId === lastVariant) : null;
            root.innerHTML =
              '<div class="row mb-12"><button type="button" class="text-btn" data-view-list>‹ Biblioteca</button>' +
                '<span class="spacer"></span><span class="small">' + esc(base.nombre) + '</span></div>' +
              (lastEntry ? '<p class="last-variant-hint">Última variante usada: <strong>' + esc(lastEntry.variante) + '</strong></p>' :
                '<p class="last-variant-hint">Elige la variante. Cada una guarda su propio historial y récords.</p>') +
              '<div class="variant-list">' + (base.variantes || []).map((v) =>
                '<button type="button" class="variant-btn" data-variant="' + esc(v.id) + '">' +
                  '<span class="v-name">' + esc(v.variante) + '</span>' +
                  (lastVariant === v.varianteId ? '<span class="badge accent">Última</span>' : '<span class="v-meta">' + U.fmtClock(v.descanso) + ' descanso</span>') +
                '</button>').join('') + '</div>';
            return;
          }

          const bases = filteredBases(group, query);
          let html = '';

          if (!query && group === 'Todos') {
            const recents = recentExercises(5);
            if (recents.length) {
              html += '<div class="lib-section-title">Recientes</div><div class="lib-list">' +
                recents.map(exItemHTML).join('') + '</div>';
            }
            const favs = bases.filter((b) => KP.state.favoritos.indexOf(b.id) >= 0);
            if (favs.length) {
              html += '<div class="lib-section-title">Favoritos</div><div class="lib-list">' +
                favs.map(baseItemHTML).join('') + '</div>';
            }
          }

          if (!bases.length) {
            html += '<div class="empty" style="margin-top:8px"><strong>Sin resultados</strong>Prueba otro nombre o crea un ejercicio personalizado.</div>';
          } else {
            html += '<div class="lib-section-title">' + (query ? 'Resultados' : group === 'Todos' ? 'Todos los ejercicios' : group) + '</div>';
            let currentGroup = '';
            for (const b of bases) {
              if (group === 'Todos' && b.grupo !== currentGroup) {
                currentGroup = b.grupo;
                html += '<div class="lib-section-title">' + esc(currentGroup) + '</div>';
              }
              html += baseItemHTML(b);
            }
          }

          html += '<div class="mt-16"><button type="button" class="btn btn-ghost btn-block" data-view-create>＋ Crear ejercicio personalizado</button></div>';
          root.innerHTML = html;
        }

        function createFormHTML() {
          return '<div class="row mb-12"><button type="button" class="text-btn" data-view-list>‹ Biblioteca</button></div>' +
            '<form id="' + dom.form + '" data-create-form novalidate>' +
              '<div class="field"><label for="' + dom.name + '">Nombre</label>' +
                '<input class="input" id="' + dom.name + '" name="name" maxlength="60" placeholder="Ej. Press banca con banda" autocomplete="off"></div>' +
              '<div class="field"><div class="row-2">' +
                '<div><label for="' + dom.group + '">Grupo</label><select class="select" id="' + dom.group + '" name="group">' +
                  KP.catalogo.grupos.filter((g) => g !== 'Todos').map((g) => '<option value="' + esc(g) + '">' + esc(g) + '</option>').join('') +
                '</select></div>' +
                '<div><label for="' + dom.type + '">Registro</label><select class="select" id="' + dom.type + '" name="type">' +
                  '<option value="peso_reps">Peso × reps</option>' +
                  '<option value="reps">Solo reps (peso corporal)</option>' +
                  '<option value="tiempo">Tiempo</option>' +
                  '<option value="distancia_tiempo">Distancia + tiempo</option>' +
                '</select></div>' +
              '</div></div>' +
              '<div class="switch-row"><div class="switch-copy"><strong>Admite lastre</strong><span>Peso extra en ejercicios de peso corporal.</span></div>' +
                '<label class="switch"><input type="checkbox" id="' + dom.lastre + '" name="lastre" aria-label="Admite lastre"><span class="track"></span></label></div>' +
              '<p class="small mt-8">El ejercicio se guarda en tu biblioteca para siempre, sin límite de cantidad.</p>' +
              '<button type="submit" class="btn btn-primary btn-block btn-lg mt-16">Guardar y añadir</button>' +
            '</form>';
        }

        function onLibraryClick(ev) {
          // La miniatura del pictograma la gestiona la acción global: no
          // debe seleccionar el ejercicio ni abrir sus variantes.
          if (ev.target.closest('[data-action="pictogram"]')) return;
          const back = ev.target.closest('[data-view-list]');
          if (back) { setView('list'); return; }
          const create = ev.target.closest('[data-view-create]');
          if (create) { setView('create'); return; }
          const fav = ev.target.closest('[data-fav]');
          if (fav) {
            ev.preventDefault();
            toggleFavorite(fav.dataset.fav);
            renderResults();
            return;
          }
          const baseBtn = ev.target.closest('[data-base]');
          if (baseBtn) {
            const b = libraryBases().find((x) => x.id === baseBtn.dataset.base);
            if (!b) return;
            if (b.custom || !b.variantes || !b.variantes.length) {
              pick(entryForBase(b));
            } else if (b.variantes.length === 1) {
              pick(KP.catalogo.porId(b.variantes[0].id));
            } else {
              base = b;
              setView('variants');
            }
            return;
          }
          const variantBtn = ev.target.closest('[data-variant]');
          if (variantBtn) {
            pick(KP.catalogo.porId(variantBtn.dataset.variant));
            return;
          }
          const exBtn = ev.target.closest('[data-pick-ex]');
          if (exBtn) {
            pick(KP.byId(exBtn.dataset.pickEx));
            return;
          }
        }

        function onLibrarySubmit(ev) {
          if (!ev.target || !ev.target.hasAttribute('data-create-form')) return;
          ev.preventDefault();
          const form = ev.target;
          const name = form.querySelector('#' + dom.name).value.trim();
          if (!name) {
            KP.toast('Pon un nombre al ejercicio.');
            form.querySelector('#' + dom.name).focus();
            return;
          }
          const type = form.querySelector('#' + dom.type).value;
          const custom = {
            id: U.uid('c'),
            nombre: name,
            grupo: form.querySelector('#' + dom.group).value,
            tipo: type,
            lastre: !!form.querySelector('#' + dom.lastre).checked || type === 'reps',
            descanso: type === 'tiempo' || type === 'distancia_tiempo' ? 60 : 90,
            creadoEn: Date.now()
          };
          KP.state.customExercises.push(custom);
          KP.store.save();
          const ex = KP.byId(custom.id);
          KP.toast('Ejercicio «' + name + '» creado.');
          pick(ex);
        }

        renderResults();
      }
    }).then((ex) => {
      if (ex && typeof options.onPick === 'function') options.onPick(ex);
    }).finally(() => {
      activeLibrary = null;
    });
    return activeLibrary;
  }

  KP.openLibrary = openLibrary;

  /* ─────────────────────────────── Teclado numérico propio ─────────────────────────────── */

  function keypad(options) {
    const o = Object.assign({
      title: 'Valor', label: '', unit: '', value: 0,
      decimals: true, max: 100000, min: 0
    }, options || {});
    return new Promise((resolve) => {
      let raw = String(o.value == null ? 0 : o.value).replace('.', ',');
      if (!o.decimals) raw = raw.replace(/,.*$/, '');
      if (raw === '0') raw = '';
      let fresh = true;
      let closed = false;
      const overlay = document.createElement('div');
      overlay.className = 'keypad-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', o.title);
      overlay.innerHTML =
        '<div class="keypad">' +
          '<div class="keypad-top"><span class="kp-label">' + esc(o.title) + '</span>' +
            '<button type="button" class="icon-btn kp-close" data-kp="close" aria-label="Cerrar teclado">✕</button></div>' +
          '<div class="keypad-value"><strong id="kpDisplay">0</strong><span>' + esc(o.unit) + '</span></div>' +
          '<div class="keypad-grid">' +
            [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button type="button" class="key" data-kp="' + n + '">' + n + '</button>').join('') +
            (o.decimals ? '<button type="button" class="key fn" data-kp="," aria-label="Coma decimal">,</button>' : '<button type="button" class="key fn" disabled aria-hidden="true">·</button>') +
            '<button type="button" class="key" data-kp="0">0</button>' +
            '<button type="button" class="key fn" data-kp="back" aria-label="Borrar">⌫</button>' +
            '<button type="button" class="key key-confirm" data-kp="ok">Confirmar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      const display = overlay.querySelector('#kpDisplay');

      function paint() {
        display.textContent = raw === '' ? '0' : raw;
      }
      function press(key) {
        if (key === 'back') {
          raw = raw.slice(0, -1);
          fresh = false;
        } else if (key === ',') {
          if (!o.decimals || raw.indexOf(',') >= 0) return;
          if (fresh) { raw = '0,'; fresh = false; }
          else raw = raw === '' ? '0,' : raw + ',';
        } else if (/^\d$/.test(key)) {
          if (fresh) { raw = ''; fresh = false; }
          if (raw.length >= 9) return;
          if (raw === '0') raw = key;
          else raw += key;
        }
        paint();
        KP.audio.tick();
      }
      function close(value) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(value);
      }
      function confirm() {
        let value = U.parseNum(raw);
        if (!isFinite(value)) value = 0;
        value = U.clamp(value, o.min == null ? 0 : o.min, o.max == null ? 100000 : o.max);
        if (o.decimals) value = Math.round(value * 100) / 100;
        else value = Math.round(value);
        close(value);
      }
      function onKey(ev) {
        if (closed) return;
        if (/^\d$/.test(ev.key)) { ev.preventDefault(); press(ev.key); }
        else if (ev.key === ',' || ev.key === '.') { ev.preventDefault(); press(','); }
        else if (ev.key === 'Backspace') { ev.preventDefault(); press('back'); }
        else if (ev.key === 'Enter') { ev.preventDefault(); confirm(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); close(null); }
      }
      overlay.addEventListener('click', (ev) => {
        const key = ev.target.closest('[data-kp]');
        if (key) {
          const k = key.dataset.kp;
          if (k === 'close') close(null);
          else if (k === 'ok') confirm();
          else press(k);
          return;
        }
        if (ev.target === overlay) close(null);
      });
      document.addEventListener('keydown', onKey);
      paint();
      const confirmBtn = overlay.querySelector('[data-kp="ok"]');
      if (confirmBtn) setTimeout(() => { try { confirmBtn.focus(); } catch (err) { /* ignorar */ } }, 30);
    });
  }
  KP.keypad = keypad;

  /* ─────────────────────────────── Progreso ─────────────────────────────── */

  let progressRange = 7;
  let progressShowAll = false;

  function sparkline(timeline) {
    if (!timeline || !timeline.length) return '';
    const values = timeline.map((t) => t.value || 0);
    const max = Math.max.apply(null, values);
    const min = Math.min.apply(null, values);
    const span = max - min || 1;
    const pts = timeline.map((t, i) => {
      const x = timeline.length === 1 ? 50 : (i / (timeline.length - 1)) * 100;
      const y = 34 - (((t.value || 0) - min) / span) * 28;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    if (pts.length === 1) {
      return '<svg class="chart" style="height:34px" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">' +
        '<circle class="dot" cx="50" cy="' + pts[0][1] + '" r="2.4"></circle></svg>';
    }
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    return '<svg class="chart" style="height:40px" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="area" d="' + d + ' L100 38 L0 38 Z"></path>' +
      '<path class="line" d="' + d + '"></path>' +
      '</svg>';
  }

  function renderProgress() {
    const stats = KP.stats(progressRange);
    const week = KP.weekProgress();
    const streak = KP.streakWeeks();
    const groups = Object.keys(stats.byGroup).map((g) => [g, stats.byGroup[g]]).sort((a, b) => b[1] - a[1]);
    const maxGroup = groups.length ? groups[0][1] : 0;
    const exercises = KP.exerciseProgress();
    const visible = progressShowAll ? exercises : exercises.slice(0, 8);
    const records = KP.recentRecords(6);
    const intervals = KP.intervalStats(progressRange);

    const s7 = progressRange === 7 ? stats : KP.stats(7);
    const s30 = progressRange === 30 ? stats : KP.stats(30);

    app().innerHTML =
      '<section class="view" aria-labelledby="progressTitle">' +
        '<p class="eyebrow accent">Tu evolución</p>' +
        '<h1 class="h2" id="progressTitle" style="margin:6px 0 6px">Progreso</h1>' +
        '<p class="lede">Lo que haces, no lo que deberías hacer. Sin mensajes de culpa.</p>' +
        '<div class="section">' +
          '<div class="summary-2">' +
            '<div class="summary-block"><h2>Últimos 7 días</h2><div class="big">' + s7.sessions + '</div><div class="sub">sesiones · ' + U.fmtInt(s7.volume) + ' kg de volumen</div></div>' +
            '<div class="summary-block"><h2>Últimos 30 días</h2><div class="big">' + s30.sessions + '</div><div class="sub">sesiones · ' + U.fmtInt(s30.volume) + ' kg de volumen</div></div>' +
          '</div>' +
          '<div class="goal-card">' +
            '<div class="goal-top"><strong>' + week.count + ' de ' + week.goal + ' esta semana</strong><span>objetivo</span></div>' +
            '<div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + week.goal + '" aria-valuenow="' + week.count + '" aria-label="Progreso del objetivo semanal"><i class="' + (week.ratio >= 1 ? 'full' : '') + '" style="width:' + (week.ratio * 100) + '%"></i></div>' +
            '<p class="goal-note">Puedes cambiar el objetivo en Ajustes. La semana en curso sin sesión no rompe la racha.</p>' +
          '</div>' +
          '<div class="streak-card">' +
            '<div class="streak-flame" aria-hidden="true">▲</div>' +
            '<div><strong>Racha: ' + streak + ' ' + (streak === 1 ? 'semana' : 'semanas') + '</strong>' +
              '<span>Semanas consecutivas (lunes a domingo) con al menos una sesión.</span></div>' +
          '</div>' +
        '</div>' +
        '<section class="section">' +
          '<div class="section-head"><h2 class="h3">Volumen por grupo</h2>' +
            '<div class="row" role="group" aria-label="Periodo">' +
              '<button type="button" class="chip" data-action="progress-range" data-days="7" aria-pressed="' + (progressRange === 7) + '">7 días</button>' +
              '<button type="button" class="chip" data-action="progress-range" data-days="30" aria-pressed="' + (progressRange === 30) + '">30 días</button>' +
            '</div>' +
          '</div>' +
          (groups.length ? '<div class="group-bars">' + groups.map(([g, v]) =>
            '<div class="group-bar"><div class="gb-head"><span>' + esc(g) + '</span><b>' + U.fmtInt(v) + ' kg</b></div>' +
            '<div class="track"><i style="width:' + (maxGroup ? Math.max(4, (v / maxGroup) * 100) : 0) + '%"></i></div></div>').join('') + '</div>'
            : '<div class="empty"><strong>Sin volumen todavía</strong>Registra series con peso para ver el reparto por grupo.</div>') +
        '</section>' +
        '<section class="section">' +
          '<div class="section-head"><h2 class="h3">Récords recientes</h2><span class="small">mejor serie</span></div>' +
          (records.length ? '<div class="record-list">' + records.map((p) =>
            '<div class="record-row"><div class="rr-main"><div class="rr-name">' + esc(KP.baseName(p.ex)) + '</div>' +
              '<div class="rr-date">' + esc(U.fmtDate(p.best.fecha)) + ' · 1RM est. ' + U.fmtNum(p.e1rm) + ' kg</div></div>' +
              '<div class="rr-value">' + esc(KP.setLabel(p.ex, p.best)) + '</div></div>').join('') + '</div>'
            : '<div class="empty"><strong>Aún no hay récords</strong>Tu primera serie con peso ya será un punto de partida.</div>') +
        '</section>' +
        '<section class="section">' +
          '<div class="section-head"><h2 class="h3">Por ejercicio</h2><span class="small">' + exercises.length + ' con datos</span></div>' +
          (visible.length ? visible.map((p) =>
            '<div class="progress-ex">' +
              '<div class="pe-main"><div class="pe-name">' + esc(KP.baseName(p.ex)) + '</div>' +
                '<div class="pe-sub">' + p.sets + (p.sets === 1 ? ' serie · ' : ' series · ') + U.fmtInt(p.volume) + ' kg · 1RM ' + U.fmtNum(p.e1rm) + ' kg</div>' +
                sparkline(p.timeline) +
              '</div>' +
              '<div class="pe-right"><strong>' + esc(KP.setLabel(p.ex, p.best)) + '</strong><span>mejor</span></div>' +
            '</div>').join('')
            : '<div class="empty"><strong>Sin datos por ejercicio</strong>Cuando registres series aparecerán aquí con su evolución.</div>') +
          (exercises.length > 8 ? '<button type="button" class="btn btn-ghost btn-block mt-12" data-action="progress-toggle">' + (progressShowAll ? 'Ver menos' : 'Ver todos (' + exercises.length + ')') + '</button>' : '') +
        '</section>' +
        '<section class="section">' +
          '<div class="section-head"><h2 class="h3">Intervalos</h2><span class="small">últimos ' + progressRange + ' días</span></div>' +
          '<div class="stats-grid">' +
            statCard('Sesiones', String(intervals.sessions), 'de intervalos') +
            statCard('Rondas', String(intervals.rounds), 'completadas') +
            statCard('Trabajo', U.fmtClock(intervals.work), 'tiempo acumulado') +
          '</div>' +
        '</section>' +
      '</section>';
  }

  KP.actions['progress-range'] = (el) => {
    progressRange = Number(el.dataset.days) === 30 ? 30 : 7;
    render();
  };
  KP.actions['progress-toggle'] = () => {
    progressShowAll = !progressShowAll;
    render();
  };

  /* ─────────────────────────────── Historial ─────────────────────────────── */

  function sessionSummaryLine(s) {
    if (s.tipo === 'intervalos') {
      const rondas = (s.intervalo && s.intervalo.rondasCompletadas) || 0;
      const work = (s.intervalo && s.intervalo.trabajoTotalSeg) || 0;
      return rondas + (rondas === 1 ? ' ronda · ' : ' rondas · ') + U.fmtClock(work) + ' de trabajo';
    }
    const sets = KP.sessionSets(s);
    const exs = (s.ejercicios || []).length;
    return exs + (exs === 1 ? ' ejercicio' : ' ejercicios') + ' · ' + sets + (sets === 1 ? ' serie' : ' series');
  }

  function renderHistory() {
    const sessions = KP.finishedSessions().slice().sort((a, b) => (b.fin || b.inicio) - (a.fin || a.inicio));
    let html = '<section class="view" aria-labelledby="historyTitle">' +
      '<p class="eyebrow accent">Todo cuenta</p>' +
      '<h1 class="h2" id="historyTitle" style="margin:6px 0 6px">Historial</h1>' +
      '<p class="lede">Gimnasio e intervalos, en el mismo sitio y sin límite.</p>';

    if (!sessions.length) {
      html += '<div class="empty mt-24"><strong>Tu historial está vacío</strong>Empieza una sesión de gimnasio o de intervalos y aparecerá aquí.</div>' +
        '<div class="btn-row mt-16"><button type="button" class="btn btn-primary" data-action="session-start">Empezar sesión</button>' +
        '<button type="button" class="btn btn-ghost" data-route="intervalos">Intervalos</button></div>';
    } else {
      let currentDay = null;
      html += '<div class="section">';
      for (const s of sessions) {
        const day = U.startOfDay(s.fin || s.inicio);
        if (day !== currentDay) {
          if (currentDay !== null) html += '</div>';
          currentDay = day;
          const label = U.isSameDay(day, Date.now()) ? 'Hoy' :
            U.isSameDay(day, Date.now() - U.DAY) ? 'Ayer' : U.capitalize(U.fmtDateLong(day));
          html += '<div class="history-day"><h2>' + esc(label) + '</h2>';
        }
        const duration = U.fmtDuration((s.fin || Date.now()) - s.inicio);
        const isInterval = s.tipo === 'intervalos';
        html += '<button type="button" class="history-item" data-action="history-detail" data-id="' + s.id + '">' +
          '<span class="history-icon' + (isInterval ? ' interval' : '') + '" aria-hidden="true">' + (isInterval ? '⏱' : '▮') + '</span>' +
          '<span class="history-main">' +
            '<span class="hi-title">' + esc(s.nombre || (isInterval ? 'Intervalos' : 'Sesión de gimnasio')) + '</span>' +
            '<span class="hi-sub">' + esc(U.fmtTime(s.inicio)) + ' · ' + esc(sessionSummaryLine(s)) + '</span>' +
          '</span>' +
          '<span class="history-right"><strong>' + esc(duration) + '</strong><span>' + (isInterval ? 'intervalos' : U.fmtInt(KP.sessionVolume(s)) + ' kg') + '</span></span>' +
        '</button>';
      }
      html += '</div></div>';
    }
    html += '</section>';
    app().innerHTML = html;
  }

  function openHistoryDetail(id) {
    const s = KP.state.sessions.find((x) => x.id === id);
    if (!s) return;
    const isInterval = s.tipo === 'intervalos';
    const duration = U.fmtDuration((s.fin || Date.now()) - s.inicio);
    let body = '<div class="detail-meta">' +
      '<span><b>' + esc(U.capitalize(U.fmtDateLong(s.fin || s.inicio))) + '</b> · ' + esc(U.fmtTime(s.inicio)) + '</span>' +
      '<span>Duración: <b>' + esc(duration) + '</b></span>' +
      '<span>Tipo: <b>' + (isInterval ? 'Intervalos' : 'Gimnasio') + '</b></span>' +
      (isInterval ? '' : '<span>Volumen: <b>' + U.fmtInt(KP.sessionVolume(s)) + ' kg</b></span>') +
    '</div>';

    if (isInterval) {
      const cfg = (s.intervalo && s.intervalo.config) || {};
      body += '<div class="card" style="padding:14px">' +
        '<div class="detail-meta" style="margin-bottom:10px">' +
          '<span>Prep: <b>' + U.fmtClock(cfg.preparacionSeg || 0) + '</b></span>' +
          '<span>Trabajo: <b>' + U.fmtClock(cfg.trabajoSeg || 0) + '</b></span>' +
          '<span>Descanso: <b>' + U.fmtClock(cfg.descansoSeg || 0) + '</b></span>' +
          '<span>Rondas: <b>' + (cfg.rondas || 0) + '</b></span>' +
          (cfg.descansoLargoCada ? '<span>Largo: <b>' + U.fmtClock(cfg.descansoLargoSeg || 0) + ' cada ' + cfg.descansoLargoCada + '</b></span>' : '') +
        '</div>' +
        '<div class="stats-grid">' +
          statCard('Rondas', String((s.intervalo && s.intervalo.rondasCompletadas) || 0), 'completadas') +
          statCard('Trabajo', U.fmtClock((s.intervalo && s.intervalo.trabajoTotalSeg) || 0), 'acumulado') +
          statCard('Total', U.fmtClock(((s.fin || Date.now()) - s.inicio) / 1000), 'de sesión') +
        '</div>' +
      '</div>';
    } else {
      body += '<div class="detail-list">' +
        (s.ejercicios || []).map((se) => {
          const ex = KP.byId(se.exerciseId);
          if (!ex) return '';
          return '<div class="detail-ex"><h3>' + esc(KP.baseName(ex)) + '</h3>' +
            ((se.series || []).length ? '<div class="de-sets">' + se.series.map((set) =>
              '<span class="de-set">' + esc(KP.setLabel(ex, set)) + '</span>').join('') + '</div>' : '<p class="small">Sin series</p>') +
          '</div>';
        }).join('') + '</div>';
    }

    const actions = [{ label: 'Cerrar', value: null, kind: 'ghost' }];
    if (!isInterval) actions.push({ label: 'Repetir sesión', value: 'repeat', kind: 'primary' });
    actions.push({ label: 'Borrar', value: 'delete', kind: 'danger' });

    KP.modal({
      title: s.nombre || (isInterval ? 'Sesión de intervalos' : 'Sesión de gimnasio'),
      html: body,
      actions
    }).then((action) => {
      if (action === 'repeat') {
        KP.workout.repeatSession(s.id);
      } else if (action === 'delete') {
        KP.confirm({
          title: '¿Borrar la sesión?',
          message: 'Se borrará del historial y de los cálculos de progreso. No se puede deshacer.',
          confirmLabel: 'Borrar sesión',
          danger: true
        }).then((ok) => {
          if (!ok) return;
          KP.state.sessions = KP.state.sessions.filter((x) => x.id !== s.id);
          if (KP.state.activeSessionId === s.id) KP.state.activeSessionId = null;
          KP.store.save();
          render();
          KP.toast('Sesión borrada del historial.');
        });
      }
    });
  }

  KP.actions['history-detail'] = (el) => openHistoryDetail(el.dataset.id);

  /* ─────────────────────────────── Ajustes ─────────────────────────────── */

  let closeSettings = null;

  function settingsHTML() {
    const st = KP.state.settings;
    const modeLabel = KP.store.mode === 'idb' ? 'IndexedDB (recomendado)'
      : KP.store.mode === 'local' ? 'localStorage (respaldo)'
      : 'solo memoria (sin persistencia)';
    const rests = [30, 45, 60, 75, 90, 120, 150, 180, 240];
    if (rests.indexOf(st.descansoDefectoSeg) < 0) rests.push(st.descansoDefectoSeg);
    rests.sort((a, b) => a - b);
    const steps = [0.5, 1, 2.5, 5];

    return '<div class="settings-section">' +
      '<h3>Idioma</h3>' +
      '<div class="field"><label for="setLang">Idioma</label>' +
        '<select class="select" id="setLang" data-no-i18n>' +
          (window.KP_I18N ? window.KP_I18N.langs().map((l) =>
            '<option value="' + l.code + '"' + (l.code === window.KP_I18N.lang() ? ' selected' : '') + '>' + l.label + '</option>').join('') : '') +
        '</select></div>' +
      '<p class="small">La app se traduce al instante. Los nombres de tus ejercicios personalizados no se traducen.</p>' +
    '</div>' +
    '<div class="settings-section">' +
      '<h3>Sesión</h3>' +
      '<div class="field"><label for="setRest">Descanso por defecto</label>' +
        '<select class="select" id="setRest">' + rests.map((r) =>
          '<option value="' + r + '"' + (r === st.descansoDefectoSeg ? ' selected' : '') + '>' + U.fmtClock(r) + '</option>').join('') +
        '</select></div>' +
      '<div class="field"><label for="setStep">Paso de peso</label>' +
        '<select class="select" id="setStep">' + steps.map((s) =>
          '<option value="' + s + '"' + (s === st.pasoPesoKg ? ' selected' : '') + '>' + U.fmtNum(s) + ' kg</option>').join('') +
        '</select></div>' +
      '<div class="field"><label for="setGoal">Objetivo semanal (sesiones)</label>' +
        '<input class="input" id="setGoal" type="number" inputmode="numeric" min="1" max="14" step="1" value="' + st.objetivoSemanalSesiones + '"></div>' +
      '<p class="small">Unidades: kg. El descanso sugerido de cada ejercicio manda sobre este valor global.</p>' +
    '</div>' +
    '<div class="settings-section">' +
      '<h3>Sonido y avisos</h3>' +
      '<div class="switch-row"><div class="switch-copy"><strong>Sonido</strong><span>Pitidos de descanso y cambios de fase.</span></div>' +
        '<label class="switch"><input type="checkbox" id="setSound" aria-label="Sonido"' + (st.sonido ? ' checked' : '') + '><span class="track"></span></label></div>' +
      '<div class="field mt-12"><label for="setVolume">Volumen</label>' +
        '<div class="range-row"><input type="range" id="setVolume" min="0" max="100" step="5" value="' + Math.round(st.volumen * 100) + '">' +
          '<output id="setVolumeOut">' + Math.round(st.volumen * 100) + '%</output></div></div>' +
      '<div class="switch-row"><div class="switch-copy"><strong>Vibración</strong><span>Si el dispositivo lo permite.</span></div>' +
        '<label class="switch"><input type="checkbox" id="setVibe" aria-label="Vibración"' + (st.vibracion ? ' checked' : '') + '><span class="track"></span></label></div>' +
    '</div>' +
    '<div class="settings-section">' +
      '<h3>Datos</h3>' +
      '<div class="data-row">' +
        '<button type="button" class="btn btn-ghost" data-action="settings-export-json">' + icon('download') + ' Exportar JSON completo</button>' +
        '<button type="button" class="btn btn-ghost" data-action="settings-export-csv">' + icon('download') + ' Exportar CSV de series</button>' +
        '<button type="button" class="btn btn-ghost" data-action="settings-import">' + icon('upload') + ' Importar JSON</button>' +
        '<input type="file" id="importFile" accept="application/json,.json" hidden>' +
      '</div>' +
      '<p class="storage-info">Almacenamiento: ' + esc(modeLabel) + '. Exportar nunca es una función de pago. La importación pide confirmación y no borra nada sin tu permiso.</p>' +
      '<button type="button" class="btn btn-danger btn-block mt-8" data-action="settings-delete-all">' + icon('trash') + ' Borrar todos los datos</button>' +
    '</div>' +
    '<div class="settings-section">' +
      '<h3>Aplicación</h3>' +
      '<button type="button" class="btn btn-ghost btn-block" data-action="settings-install">' + icon('phone') + ' Instalar como aplicación</button>' +
      '<p class="storage-info">KinetikPulse v1 · funcionamiento sin conexión tras la primera carga. En iPhone/iPad: Compartir → Añadir a pantalla de inicio.</p>' +
    '</div>';
  }

  function openSettings() {
    KP.modal({
      title: 'Ajustes',
      html: settingsHTML(),
      actions: [{ label: 'Cerrar', value: null, kind: 'ghost' }],
      onMount: (dlg, finish) => {
        closeSettings = finish;
        const setRest = dlg.querySelector('#setRest');
        const setStep = dlg.querySelector('#setStep');
        const setGoal = dlg.querySelector('#setGoal');
        const setSound = dlg.querySelector('#setSound');
        const setVolume = dlg.querySelector('#setVolume');
        const volumeOut = dlg.querySelector('#setVolumeOut');
        const setVibe = dlg.querySelector('#setVibe');
        const importFile = dlg.querySelector('#importFile');

        const setLang = dlg.querySelector('#setLang');
        if (setLang) setLang.addEventListener('change', () => {
          if (window.KP_I18N) window.KP_I18N.setLang(setLang.value);
          KP.updateSettings({ idioma: setLang.value });
          render();
          // Reabrir Ajustes para que el propio panel aparezca ya en el nuevo idioma.
          if (closeSettings) closeSettings(null);
          openSettings();
        });
        setRest.addEventListener('change', () => KP.updateSettings({ descansoDefectoSeg: Number(setRest.value) }));
        setStep.addEventListener('change', () => KP.updateSettings({ pasoPesoKg: Number(setStep.value) }));
        setGoal.addEventListener('change', () => {
          const v = U.clamp(Math.round(U.parseNum(setGoal.value)) || 3, 1, 14);
          setGoal.value = String(v);
          KP.updateSettings({ objetivoSemanalSesiones: v });
        });
        setSound.addEventListener('change', () => {
          KP.updateSettings({ sonido: setSound.checked });
          if (setSound.checked) { KP.audio.unlock(); KP.audio.tick(); }
        });
        setVolume.addEventListener('input', () => {
          const v = U.clamp(Number(setVolume.value) || 0, 0, 100);
          volumeOut.textContent = v + '%';
          KP.updateSettings({ volumen: v / 100 });
          if (v > 0 && KP.state.settings.sonido) KP.audio.tick();
        });
        setVibe.addEventListener('change', () => KP.updateSettings({ vibracion: setVibe.checked }));
        importFile.addEventListener('change', () => {
          const file = importFile.files && importFile.files[0];
          if (file) importJSONFile(file);
          importFile.value = '';
        });
      }
    }).then(() => { closeSettings = null; });
  }

  KP.openSettings = openSettings;
  KP.actions['open-settings'] = () => openSettings();
  KP.actions['skip'] = () => {
    const main = document.getElementById('app');
    if (main) main.focus();
  };

  /* ─────────────────────────────── Exportar / importar ─────────────────────────────── */

  function downloadFile(filename, content, type) {
    try {
      const blob = new Blob([content], { type: type || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (err) {
      KP.toast('No se pudo generar el archivo en este navegador.');
      return false;
    }
  }

  function exportJSON() {
    const payload = {
      schema: 'kinetikpulse',
      schemaVersion: 1,
      app: 'KinetikPulse',
      exportadoEn: new Date().toISOString(),
      data: KP.store.snapshot()
    };
    const name = 'kinetikpulse-' + new Date().toISOString().slice(0, 10) + '.json';
    if (downloadFile(name, JSON.stringify(payload, null, 2), 'application/json')) {
      KP.toast('Copia completa exportada en JSON.');
    }
  }

  function csvCell(value) {
    const s = String(value == null ? '' : value);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCSV() {
    const rows = [['fecha', 'ejercicio', 'variante', 'peso_kg', 'reps', 'volumen_kg']];
    const sessions = KP.finishedSessions().filter((s) => s.tipo === 'gimnasio')
      .sort((a, b) => a.inicio - b.inicio);
    for (const s of sessions) {
      for (const se of s.ejercicios || []) {
        const ex = KP.byId(se.exerciseId);
        if (!ex) continue;
        for (const set of se.series || []) {
          rows.push([
            new Date(set.completadaEn || s.fin || s.inicio).toISOString(),
            ex.nombre,
            ex.variante || '',
            set.pesoKg == null ? 0 : set.pesoKg,
            set.reps == null ? 0 : set.reps,
            KP.setVolume(ex, set)
          ]);
        }
      }
    }
    if (rows.length === 1) { KP.toast('Todavía no hay series que exportar.'); return; }
    const csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
    const name = 'kinetikpulse-series-' + new Date().toISOString().slice(0, 10) + '.csv';
    if (downloadFile(name, csv, 'text/csv;charset=utf-8')) {
      KP.toast('CSV de series exportado (' + (rows.length - 1) + ' filas).');
    }
  }

  function validateImport(raw) {
    const data = raw && raw.data ? raw.data : raw;
    if (!data || typeof data !== 'object') throw new Error('El archivo no contiene datos válidos.');
    if (!Array.isArray(data.sessions)) throw new Error('Falta la lista de sesiones. ¿Seguro que es una copia de KinetikPulse?');
    if (data.settings && typeof data.settings !== 'object') throw new Error('Los ajustes del archivo no son válidos.');
    if (data.customExercises && !Array.isArray(data.customExercises)) throw new Error('La lista de ejercicios personalizados no es válida.');
    return data;
  }

  function importJSONFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try {
        data = validateImport(JSON.parse(String(reader.result)));
      } catch (err) {
        KP.modal({
          title: 'No se pudo importar',
          html: '<p class="modal-text">' + esc(err.message || 'El archivo no es válido.') + '</p><p class="small">No se ha cambiado nada de tus datos.</p>',
          actions: [{ label: 'Entendido', value: true, kind: 'primary' }]
        });
        return;
      }
      const sessions = data.sessions.length;
      const custom = (data.customExercises || []).length;
      KP.confirm({
        title: '¿Sustituir tus datos?',
        message: 'La copia contiene ' + sessions + (sessions === 1 ? ' sesión' : ' sesiones') + ' y ' + custom + (custom === 1 ? ' ejercicio personalizado' : ' ejercicios personalizados') + '. Se sustituirán TODOS los datos actuales de este dispositivo. Esta acción pide tu confirmación y no se puede deshacer.',
        confirmLabel: 'Importar y sustituir',
        danger: true
      }).then((ok) => {
        if (!ok) return;
        try {
          KP.intervals.stopAll();
          KP.workout.cancelRest();
          KP.store.replace(data);
          if (closeSettings) closeSettings(null);
          lastRoute = null;
          location.hash = '#/entrenar';
          render();
          KP.toast('Datos importados correctamente.');
        } catch (err) {
          KP.toast('No se pudo importar: ' + (err.message || 'archivo no válido'));
        }
      });
    };
    reader.onerror = () => KP.toast('No se pudo leer el archivo.');
    reader.readAsText(file);
  }

  function deleteAllData() {
    KP.confirm({
      title: '¿Borrar todos los datos?',
      message: 'Se borrarán todas las sesiones, ejercicios personalizados, presets y ajustes de este dispositivo. Exporta antes una copia si quieres conservarlos.',
      confirmLabel: 'Continuar',
      danger: true
    }).then((ok1) => {
      if (!ok1) return;
      KP.confirm({
        title: 'Confirmación final',
        message: 'Esta acción es irreversible. ¿Borrar definitivamente todos los datos de KinetikPulse?',
        confirmLabel: 'Borrar todo definitivamente',
        danger: true
      }).then((ok2) => {
        if (!ok2) return;
        KP.intervals.stopAll();
        KP.workout.cancelRest();
        KP.store.reset();
        if (closeSettings) closeSettings(null);
        lastRoute = null;
        location.hash = '#/entrenar';
        render();
        KP.toast('Todos los datos se han borrado.');
      });
    });
  }

  KP.actions['settings-export-json'] = () => exportJSON();
  KP.actions['settings-export-csv'] = () => exportCSV();
  KP.actions['settings-import'] = () => {
    const input = document.getElementById('importFile');
    if (input) input.click();
  };
  KP.actions['settings-delete-all'] = () => deleteAllData();

  /* ─────────────────────────────── PWA / instalación ─────────────────────────────── */

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
  });

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  }

  function installApp() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(() => { deferredPrompt = null; }).catch(() => {});
      return;
    }
    if (isStandalone()) {
      KP.toast('Ya estás usando KinetikPulse como aplicación instalada.');
      return;
    }
    KP.modal({
      title: 'Instalar KinetikPulse',
      html: '<p class="modal-text">' +
        (isIOS()
          ? 'En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio».'
          : 'En Chrome o Edge: abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».') +
        '</p><p class="small">La app funciona sin conexión tras la primera carga cuando se sirve por http(s) o localhost.</p>',
      actions: [{ label: 'Entendido', value: true, kind: 'primary' }]
    });
  }
  KP.installApp = installApp;
  KP.actions['settings-install'] = () => installApp();

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return; // file:// no admite service worker
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('KinetikPulse: service worker no disponible.', err && err.message);
    });
  }

  /* ─────────────────────────────── Acciones globales / arranque ─────────────────────────────── */

  document.addEventListener('click', (ev) => {
    const routeBtn = ev.target.closest('[data-route]');
    if (routeBtn) {
      ev.preventDefault();
      navigate(routeBtn.dataset.route);
      return;
    }
    const actionBtn = ev.target.closest('[data-action]');
    if (!actionBtn || actionBtn.disabled) return;
    const fn = KP.actions[actionBtn.dataset.action];
    if (!fn) return;
    ev.preventDefault();
    try {
      fn(actionBtn, ev);
    } catch (err) {
      console.error(err);
      KP.toast('No se pudo completar la acción.');
    }
  });

  window.addEventListener('hashchange', () => render());

  /* ─────────── Cierre por inactividad: aviso único y vigilancia ─────────── */

  // Muestra el aviso del cierre automático una sola vez y lo da por visto.
  function showAutoCloseNotice() {
    if (!KP.state.autoCloseNotice) return;
    KP.state.autoCloseNotice = null;
    KP.store.save();
    KP.toast('Tu sesión se cerró sola por inactividad. Duración registrada: hasta tu última serie.', { duration: 10000 });
  }

  // Si la sesión en curso superó el umbral de inactividad, la cierra
  // (la lógica vive en KP.checkInactivity) y refresca la pantalla.
  function inactivityCheck() {
    if (!KP.checkInactivity || !KP.checkInactivity()) return;
    if (KP.workout && KP.workout.hasRest && KP.workout.hasRest()) KP.workout.closeRest();
    KP.wake.release();
    render();
    showAutoCloseNotice();
  }

  async function boot() {
    try {
      await KP.store.init();
    } catch (err) {
      console.error(err);
    }
    if (window.KP_I18N && KP.state.settings.idioma !== window.KP_I18N.lang()) {
      KP.updateSettings({ idioma: window.KP_I18N.lang() });
    }
    // Sesión olvidada abierta durante horas con la app cerrada: se cierra
    // aquí, antes del primer render, con la duración recortada.
    if (KP.checkInactivity) KP.checkInactivity();
    render();
    showAutoCloseNotice();
    setInterval(clockTick, 1000);
    clockTick();
    // Vigilancia periódica con la app abierta y al volver a primer plano.
    setInterval(inactivityCheck, 30000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') inactivityCheck();
    });
    registerSW();

    if (isIOS() && !isStandalone() && !KP.state.iosHintShown) {
      setTimeout(() => {
        KP.toast('En iPhone/iPad: Compartir → Añadir a pantalla de inicio para instalar la app.', { duration: 9000 });
        KP.state.iosHintShown = true;
        KP.store.save();
      }, 2600);
    }

    // La primera interacción desbloquea el audio del navegador.
    const unlock = () => KP.audio.unlock();
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
