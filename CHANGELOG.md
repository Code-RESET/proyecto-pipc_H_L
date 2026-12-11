# Cambios

## 0.5.0 · Tipo de unidad
- Lista desplegable obligatoria «Tipo de unidad» al crear una evaluación (21 opciones: tipos del concentrado regional 2026 de Coahuila, UMAE y «Otro»).
- Filtro por tipo en «Evaluaciones», con conteo por tipo. Las evaluaciones anteriores aparecen como «Sin tipo».
- El tipo se muestra en la lista, en la evaluación y en el reporte.
- Por ahora todos los tipos usan la misma lista de cotejo de 462 puntos.

## 0.4.0 · Borrar evaluaciones
- Botón «Borrar» en la lista de evaluaciones, con confirmación en dos pasos (sin ventanas emergentes).
- El evaluador solo borra SUS evaluaciones en curso. El admin puede borrar cualquiera, también las cerradas.
- Se borran la evaluación y sus puntos (Firestore no borra subcolecciones solo).
- Reglas: `allow delete` para evaluaciones y puntos con el mismo criterio. 29 pruebas de reglas (6 nuevas, incluye lote de 462 puntos).

## 0.3.0 · OCR local para PDF escaneados
- Botón «Leer con OCR (≈ N min)» en PDF escaneados, con avance por página y «Cancelar OCR».
- Tesseract.js 7.0.0 con modelo de español (`spa`, best_int) incluido en `vendor/tesseract-7.0.0/`. Sin CDN ni servicios externos; el PDF no sale de la computadora.
- Resultado «Leído con OCR»: confianza mediana, páginas de baja confianza (< 60 %) para revisar a mano y texto por página.
- Detecta títulos de anexo página por página dentro del PDF («Anexos dentro del PDF») y los cuenta para la lista de faltantes.
- Límite para PDF sube a 250 MB (el PIPC escaneado de la UMF 23 pesa 136 MB). Otros archivos siguen en 50 MB.
- Medido con el PIPC real de la UMF 23 (247 págs., 300 dpi, 3 hilos): ~4 s por página, ~17 min el documento; confianza mediana 83 %.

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
