# Cambios

## 0.13.1 · Corrige las 19 fallas de la segunda revisión del 28-dic-2026
**Respuestas y visto bueno**
- (1) Lista de cotejo en dos pestañas: a la base va solo lo que cambió (respuesta u observación). «Toda la sección no aplica» y el Excel de la clínica vuelven a leer la base y solo tocan lo que sigue vacío.
- (2) Si la base rechaza una respuesta de la Calificación (evaluación cerrada, sin permiso), se descarta, se dice cuál fue y la pantalla vuelve a lo guardado. Antes se seguía mostrando como si estuviera guardada. El visto bueno se da sobre lo que está en la base en ese momento.
- (3) La propuesta de autorización local ya no se guarda sola: no borra lo que se contestó en otra pestaña. «Marcar Cumple en todo lo pendiente» vuelve a leer la base.
- (4, 19) El resumen final se calcula con lo que está en la base. Si algo cambia mientras lees el aviso de «¿Cerrar?», no se cierra y se avisa.
- (12) Al cambiar de cuenta, una lectura en curso ya no aparece ni se guarda con la cuenta nueva.
- (13) «Quitar todos» y cargar un solo archivo ya no baja la calificación sin preguntar.
- (15) **Aceptada es definitiva:** la app pide confirmación y las reglas ya no dejan cambiarla. Antes bastaba rechazarla para poder reabrirla.
- (16) Crear una evaluación sin internet: no te saca de la pantalla en la que estés, y no deja crearla dos veces.

**Calificación automática** (reglas `2027-auto-0.2`)
- (5) Un nombre, un teléfono o un lugar que se repite 4 veces o más sí cuenta. Esto completa las fallas 7 y 11 de la 0.13.0, que quedaron a medias.
- (6) Cuentan los números de una cifra (Mosler, William Fine, MESERI, cantidades). El consecutivo de la tabla y las llamadas de una figura no cuentan.
- (7) Un renglón que empieza con número («12 extintores de 6 kg», «1 AREA DE CAJAS 120 0 4 80») ya no se toma como título.
- (8) Los renglones de los formatos oficiales en blanco están en `data/reglas-auto-2027.json` y no cuentan como datos. Mantenimiento y calendario piden fecha o marca; los cursos piden nombres. Si no hay, queda «por revisar» porque puede estar marcado con color.
- (9) Reconoce el año en el título, «Nombre de la unidad: UMF 23», más formas de escribir nombres y otros tipos de unidad. «Recursos Humanos» como cargo ya no corta un acta.
- (10) «4 en pasillo principal, recarga pendiente» queda «por revisar» en vez de «No cumple».

**Archivos, teclado y Excel**
- (11) Al cambiar el anexo con el teclado no se pierde el lugar.
- (14) Excel de la clínica: la columna «No.» del consecutivo ya no se confunde con NO, y una casilla sin palomita está vacía.
- (17) Al volver a arrastrar un archivo se respeta el anexo que elegiste a mano.
- (18) Un PIPC cuyo índice cita la «Lista de cotejo» ya no se descarta.

**La calificación automática cambia:** el Word de la UMAA 90 pasa de 37.99 % a 31.08 % (máximo de 58.25 % a 53.19 %). Bajó porque MESERI contaba los números de una figura (23, 22, 21…), el botiquín estaba vacío y el mantenimiento era solo la lista de lo que hay que integrar.

Pruebas: 200 (99 de reglas en el emulador y 101 de cálculo, lectura y guardado).

## 0.13.0 · Corrige las 23 fallas de la auditoría del 28-dic-2026
**Pérdida de respuestas y cierre**
- (1) Al terminar de leer archivos u OCR, la app vuelve a leer la evaluación antes de guardar: ya no reemplaza lo que contestaste mientras leía.
- (2) Si faltan archivos de otra sesión, o el cálculo nuevo sale más bajo con menos archivos, **no se guarda solo**: explica qué falta y ofrece «Guardar de todos modos».
- (5) No se puede cerrar con guardados fallidos. La respuesta que falló no se olvida: se reintenta con el siguiente cambio y al cerrar.
- (6) Franja «cambios SIN GUARDAR» cuando la red falla, y el navegador pregunta antes de cerrar la pestaña. Las lecturas van directo al servidor: sin red se dice, en vez de mostrar una evaluación vacía.
- (7) La cédula se guarda indicador por indicador (`guardado.js`, nuevo). Salir y volver, o tener dos pantallas abiertas, ya no borra respuestas.
- (9) Para cerrar hay que haber contestado la cédula (también lo exigen las reglas). El aviso de cierre dice cuántos indicadores faltan y con qué porcentaje queda. Una evaluación vieja cerrada sin cédula ya se puede rechazar.

