// Service worker: permite abrir la app sin internet después de la primera carga.
// Estrategia "red primero": si hay internet usa la versión nueva; si no, la guardada.
// Al publicar una versión nueva, cambia CACHE para que se borre la anterior.
const CACHE = 'evaluador-pipc-v0.12.0';
const ARCHIVOS = ['./', 'index.html', 'manifest.json', 'data/catalogo-2027.json', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/favicon.ico', 'icons/favicon-32.png', 'icons/emblema-96.png', 'icons/emblema-300.png', 'formato.js', 'data/formato-evaluacion-2027.xlsx',
  'lector.js', 'guia.js', 'autocalificacion.js', 'data/reglas-auto-2027.json', 'calificacion.js', 'data/cedula-2027.json', 'data/anexos-2027.json', 'vendor/jszip-3.10.2.min.js',
  'vendor/pdfjs-6.5.438/pdf.min.mjs', 'vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
  'vendor/firebase-13.5.0/firebase-app.js', 'vendor/firebase-13.5.0/firebase-auth.js', 'vendor/firebase-13.5.0/firebase-firestore.js'];
// El OCR (vendor/tesseract-7.0.0, ~10 MB) y los wasm/fuentes de pdf.js no se precargan:
// se guardan en caché la primera vez que se usan.

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Solo archivos de la propia app. Firebase (login y base de datos) siempre va directo a la red.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        // Solo respuestas completas y correctas: un 404/500 durante una publicación no reemplaza la copia buena
        if (r.ok && r.status === 200) {
          const copia = r.clone();
          caches.open(CACHE).then(c => c.put(e.request, copia)).catch(err => console.warn('SW caché', err));
        }
        return r;
      })
      .catch(async () => (await caches.match(e.request))
        || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))
  );
});
