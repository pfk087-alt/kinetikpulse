/*
 * KinetikPulse · Service worker
 * App shell cache-first para funcionar sin conexión tras la primera carga.
 * Solo se registra cuando la app se sirve por http(s) o localhost.
 */
'use strict';

const CACHE = 'kinetikpulse-v21';
const ASSETS = [
  './',
  './index.html',
  './css/app.css?v=16',
  './js/catalogo.js?v=16',
  './js/pictogramas.js?v=16',
  './js/pictogramas-2.js?v=16',
  './js/pictogramas-3.js?v=16',
  './js/pictogramas-4.js?v=16',
  './js/pictogramas-5.js?v=16',
  './js/pictogramas-6.js?v=16',
  './js/pictogramas-7.js?v=16',
  './js/pictogramas-8.js?v=16',
  './js/pictogramas-9.js?v=16',
  './js/pictogramas-10.js?v=16',
  './js/pictogramas-11.js?v=16',
  './js/pictogramas-12.js?v=16',
  './js/pictogramas-13.js?v=16',
  './js/pictogramas-14.js?v=16',
  './js/pictogramas-15.js?v=16',
  './js/pictogramas-16.js?v=16',
  './js/pictogramas-17.js?v=16',
  './js/pictogramas-18.js?v=16',
  './js/pictogramas-19.js?v=16',
  './js/pictogramas-20.js?v=16',
  './js/pictogramas-21.js?v=16',
  './js/pictogramas-22.js?v=16',
  './js/pictogramas-23.js?v=16',
  './js/pictogramas-24.js?v=16',
  './js/pictogramas-25.js?v=16',
  './js/pictogramas-26.js?v=16',
  './js/pictogramas-27.js?v=16',
  './js/pictogramas-28.js?v=16',
  './js/pictogramas-29.js?v=16',
  './js/pictogramas-30.js?v=16',
  './js/pictogramas-31.js?v=16',
  './js/pictogramas-32.js?v=16',
  './js/pictogramas-33.js?v=16',
  './js/pictogramas-34.js?v=16',
  './js/pictogramas-35.js?v=16',
  './js/pictogramas-36.js?v=16',
  './js/pictogramas-37.js?v=16',
  './js/pictogramas-38.js?v=16',
  './js/pictogramas-39.js?v=16',
  './js/pictogramas-40.js?v=16',
  './js/pictogramas-41.js?v=16',
  './js/pictogramas-42.js?v=16',
  './js/pictogramas-43.js?v=16',
  './js/pictogramas-44.js?v=16',
  './js/pictogramas-45.js?v=16',
  './js/pictogramas-46.js?v=16',
  './js/pictogramas-47.js?v=16',
  './js/pictogramas-48.js?v=16',
  './js/pictogramas-49.js?v=16',
  './js/pictogramas-50.js?v=16',
  './js/pictogramas-51.js?v=16',
  './js/pictogramas-52.js?v=16',
  './js/pictogramas-53.js?v=16',
  './js/pictogramas-54.js?v=16',
  './js/pictogramas-55.js?v=16',
  './js/pictogramas-56.js?v=16',
  './js/pictogramas-57.js?v=16',
  './js/pictogramas-58.js?v=16',
  './js/pictogramas-59.js?v=16',
  './js/pictogramas-60.js?v=16',
  './js/pictogramas-61.js?v=16',
  './js/pictogramas-62.js?v=16',
  './js/i18n.js?v=16',
  './js/core.js?v=16',
  './js/workout.js?v=16',
  './js/intervals.js?v=16',
  './js/app.js?v=16',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      });
    })
  );
});