**Lectura y calificación automática**
- (3) Ya cuenta el anexo reconocido por el nombre del archivo o elegido a mano. Si ese anexo sirve a varios indicadores (croquis, cédula del inmueble), queda «por revisar».
- (4) La raya para firmar ya no se toma como espacio en blanco.
- (8) Word con control de cambios: ya no se saltan párrafos vigentes.
- (10, 11) Más formatos de teléfono, directorios numerados a mano, portada en varios renglones, citas a la Ciudad de México y tablas de PDF con un renglón por fila.
- (12, 13) «No hay», «ninguno», «pendiente de compra», «00» y «no se ha impartido» ya no cuentan como cumplido. Los cargos y áreas ya no cuentan como nombres.
- (14) Guardería, CSS, Tienda y Velatorio: explica que el 0 % es por la autorización sin contestar y muestra a cuánto llegaría. Se actualiza al contestarla.
- (16) Una lista de cotejo arrastrada ya no se califica como PIPC.

**Privacidad y reglas**
- (15) No se guardan en la base nombres de archivo ni renglones del PIPC, tampoco en el registro de errores.
- (17) La calificación automática se recalcula al mostrarla. **Reglas nuevas de Firestore:** tipos y tamaños en `calificacionAuto`, `calificacion` y `autorizacionLocal`. Límite que queda: el dueño de la evaluación podría escribir respuestas automáticas falsas por fuera de la app; por eso se muestra como preliminar.

**Excel, celular y detalles**
- (18) Excel de la clínica: primero busca el texto idéntico. Si un renglón se parece a varios puntos, no lo asigna.
- (19) En celular las tablas se ven como tarjetas, sin deslizar de lado.
- (20) El Excel del formato evaluador da el mismo total que la pantalla.
- (21) «Marcar Cumple en todo lo pendiente» pide confirmación y se puede deshacer.
- (22) Al publicar no se mezclan archivos viejos y nuevos, y el OCR guardado se conserva.
- (23) Teclado y lector de pantalla en login, Excel y autorización; nombres con `$&`; README al día.

**Nuevo: reabrir una evaluación rechazada** (decisión de Angel, 28-dic-2026)
- El admin tiene el botón «Reabrir para corregir» solo en las rechazadas. Vuelve a quedar en curso con todas sus respuestas.
- El rechazo no se pierde: pasa al historial (`reaperturas`) con motivo, quién la reabrió y cuándo. Las reglas no dejan cambiarlo ni quitarlo.
- El evaluador ve el motivo al abrirla. Una evaluación reabierta solo la puede borrar el admin.

Pruebas: 180 (91 de reglas en el emulador y 89 de cálculo, lectura y guardado).

## 0.12.1 · Diagnóstico de «Sin permisos»
- La pantalla «Sin permisos» muestra el UID de la cuenta, si existe su documento en `usuarios` y el rol exacto que se leyó (entre comillas, para ver espacios). Botón «Copiar mi UID».

