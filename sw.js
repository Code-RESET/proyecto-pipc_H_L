// Service worker: permite abrir la app sin internet después de la primera carga.
// Estrategia "red primero": si hay internet usa la versión nueva; si no, la guardada.
// Al publicar una versión nueva, cambia CACHE para que se borre la anterior.
const CACHE = 'evaluador-pipc-v0.13.0';
// Librerías (vendor/): llevan su versión en la ruta y nunca cambian. Van en una caché aparte que NO se borra
// al publicar, para que el OCR (~10 MB) siga funcionando sin internet después de actualizar la app.
const CACHE_LIBS = 'evaluador-pipc-librerias';
const esLibreria = (url) => url.pathname.includes('/vendor/');
const ARCHIVOS = ['./', 'index.html', 'manifest.json', 'data/catalogo-2027.json', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/favicon.ico', 'icons/favicon-32.png', 'icons/emblema-96.png', 'icons/emblema-300.png', 'formato.js', 'data/formato-evaluacion-2027.xlsx',
  'lector.js', 'guardado.js', 'guia.js', 'autocalificacion.js', 'data/reglas-auto-2027.json', 'calificacion.js', 'data/cedula-2027.json', 'data/anexos-2027.json', 'vendor/jszip-3.10.2.min.js',
  'vendor/pdfjs-6.5.438/pdf.min.mjs', 'vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
  'vendor/firebase-13.5.0/firebase-app.js', 'vendor/firebase-13.5.0/firebase-auth.js', 'vendor/firebase-13.5.0/firebase-firestore.js'];
// El OCR (vendor/tesseract-7.0.0, ~10 MB) y los wasm/fuentes de pdf.js no se precargan:
// se guardan en caché la primera vez que se usan.

const deLaCache = async (peticion) => (await caches.match(peticion));

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const libs = await caches.open(CACHE_LIBS), app = await caches.open(CACHE);
    // Rescata las librerías que guardó una versión anterior (p. ej. el OCR) en vez de volver a bajarlas
    for (const nombre of await caches.keys()) {
      if (nombre === CACHE_LIBS || nombre === CACHE) continue;
      const vieja = await caches.open(nombre);
      for (const p of await vieja.keys())
        if (esLibreria(new URL(p.url)) && !(await libs.match(p))) await libs.put(p, await vieja.match(p));
    }
    const rutas = ARCHIVOS.map(a => new URL(a, self.registration.scope));
    for (const u of rutas.filter(esLibreria)) if (!(await libs.match(u.href))) await libs.add(u.href);
    // «reload»: se salta la caché del navegador, para no guardar un archivo viejo junto con los nuevos
    await app.addAll(rutas.filter(u => !esLibreria(u)).map(u => new Request(u.href, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== CACHE_LIBS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function deLaRed(peticion, cache, opciones) {
  const r = await fetch(peticion, opciones);
  // Solo respuestas completas y correctas: un 404/500 durante una publicación no reemplaza la copia buena
  if (r.ok && r.status === 200) {
    const copia = r.clone();
    caches.open(cache).then(c => c.put(peticion, copia)).catch(err => console.warn('SW caché', err));
  }
  return r;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Solo archivos de la propia app. Firebase (login y base de datos) siempre va directo a la red.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    if (esLibreria(url)) return (await deLaCache(e.request)) || deLaRed(e.request, CACHE_LIBS); // caché primero
    // «no-cache»: pregunta al servidor si el archivo cambió; así no se mezcla index.html nuevo con un .js viejo
    try { return await deLaRed(e.request, CACHE, { cache: 'no-cache' }); }
    catch {
      return (await deLaCache(e.request))
        || (e.request.mode === 'navigate' ? deLaCache(new URL('index.html', self.registration.scope).href) : Response.error());
    }
  })());
});
