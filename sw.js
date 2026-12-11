// Service worker: permite abrir la app sin internet después de la primera carga.
// Estrategia "red primero": si hay internet usa la versión nueva; si no, la guardada.
// Al publicar una versión nueva, cambia CACHE para que se borre la anterior.
const CACHE = 'evaluador-pipc-v0.7.0';
const ARCHIVOS = ['./', 'index.html', 'manifest.json', 'data/catalogo-2027.json', 'icons/icon-192.png', 'icons/icon-512.png',
  'lector.js', 'calificacion.js', 'data/cedula-2027.json', 'data/anexos-2027.json', 'vendor/jszip-3.10.2.min.js',
  'vendor/pdfjs-6.5.438/pdf.min.mjs', 'vendor/pdfjs-6.5.438/pdf.worker.min.mjs'];
// El OCR (vendor/tesseract-7.0.0, ~10 MB) no se precarga: se guarda en caché la primera vez que se usa.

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
      .then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request))
  );
});