## 0.12.0 · Calificación automática al arrastrar el PIPC y visto bueno del jefe
- **Calificación automática** (idea de Angel, 20-dic-2026: «solo arrastrar el archivo y que la app me dé la calificación»). En «Cargar archivos», al terminar de leer, la app califica sola los 160 indicadores de la Cédula 2027. **Sin IA y sin internet**: reglas fijas en `data/reglas-auto-2027.json` (se ajustan sin tocar código) y motor en `autocalificacion.js`.
  - Busca cada apartado por su título, separa la plantilla (títulos, etiquetas, instrucciones, renglones repetidos) de lo que capturó la unidad, y revisa: nombres y teléfonos en directorios, datos numéricos en cédulas y metodologías, procedimientos adaptados a la unidad, actividades del calendario 2027, equipos en el programa de mantenimiento, listas de asistencia de cursos y procesos críticos llenados del Anexo P.
  - **No cumple** cuando el apartado no está, está en blanco o trae texto de ejemplo sin adaptar («EJEMPLO», «Ciudad de México», «Lic. Mario Martínez García», «Título, Nombre y Cargo», «_____»).
  - **Por revisar** lo que un archivo no puede probar: fotos, hoja amarilla, oficios con acuse, carpeta física, y los opcionales en blanco (pueden ser «No aplica»).
  - Las **firmas no se pueden comprobar** en un archivo: esos indicadores salen «Cumple (confirma firmas en papel)».
  - Muestra la calificación segura (lo por revisar cuenta 0) y hasta dónde llegaría si todo lo por revisar cumpliera.
  - Se pasa sola a la cédula si está vacía o si nadie la ha cambiado desde la automática anterior. Si el evaluador ya cambió respuestas, no se toca (botón «Reemplazar la cédula con la automática»).
  - En la cédula, debajo de cada indicador: qué decidió la app, por qué y en qué apartado. Casilla «Ver solo lo por revisar y lo que no cumple».
  - **En la base solo se guardan números, respuestas y motivos cortos** (`calificacionAuto`). El texto del PIPC no sale de la computadora.
  - Calibrada con el Word de la UMAA 90: 37.99 % seguro, hasta 58.25 % (30 cumplen, 84 no cumplen, 46 por revisar). Coincide con lo que se encontró a mano el 11-dic (directorios, cédula del inmueble, Fine, Mosler y Plan de Continuidad en blanco; consignas y reglamentos con texto de ejemplo).
- **Visto bueno del jefe** (cuenta admin): con la evaluación cerrada, en la cédula aparece «Aceptar calificación · da paso» / «Rechazar · no da paso». Rechazar pide comentario. Queda a nombre del jefe con fecha y porcentaje; se ve en Inicio y en el reporte impreso.
- **Reglas de Firestore:** nuevo campo `calificacionAuto` (dueño o admin, evaluación abierta, sin campos extra) y `dictamen` (solo admin, solo evaluación cerrada, solo ese campo; rechazo con comentario). **Publicar primero en el Firebase de prueba.**
- Pruebas: 12 nuevas de la calificación automática (`npm run test:auto`) y 15 nuevas de reglas (64 en total con el emulador).

## 0.11.0 · Excel de la clínica como guía y turnos obligatorios
- **Excel de cotejo de la clínica como guía** (decisión de Angel, 20-dic-2026). En la evaluación, botón **«Cargar Excel de la clínica»** (`.xlsx`/`.xlsm`, plantilla «PIPC 2027 TABLA EXCEL»):
  - Se lee en el navegador con `lector.js`; nada se sube.
  - Cada pestaña se asigna a su sección por los textos de sus conceptos, y cada renglón a su punto (sin acentos ni signos). La Hoja1 (lista maestra) solo se usa si trae marcas.
  - **Vacío en el Excel = «No aplica»** (se guarda), solo en puntos que el evaluador no ha contestado y que no son ya «No aplica» por turno.
  - **SÍ / NO de la clínica = sugerencia** junto al punto («Clínica: SÍ», «Clínica: NO», «Clínica: marcó SÍ y NO»). El evaluador sigue contestando cada punto.
  - Antes de aplicar se muestra cuántos SÍ, NO, «No aplica» y puntos sin dato hay, y se pide confirmación.
  - Si el Excel casi no tiene marcas (menos del 10 %) no se usa, para que no quede todo en «No aplica».
  - Pestañas que no se reconocen (p. ej. una carta con otros textos) se listan; esos puntos se contestan a mano.
  - Las sugerencias se guardan solo en este navegador (`localStorage`); «Quitar guía» las borra (los «No aplica» guardados se quedan). Al borrar la evaluación se borra su guía.
  - Probado con el Excel de prueba de Angel: 382 SÍ, 12 NO, 51 vacíos y 17 puntos sin dato (portada sin domicilio ni misión, carta con otros textos, hoja amarilla sin lista).
- **Turnos obligatorios:** ya no se puede crear una evaluación sin marcar al menos un turno (antes los 4 turnos quedaban por contestar y bajaban la calificación). El aviso sale junto a los turnos.
- «No aplica» marcados en la evaluación (antes decía «a mano»), porque ahora también pueden venir del Excel.
- **Sin cambio:** indicadores 19 (Fundamento legal) y 20 (Propósito) pesan 0 en la columna W de la Cédula 2027 oficial; la app copia la hoja. Es pregunta para la Coordinación, no falla de código.
- Pruebas: 9 nuevas de la guía (`npm run test:guia`). Reglas de Firestore sin cambios.

