# KinetikPulse

Aplicación web **local-first** para combinar entrenamiento de gimnasio e intervalos de combate (HIIT, Tabata, presets propios) en una sola interfaz oscura con acento lima.

Sin cuentas, sin servidor, sin anuncios y sin dependencias externas: HTML, CSS y JavaScript Vanilla que funcionan directamente desde el disco o desde cualquier servidor estático.

---

## Cómo abrirla

### Opción rápida: doble clic

Abre `index.html` en el navegador. La app funciona con `file://`, guarda los datos en el propio navegador y no necesita conexión.

> En modo `file://` no se registra el service worker, así que no hay instalación como PWA ni caché offline. El resto de funciones está disponible.

### Opción recomendada: servidor local

Desde esta carpeta:

```powershell
python -m http.server 8000
```

Abre <http://localhost:8000/>. Así se activan el manifest, la instalación como PWA y el funcionamiento offline tras la primera visita.

También sirve cualquier servidor estático (no hay build ni instalación de paquetes).

---

## Qué incluye

### Gimnasio

- Catálogo de ejercicios base con variantes; cada variante tiene su propio historial y sus récords.
- Creación de ejercicios personalizados (grupo, tipo de medida, lastre, descanso), sin límite.
- Registro de series en dos toques, con teclado numérico propio para peso, reps, tiempo o distancia.
- Deshacer la última serie.
- Descanso por ejercicio con presets, ajuste de ±15 s, pausa, saltar, sonido, vibración y Wake Lock.
- El descanso se calcula por marcas de tiempo: si cambias de pestaña o el móvil se bloquea, el tiempo sigue siendo correcto al volver.
- Nombre de sesión editable y guardado en el historial.

### Intervalos

- Presets incluidos: **Combate**, **HIIT** y **Tabata**.
- Presets personalizados ilimitados, con preparación, trabajo, descanso, rondas y descanso largo opcional.
- Cuenta atrás grande por fase, avisos en los últimos 3 segundos, pausa, saltar fase y bloqueo anti-toques con desbloqueo por pulsación mantenida.
- Guardado automático al terminar; si se detiene antes, se guarda el trabajo completado (si hay al menos 1 segundo de trabajo).
- Las sesiones de intervalos comparten historial, progreso y racha con las de gimnasio.

### Progreso e historial

- Resumen de 7 y 30 días: sesiones, volumen y trabajo.
- Objetivo semanal configurable (por defecto 3 sesiones); la racha no castiga los días de descanso.
- Récords personales, 1RM estimado con fórmula de Epley, gráficas de evolución y volumen por grupo muscular.
- Historial detallado con repetición de sesión y borrado confirmado.

### Datos y ajustes

- Descanso predeterminado, paso de peso, objetivo semanal, sonido, volumen y vibración.
- Exportación completa en **JSON** y exportación de series en **CSV** (separador `;`, BOM UTF-8, compatible con Excel en español).
- Importación JSON validada: sustituye todos los datos actuales y pide confirmación.
- Borrado total con doble confirmación.
- Almacenamiento principal en **IndexedDB**, con respaldo en `localStorage` y migración automática.

---

## Diseño y accesibilidad

- Interfaz en español, mobile-first.
- Objetivos táctiles de **48 px** como mínimo y **56 px** en controles de sesión.
- Contraste AA, foco visible y navegación por teclado.
- La información no depende solo del color: las fases usan además texto, iconos y patrones de borde; el progreso usa etiquetas y cifras.
- Compatible con movimiento reducido mediante `prefers-reduced-motion`.

---

## Estructura

```
kinetikpulse/
├─ index.html            Estructura y carga de scripts clásicos (sin módulos)
├─ css/app.css           Sistema visual completo
├─ js/catalogo.js        Catálogo de ejercicios y variantes
├─ js/core.js            Estado, IndexedDB/localStorage, estadísticas, audio, Wake Lock
├─ js/workout.js         Sesión de gimnasio, series, descanso y repetición
├─ js/intervals.js       Presets, temporizador de intervalos, bloqueo y resumen
├─ js/app.js             Router, inicio, biblioteca, teclado, progreso, historial, ajustes, PWA
├─ manifest.webmanifest  Manifest de instalación
├─ sw.js                 Service worker (solo http/https)
└─ icons/                Iconos SVG y PNG
```

No hay paso de compilación ni paquetes npm. Los scripts son clásicos y comparten el espacio de nombres `window.KP` para que la app funcione también con `file://`.

---

## Privacidad

Todos los datos se quedan en el navegador del dispositivo. No hay peticiones a servidores externos, analítica ni cuentas. Las copias de seguridad se generan y descargan localmente.

---

## Estado de pruebas

Verificado en Chromium/Edge:

- Flujo completo de gimnasio: inicio, biblioteca, variantes, teclado, series, deshacer, descanso, pausa, saltos, finalización, historial, repetición y borrado.
- Flujo completo de intervalos: presets incluidos y propios, prep/trabajo/descanso, avisos de 3-2-1, pausa, salto, bloqueo, final natural, parada parcial con guardado y resumen.
- Ajustes, exportación JSON/CSV, importación válida e inválida, borrado con doble confirmación y restauración.
- Progreso 7/30 días, objetivo semanal, récords, 1RM, gráficas, racha y volumen por grupo.
- Carga con `file://` y por HTTP; service worker y caché offline por HTTP.
- Diseño a 360, 390 y 430 px sin desbordamiento horizontal.
- Auditoría Lighthouse: accesibilidad 100 en inicio, intervalos, progreso, historial, ajustes, biblioteca, teclado, descanso, bloqueo y diálogos principales.

**No verificable en un entorno sin hardware real:**

- La vibración depende de que el dispositivo y el navegador expongan `navigator.vibrate`; la app la usa si está disponible y avisa en los ajustes.
- El Wake Lock depende del soporte del navegador y de las políticas del sistema; la app lo solicita y lo libera correctamente, pero no se puede confirmar que la pantalla permanezca encendida en un móvil físico desde este entorno.
- La instalación como PWA y el comportamiento exacto de la pantalla bloqueada varían según el navegador y el sistema operativo.
