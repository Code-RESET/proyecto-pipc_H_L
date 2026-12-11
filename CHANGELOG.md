# Cambios

## 0.7.0 · Correcciones críticas de la auditoría (C1 y C3)
- **Anexos dentro de un PIPC completo (Word o PDF con texto):** se buscan párrafo por párrafo. Se reconoce y descarta el índice («Contenido»), y un anexo cuenta solo si después de su título hay texto. Los títulos sin texto después (tablas incrustadas, imágenes) salen como «revisar a mano». Con el Word real de la UMAA 90: antes «Faltan 31 de 31», ahora 23 encontrados + 2 por revisar.
- La portada se reconoce por «Misión… Visión» al inicio del documento.
- Los archivos que no se pudieron abrir (dañados, .doc, con contraseña, demasiado grandes) ya no cuentan como anexo presente.
- Word: el texto borrado con control de cambios ya no cuenta; los saltos de página y tabuladores con atributos separan palabras.
- **«No aplica»** en cada punto y botón «Toda la sección no aplica». No cuenta en el cumplimiento (SÍ ÷ (SÍ + NO)) y sí en el avance.
- Las secciones de turnos que la unidad no tiene (según lo capturado al crear la evaluación) quedan como «No aplica» automáticamente.
- Avance y cumplimiento con 2 decimales y estatus regional (Crítico, Semicrítico, Operable, Avanzado) en la evaluación y el reporte. El reporte trae columna N/A.
- Con el Excel de prueba de Angel (389 SÍ, 12 NO, 51 vacíos = No aplica): 97.01 %, Avanzado (antes 86.1 %, Operable).
- Reglas: se acepta `NA` como valor de un punto. 33 pruebas de reglas, 16 del lector, 8 de calificación.

## 0.6.0 · Calificación con la Cédula de Evaluación 2027
- Pantalla «Calificación» en cada evaluación: 160 indicadores de la cédula oficial con Cumple / No cumple / No aplica, y botón para marcar «Cumple» en todo lo pendiente.
- `calificacion.js`: mismas fórmulas que la hoja «03_Cédula de Evaluación 2027» (peso de la columna W; máximo 99.99 %; «No aplica» suma solo en los 39 indicadores opcionales; 7.1.2.5 no suma porque no tiene fórmula en la hoja oficial).
- Nivel por indicador (Cumple ≥ 90 %, Cumple parcialmente ≥ 70 %, No cumple) y total con rango 2027 y estatus regional (Crítico, Semicrítico, Operable, Avanzado).
- Autorización de la autoridad local de PC: si aplica y no se cumple, el total es 0. Se propone «aplica» en Guardería, CSS, Tienda y Velatorio (provisional).
- Calificación visible en la lista de Evaluaciones y en el reporte.
- Validado contra una cédula 2026 real llenada (UMF 81): la app da 95.41 %, igual que el Excel.
- Reglas: se permiten los campos `cedula`, `autorizacionLocal` y `calificacion` solo en evaluaciones abiertas. 32 pruebas de reglas y 8 de calificación.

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