## 0.10.1 · Formato evaluador solo para Tiendas
- El botón «Formato evaluador» aparece solo en evaluaciones de tipo **Tienda IMSS** (`TIPOS_CON_FORMATO` en `index.html`). Si se abre la dirección en otro tipo, se explica y no se muestra.

## 0.10.0 · Ícono de la app y formato evaluador
- **Ícono:** el emblema circular IMSS Protección Civil es ahora el ícono de la app instalada (192/512 px, más versión «maskable» con fondo blanco para Android y `apple-touch-icon` para iPhone), el favicon de la pestaña (solo el triángulo, porque a 16–32 px el texto no se lee) y aparece dentro de la app en el encabezado, en la pantalla de inicio de sesión y en el formato impreso.
- **Formato evaluador (nueva pantalla «Formato evaluador»):** «Seguimiento de asesoría y evaluación del PIPC», misma distribución que la hoja de Excel entregada (39 filas, firmas del Presidente de la UIPC, evaluador, Administrador y testigo). Se llena solo con la Calificación (Cédula 2027):
  - Puntos cumplidos = indicadores con «Cumple» del grupo · Nivel de cumplimiento = nivel del grupo · Porcentaje general = lo que aporta el grupo a la calificación · Resultado = estatus regional (Crítico/Semicrítico/Operable/Avanzado) del nivel.
  - Total, nivel general y «Encontrándose en estado» salen de la calificación. Si falta la autorización de la autoridad local, el total es 0 y se explica.
  - **Imprimir / Guardar PDF** en una hoja carta y **Descargar Excel**: llena la plantilla original (`data/formato-evaluacion-2027.xlsx`) sin cambiar su formato; las sumas siguen siendo fórmulas.
- Pruebas: 5 nuevas del formato (`npm run test:formato`).

## 0.9.1 · Cumplimiento antes de contestar
- Si aún no hay puntos con SÍ o NO, se muestra «Cumplimiento: —» en lugar de «0.00 %» (en la evaluación y en el reporte).
- Los «No aplica» automáticos se explican: «16 no aplican (16 por los turnos que la unidad no tiene)». Salen de las secciones S09–S12 (8 puntos cada una) de los turnos que NO se marcaron al crear la evaluación.
- Sin cambios en el cálculo ni en las reglas.

## 0.9.0 · Auditoría completa de la v0.8.0
**Reglas de Firestore (publicar primero en el proyecto de PRUEBA):**
- **Solo el dueño o el admin modifican una evaluación (A1).** Antes cualquier evaluador podía contestar puntos, calificar y cerrar evaluaciones de otro. Ahora otro evaluador la ve en «solo lectura». Al cerrar, `cerradaPor` debe ser quien cierra.
- **Forma de los datos (A2, B3):** al crear se aceptan solo los campos de la app, con unidad y resumen válidos; `resumen` y `calificacion.porcentaje` deben ser números entre 0 y 100; la cédula solo acepta Cumple/No cumple/No aplica; los puntos deben tener id `S##.##` y solo `valor, observacion, uid, fecha`.
- **Colección `errores` con tamaño limitado (B2)** (stack ≤ 2,000, url ≤ 300, solo los campos del aviso).

