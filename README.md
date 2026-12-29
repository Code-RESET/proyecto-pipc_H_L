# Evaluador PIPC 2027 · OOAD Coahuila

PWA de un solo `index.html` (HTML/JS sin build) para evaluar Programas Internos de Protección Civil contra la lista de cotejo del OOAD Coahuila (462 puntos, 41 secciones).

**Versión:** 0.13.1 · Lista de cotejo digital, lectura local de archivos y OCR, calificación con la Cédula 2027, calificación automática sin IA y visto bueno del jefe. Los cambios de cada versión están en `CHANGELOG.md`. Sin inteligencia artificial: ningún documento del PIPC sale de la computadora del evaluador.

> Herramienta de apoyo. El dictamen lo emite y firma el Jefe de Oficina de Protección Civil.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Toda la app: pantallas, cálculo de avance, guardado y aviso de errores |
| `data/catalogo-2027.json` | La lista de cotejo. Si el OOAD la cambia, solo se cambia este archivo |
| `tools/build_catalog.py` | Genera el catálogo a partir del Apéndice A de la especificación |
| `firestore.rules` | Reglas de seguridad de Firestore |
| `tests/reglas.test.mjs` | 99 pruebas de las reglas en el emulador |
| `calificacion.js`, `data/cedula-2027.json` | Calificación con las fórmulas de la Cédula de Evaluación 2027 (`tests/calificacion.test.mjs`, 8 pruebas) |
| `guardado.js` | Guardado seguro: guarda solo lo que cambió, recuerda lo que falló y avisa lo que sigue sin guardar (`tests/guardado.test.mjs`, 10 pruebas) |
| `autocalificacion.js`, `data/reglas-auto-2027.json` | Calificación automática con reglas fijas, sin IA (`tests/autocalificacion.test.mjs`, 33 pruebas) |
| `guia.js` | Excel de cotejo de la clínica como guía (`tests/guia.test.mjs`, 12 pruebas) |
| `formato.js`, `data/formato-evaluacion-2027.xlsx` | Formato evaluador «Seguimiento de asesoría y evaluación del PIPC»: pantalla imprimible y Excel llenado sobre la plantilla (`tests/formato.test.mjs`, 7 pruebas) |
| `icons/` | Emblema IMSS Protección Civil: íconos de la app instalada, favicon y logo del encabezado |
| `lector.js` | Lee .docx, .xlsx y .pdf en el navegador y reconoce el anexo |
| `data/anexos-2027.json` | Cómo reconocer cada anexo (por nombre de archivo y por título). Ajustable sin tocar código |
| `vendor/` | Firebase JS SDK 13.5.0 (app, auth, firestore), JSZip 3.10.2, pdf.js 6.5.438 (con wasm y fuentes) y Tesseract.js 7.0.0 con modelo de español, con sus licencias. Se incluyen para no depender de un CDN |
| `tests/lector.test.mjs` | 31 pruebas del lector con archivos ficticios de `tests/archivos-prueba/` |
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
   Un evaluador ve todas las evaluaciones, pero solo modifica, califica y cierra **las suyas**; el admin, cualquiera.
6. Configuración del proyecto → tu app web → copia `apiKey`, `authDomain`, `projectId` y `appId` en `firebaseConfig` dentro de `index.html`.
7. Authentication → Configuración → Dominios autorizados: agrega tu dominio de GitHub Pages.

## Probar las reglas de seguridad

Requiere Node y Java.

```bash
cd tests
npm ci --legacy-peer-deps
npm run test:reglas        # debe decir: 99 pasaron, 0 fallaron
npm run test:lector        # debe decir: pass 30, fail 0
npm run test:calificacion  # debe decir: pass 8, fail 0
npm run test:auto          # debe decir: pass 25, fail 0
npm run test:guia          # debe decir: pass 11, fail 0
npm run test:formato       # debe decir: pass 7, fail 0
npm run test:guardado      # debe decir: pass 8, fail 0
```

## Privacidad de los archivos

La pantalla «Cargar archivos» lee los documentos **dentro del navegador**. No se suben a Firebase ni a ningún servidor, y el texto se borra al cerrar la pestaña. La app no hace peticiones a internet para leerlos (las librerías están en `vendor/`). Los PDF escaneados se pueden leer con **OCR local** (Tesseract.js, modelo de español incluido): tarda ~4 s por página y marca las páginas de baja confianza para revisarlas a mano.

## Modelo de datos

```
usuarios/{uid}                 rol: "evaluador" | "admin"   (solo desde consola)
evaluaciones/{id}              unidad{tipo, nombreCompleto, clavePresupuestal, municipio, estado, turnos[]},
                               catalogoVersion, evaluadorUid, evaluadorCorreo, fecha, actualizado,
                               estado: "borrador" | "cerrada", cerradaPor, cerradaFecha,
                               resumen{total, si, no, na, aplicables, pendientes, avance, cumplimiento},
                               cedula{indicador: "C"|"N"|"NA"}, autorizacionLocal{aplica, cumple},
                               calificacion{porcentaje, resultado, estatus, bloqueado, completa, version},
                               calificacionAuto{respuestas, detalle{v, m, d, f, n}, minimo, maximo…}: números y motivos, nunca texto del PIPC,
                               dictamen{resultado, porcentaje, comentario, porUid, porCorreo, fecha}   (solo admin, solo cerrada),
                               reaperturas[{porUid, porCorreo, fecha, dictamen}]   (historial de rechazos; solo crece)
evaluaciones/{id}/puntos/{S##.##} humano{valor: "SI"|"NO"|"NA"|null, observacion, uid, fecha}
errores/{auto}                 mensaje, stack, url, version, uid, fecha
```

## Al publicar una versión nueva

Cambia el número en los 3 lugares: `VERSION` en `index.html`, `CACHE` en `sw.js` y la cabecera de `lector.js` (y la de `firestore.rules` si cambian las reglas). Agrega la entrada en `CHANGELOG.md`.
