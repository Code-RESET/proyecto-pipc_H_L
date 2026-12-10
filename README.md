# Evaluador PIPC 2027 · OOAD Coahuila

PWA de un solo `index.html` (HTML/JS sin build) para evaluar Programas Internos de Protección Civil contra la lista de cotejo del OOAD Coahuila (462 puntos, 41 secciones).

**Versión:** 0.2.0 · Fase A (lista de cotejo digital) + Fase 2 (lectura local de archivos). Sin inteligencia artificial: ningún documento del PIPC sale de la computadora del evaluador.

> Herramienta de apoyo. El dictamen lo emite y firma el Jefe de Oficina de Protección Civil.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Toda la app: pantallas, cálculo de avance, guardado y aviso de errores |
| `data/catalogo-2027.json` | La lista de cotejo. Si el OOAD la cambia, solo se cambia este archivo |
| `tools/build_catalog.py` | Genera el catálogo a partir del Apéndice A de la especificación |
| `firestore.rules` | Reglas de seguridad de Firestore |
| `tests/reglas.test.mjs` | 24 pruebas de las reglas en el emulador |
| `lector.js` | Lee .docx, .xlsx y .pdf en el navegador y reconoce el anexo |
| `data/anexos-2027.json` | Cómo reconocer cada anexo (por nombre de archivo y por título). Ajustable sin tocar código |
| `vendor/` | JSZip 3.10.2, pdf.js 6.5.438 (legacy) y Tesseract.js 7.0.0 con modelo de español, con sus licencias. Se incluyen para no depender de un CDN |
| `tests/lector.test.mjs` | 12 pruebas del lector con archivos ficticios de `tests/archivos-prueba/` |
| `sw.js`, `manifest.json`, `icons/` | Lo que la hace PWA (instalable y abre sin internet) |

## Probar sin Firebase (modo demo)

Mientras `apiKey` diga `PEGAR_AQUI`, la app corre en **modo demo local** (franja amarilla arriba): no pide contraseña y guarda en `localStorage`. Solo para probar o mostrar. **No usar con PIPC reales.**

```bash
python3 -m http.server 8000   # o Live Server de VS Code
# abrir http://localhost:8000
```

## Conectar Firebase (primero en un proyecto de PRUEBA)

1. Crea un proyecto **de prueba** en la consola de Firebase.
2. Authentication → habilita **Correo/contraseña**. Crea los usuarios a mano (no hay registro abierto).
3. Firestore Database → crea la base.
4. Publica las reglas: pega `firestore.rules` en Firestore → Reglas, o usa `firebase deploy --only firestore:rules`.
5. Por cada evaluador crea el documento `usuarios/{UID}` con el campo `rol` = `evaluador` o `admin`. El UID está en Authentication.
6. Configuración del proyecto → tu app web → copia `apiKey`, `authDomain`, `projectId` y `appId` en `firebaseConfig` dentro de `index.html`.
7. Authentication → Configuración → Dominios autorizados: agrega tu dominio de GitHub Pages.

## Probar las reglas de seguridad

Requiere Node y Java.

```bash
cd tests
npm install
npm run test:reglas   # debe decir: 24 pasaron, 0 fallaron
npm run test:lector   # debe decir: pass 12, fail 0
```

## Privacidad de los archivos

La pantalla «Cargar archivos» lee los documentos **dentro del navegador**. No se suben a Firebase ni a ningún servidor, y el texto se borra al cerrar la pestaña. La app no hace peticiones a internet para leerlos (las librerías están en `vendor/`). Los PDF escaneados se pueden leer con **OCR local** (Tesseract.js, modelo de español incluido): tarda ~4 s por página y marca las páginas de baja confianza para revisarlas a mano.

## Modelo de datos

```
usuarios/{uid}                 rol: "evaluador" | "admin"   (solo desde consola)
evaluaciones/{id}                unidad{nombreCompleto, clavePresupuestal, municipio, estado, turnos[]},
                               catalogoVersion, evaluadorUid, evaluadorCorreo, fecha, actualizado,
                               estado: "borrador" | "cerrada", resumen{total, si, no, pendientes, avance, cumplimiento}
evaluaciones/{id}/puntos/{S##.##} humano{valor: "SI"|"NO"|null, observacion, uid, fecha}
errores/{auto}                 mensaje, stack, url, version, uid, fecha
```