**App:**
- **Cerrar evaluación espera los guardados pendientes (A3):** primero se termina de guardar la última respuesta y la última observación (y la cédula); si alguna falló no se cierra y se dice cuál. Botón desactivado mientras cierra y error explicado.
- **Doble clic en «Crear evaluación» ya no crea dos (M1)**; si falla, se avisa.
- **Firebase sin CDN (M2):** el SDK 13.5.0 se copió a `vendor/firebase-13.5.0/`. La app con Firebase ya abre sin internet después de la primera carga.
- **Errores silenciosos (M3):** se avisan fallas de IndexedDB (modo privado, espacio lleno), del modo sin conexión, de la lectura del rol (antes se quedaba en «Cargando…») y el motivo de cada página que el OCR no pudo leer. El inicio de sesión distingue contraseña incorrecta, demasiados intentos y sin internet.
- **Resumen corregido al abrir (M4):** si el avance guardado no coincide con los puntos, se actualiza; al cerrar se guarda el resumen final.
- **PDF dañado ya no deja memoria ocupada (M5).**
- **Al salir se olvida lo leído y se detiene el OCR (M6)**, para que otro evaluador en la misma computadora no vea los documentos del anterior.
- **Accesibilidad (M7):** la carga de archivos funciona con teclado; etiquetas en el formulario, en las observaciones y en la lista de anexos; los botones SÍ/NO/No aplica/Cumple dicen si están marcados (`aria-pressed`).
- **pdf.js con decodificadores locales (M8):** se incluyen `wasm/` (JPEG2000, JBIG2) y `standard_fonts/` para que las páginas de algunos escáneres no salgan en blanco en el OCR.
- **Pantallas lentas ya no se encimen (M9):** si cambias de pantalla mientras otra carga, la vieja no se dibuja.
- **Lista de evaluaciones:** avance con 1 decimal (ya no «100 %» con 461 de 462) y «Cumplimiento —» si no hay SÍ ni NO (B1). La calificación se calcula de las respuestas de la cédula, no del número guardado. Una evaluación con datos dañados ya no rompe la lista de todos.
- **Service worker (B4):** no guarda respuestas con error y sin internet abre la app guardada.
- **IndexedDB (B5):** reintenta si falló al abrir y detecta el espacio lleno.
- **OCR (B9):** el texto que da el OCR pasa por los mismos avisos de año, otra unidad y formato de ejemplo.
- **Borrado a medias (B11)** se explica y se puede repetir.
- Datos de los JSON escapados en pantalla (B10). README actualizado (B6).
- Pruebas: 49 de reglas (16 nuevas), 29 del lector (2 nuevas), 8 de calificación.
- **Sin cambiar (necesitan decisión):** indicadores 19 y 20 de la cédula con peso 0 (confirmar contra la hoja oficial) y evaluación sin ningún turno marcado.

## 0.8.0 · Resto de las fallas de la auditoría (A2–A6, M1, M4–M7, B2–B7)
- **Nombre del archivo (A6):** sin números sueltos («UMF 412» ya no es croquis); gana el patrón más a la izquierda del nombre. «Carta responsiva», «lavado de manos» e «inventario de medicamentos» ya no se toman como anexos.
- **Nombre contra contenido (A6):** si no coinciden, aviso «Revisar: el nombre dice X, el contenido dice Y».
- **Listas de cotejo, concentrados y hojas de observaciones** se marcan «No es anexo» y no cuentan.
- **Formatos vacíos o de ejemplo (A2):** aviso si dicen EJEMPLO, XXXX, «NOMBRE DE LA UNIDAD» o LLENAR, o si tienen menos de 300 letras.
- **Año y unidad (A3):** aviso si el encabezado o pie, o la portada, no dicen 2027; si la fecha de la carta no es de 2027; o si mencionan otra unidad. En el cuerpo no se revisa (hay oficios de 2026 y otras unidades legítimas).
- **PDF por página (A4):** una página con menos de 50 letras es escaneo. PDF mixto = «Leído en parte» con botón «OCR de las págs. X–Y».
- **Word con imágenes (A5):** «N imágenes sin leer»; si casi no tiene texto, pasa a evaluación manual.
- **OCR:** no se mezcla entre evaluaciones (M4); planos grandes se leen a máximo 25 MP y se avisa (M5); si una página falla se sigue con las demás y el OCR cancelado se continúa donde se quedó (B3).
- **Excel (M6, B4):** fechas como dd/mm/aaaa, VERDADERO/FALSO, avisos de fórmulas sin resultado y de errores (#DIV/0!), hojas ocultas no se leen (se avisa), sin texto fonético; un texto vacío ya no recorre los demás.
- **Word (B2, B7):** cuadros de texto sin duplicar; ya no se cuela texto de posición de imágenes; se leen notas al pie, notas finales y comentarios.
- **Se recuerda lo leído en este navegador (M7)** con IndexedDB: solo nombre, estado, avisos y anexos detectados; nunca el texto ni el archivo, y nada se sube.
- Archivo repetido no se agrega dos veces; botón «Quitar» por archivo; «Quitar todos» detiene la lectura en curso (B5).
- Clics rápidos en SÍ/NO con falla de red vuelven al último valor guardado (B6).
- Cumplimiento parcial: «de lo contestado» en la lista y «Estatus provisional» mientras falten puntos (M1).
- Reglas de Firestore sin cambios. Pruebas: 27 del lector, 8 de calificación.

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
