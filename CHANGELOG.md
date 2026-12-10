# Cambios

## 0.2.0 · Fase 2 (B-1): lectura de archivos
- Pantalla «Cargar archivos» en cada evaluación: arrastrar o elegir .docx, .xlsx y .pdf.
- Lectura 100 % local con `lector.js`. Los archivos no se envían a internet ni se guardan.
- Word: cuerpo, tablas, encabezados y pies. Excel: lector propio (hojas y celdas). PDF: pdf.js; los escaneados se marcan «evaluación manual», nunca como leídos.
- Reconoce el anexo por el nombre del archivo y, si no, por el título dentro del texto. Se puede elegir a mano.
- Lista de anexos faltantes. Catálogo de anexos en `data/anexos-2027.json` (editable sin tocar código).
- Archivos dañados, con contraseña, .doc/.xls antiguos o de más de 50 MB: aviso claro y banner rojo.
- Librerías incluidas en `vendor/` (JSZip 3.10.2, pdf.js 6.5.438 legacy): no depende de CDN y funciona sin internet.
- 12 pruebas del lector (`tests/lector.test.mjs`) con archivos ficticios en `tests/archivos-prueba/`.

## 0.1.1
- Terminología: «revisor» pasa a «evaluador» y «revisión» a «evaluación» en pantallas, datos (`evaluaciones`, `evaluadorUid`, rol `evaluador`), reglas y pruebas.

## 0.1.0 · Fase A
- Login con correo y contraseña (Firebase Auth) y rol leído de `usuarios/{uid}`.
- Modo demo local sin Firebase, con franja de aviso.
- Inicio con evaluaciones, avance y cumplimiento.
- Nueva evaluación con datos de la unidad y turnos.
- Evaluación por sección: SÍ / NO / observación en los 462 puntos, contador por sección y notas del OOAD.
- Cerrar evaluación: queda en solo lectura (lo impone la app y las reglas).
- Reporte imprimible en carta: CONCEPTO | SÍ | NO | OBSERVACIONES.
- Aviso de errores silenciosos: banner rojo y registro en `errores`.
- Reglas de Firestore con 24 pruebas en el emulador.
- PWA: instalable y abre sin internet después de la primera carga.
