// Pruebas del lector (Fase 2). Ejecutar: cd tests && npm install && npm run test:lector
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import JSZip from 'jszip';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as L from '../lector.js';

const anexos = JSON.parse(readFileSync(new URL('../data/anexos-2027.json', import.meta.url))).anexos;
const catalogo = JSON.parse(readFileSync(new URL('../data/catalogo-2027.json', import.meta.url)));
const libs = { JSZip, pdfjs };
const DIR = new URL('./archivos-prueba/', import.meta.url);
const leer = (n) => L.analizarArchivo(n, statSync(new URL(n, DIR)).size,
  async () => { const b = readFileSync(new URL(n, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, anexos, libs);

test('normalizar quita acentos y pasa a mayúsculas', () => {
  assert.equal(L.normalizar('  Protección   Civil '), 'PROTECCION CIVIL');
  assert.equal(L.normalizarNombre('C.03_Calendario-Actividades.xlsx'), 'c 03 calendario actividades');
});

test('cada sección del catálogo pertenece a algún anexo', () => {
  const cubiertas = new Set(anexos.flatMap(a => a.secciones));
  assert.deepEqual(catalogo.secciones.map(s => s.id).filter(id => !cubiertas.has(id)), []);
});

test('todas las expresiones de anexos-2027.json son válidas', () => {
  for (const a of anexos) { new RegExp(a.nombreArchivo); new RegExp(a.titulo); }
});

test('Word: lee cuerpo, tabla y encabezado; reconoce por nombre', async () => {
  const r = await leer('Carta_corresponsabilidad_EJEMPLO.docx');
  assert.equal(r.estado, 'leido');
  assert.equal(r.anexoId, 'CARTA'); assert.equal(r.por, 'nombre');
  assert.match(r.texto, /04 de enero de 2026/);
  assert.match(r.texto, /PROGRAMA INTERNO DE PROTECCIÓN CIVIL 2027/); // encabezado
  assert.match(r.texto, /Presidente\s+Firma/);                         // celdas de tabla
});

test('Word con nombre genérico: reconoce por contenido (gana el primer título)', async () => {
  const r = await leer('documento_sin_nombre.docx');
  assert.equal(r.anexoId, 'B4'); assert.equal(r.por, 'contenido');
});

test('Excel: lee hojas, celdas y textos con caracteres especiales', async () => {
  const r = await leer('C.03_Calendario_actividades_EJEMPLO.xlsx');
  assert.equal(r.estado, 'leido'); assert.equal(r.anexoId, 'C');
  assert.deepEqual(r.hojas.map(h => h.nombre), ['Calendario', 'Notas']);
  assert.equal(r.hojas[0].celdas.A1, 'CALENDARIO DE ACTIVIDADES 2027');
  assert.equal(r.hojas[0].celdas.C3, '1');
  assert.equal(r.hojas[1].celdas.A1, 'Capacitación en: & otros <prueba>');
});

test('PDF con texto: se lee', async () => {
  const r = await leer('Anexo_D_MESERI_EJEMPLO.pdf');
  assert.equal(r.estado, 'leido'); assert.equal(r.anexoId, 'D_MESERI'); assert.equal(r.paginas, 1);
  assert.match(r.texto, /Valor del riesgo: 5\.2/);
});

test('PDF escaneado: NUNCA se da por leído', async () => {
  const r = await leer('Organigrama_escaneado_EJEMPLO.pdf');
  assert.equal(r.estado, 'escaneado'); assert.equal(r.anexoId, 'B');
  assert.match(r.detalle, /Leer con OCR|a mano/);
});

test('archivo dañado: estado error, sin romper la app', async () => {
  const r = await leer('Mantenimiento_danado_EJEMPLO.docx');
  assert.equal(r.estado, 'error'); assert.equal(r.anexoId, 'E'); assert.match(r.detalle, /dañado/);
});

test('formato antiguo .doc: no soportado, con instrucción', async () => {
  const r = await leer('Directorio_brigadas_EJEMPLO.doc');
  assert.equal(r.estado, 'no_soportado'); assert.match(r.detalle, /\.docx/); assert.equal(r.anexoId, 'BRIGADAS');
});

test('archivo demasiado grande se rechaza sin leerlo', async () => {
  const nunca = () => { throw new Error('no debió leerse'); };
  const pdf = await L.analizarArchivo('enorme.pdf', 300 * 1024 * 1024, nunca, anexos, libs);
  assert.equal(pdf.estado, 'error'); assert.match(pdf.detalle, /250 MB/);
  const docx = await L.analizarArchivo('enorme.docx', 60 * 1024 * 1024, nunca, anexos, libs);
  assert.equal(docx.estado, 'error'); assert.match(docx.detalle, /50 MB/);
});

test('rangos de páginas para el reporte de OCR', () => {
  assert.equal(L.rangos([1, 2, 3, 7, 8, 10]), '1-3, 7-8, 10');
  assert.equal(L.rangos([]), '');
});

test('anexos detectados dentro de un PDF con OCR cuentan como entregados', () => {
  const faltan = L.anexosFaltantes([{ estado: 'ocr', anexoId: null, anexosEnPaginas: { CROQUIS: [2], CARTA: [1] } }], anexos).map(a => a.id);
  assert.ok(!faltan.includes('CROQUIS') && !faltan.includes('CARTA') && faltan.includes('P'));
});

test('anexos faltantes', async () => {
  const todos = await Promise.all(readdirSync(DIR).map(leer));
  const faltan = L.anexosFaltantes(todos, anexos).map(a => a.id);
  assert.ok(!faltan.includes('CARTA') && faltan.includes('P'));
  // Un archivo dañado o .doc antiguo NO prueba que el anexo exista
  assert.ok(faltan.includes('E') && faltan.includes('BRIGADAS'));
  const validos = todos.filter(r => ['leido', 'ocr', 'escaneado', 'imagen'].includes(r.estado));
  assert.equal(faltan.length, anexos.length - new Set(validos.map(r => r.anexoId)).size);
});

// Word sintético: índice + secciones con contenido + un título sin contenido
const P = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
async function wordSintetico(cuerpo) {
  const z = new JSZip();
  z.file('word/document.xml', `<w:document xmlns:w="w"><w:body>${cuerpo}</w:body></w:document>`);
  return z.generateAsync({ type: 'nodebuffer' });
}
const relleno = (n) => P('Texto del apartado con información de la unidad. '.repeat(n));

test('PIPC completo en un Word: encuentra los anexos por párrafo y no cuenta el índice', async () => {
  const indice = ['CONTENIDO', 'ACTA CONSTITUTIVA', 'ORGANIGRAMA', 'CALENDARIO DE ACTIVIDADES', 'DIRECTORIO DEL CUERPO DE GOBIERNO',
    'MANTENIMIENTO PREVENTIVO', 'AMENAZA DE BOMBA', 'PLAN DE CONTINUIDAD DE OPERACIONES'].map(P).join('');
  const cuerpo = indice + relleno(10)
    + P('1.2.1. ACTA CONSTITUTIVA DE LA UIPC') + relleno(8)
    + P('ANEXO C CALENDARIO DE ACTIVIDADES:') + relleno(8)
    + P('DIRECTORIO DEL CUERPO DE GOBIERNO') + P('')        // título sin contenido (tabla incrustada)
    + P('6. MANTENIMIENTO PREVENTIVO Y CORRECTIVO') + relleno(8)
    + P('Coordinar las acciones con el plan de continuidad de operaciones cuando se requiera en el inmueble.') + relleno(2);
  const buf = await wordSintetico(cuerpo);
  const r = await L.analizarArchivo('PIPC_completo.docx', buf.length, async () => buf, anexos, libs);
  assert.equal(r.estado, 'leido');
  assert.deepEqual(Object.keys(r.anexosEnTexto).sort(), ['B4', 'C', 'E']);
  assert.deepEqual(Object.keys(r.anexosSoloTitulo), ['C4']);
  assert.deepEqual(r.indice, { desde: 2, hasta: 8 });
  const faltan = L.anexosFaltantes([r], anexos).map(a => a.id);
  assert.ok(!faltan.includes('B4') && faltan.includes('B') && faltan.includes('H') && faltan.includes('P'));
});

test('Word: texto borrado con control de cambios no cuenta; salto de página separa palabras', async () => {
  const borrado = await wordSintetico('<w:p><w:del w:id="1"><w:r><w:delText>ACTA CONSTITUTIVA</w:delText></w:r></w:del></w:p>' + P('Texto sin anexo'));
  const r1 = await L.analizarArchivo('x.docx', borrado.length, async () => borrado, anexos, libs);
  assert.equal(r1.anexoId, null); assert.ok(!/ACTA/.test(r1.texto));
  const salto = await wordSintetico('<w:p><w:r><w:t>HOJA</w:t></w:r><w:r><w:br w:type="page"/></w:r><w:r><w:t>DOS</w:t></w:r></w:p>');
  const r2 = await L.analizarArchivo('y.docx', salto.length, async () => salto, anexos, libs);
  assert.match(r2.texto, /HOJA\s+DOS/);
});

/* ---------- v0.8.0: fallas de la auditoría (A2–A6, M5, M6, B2–B4, B7) ---------- */

test('A6: nombres de archivo de la auditoría', () => {
  const casos = {
    'PIPC 2027 Anexo D 2 UMF 412.docx': 'D_NOM002',            // «412» ya no es croquis
    'Caracteristicas de los inmuebles.docx': 'C10',
    'Directorio de integrantes de brigadas.docx': 'BRIGADAS',
    'Evaluacion de danos y mantenimiento.docx': 'LM',
    'Plan de continuidad - planos.docx': 'P',
    'Carta_responsiva_vehiculo.docx': null,
    'Procedimiento de lavado de manos.docx': null,
    'Inventario de medicamentos.docx': null,
    'Croquis 4.1.3 planta baja.pdf': 'CROQUIS'
  };
  for (const [n, id] of Object.entries(casos)) assert.equal(L.anexoPorNombre(n, anexos), id, n);
});

test('A6: si el nombre y el contenido no coinciden, se avisa', async () => {
  const buf = await wordSintetico(P('ORGANIGRAMA DE LA UNIDAD INTERNA 2027') + relleno(10));
  const r = await L.analizarArchivo('Calendario de actividades.docx', buf.length, async () => buf, anexos, libs);
  assert.equal(r.anexoId, 'C'); assert.equal(r.porContenido, 'B');
  assert.ok(r.avisos.some(a => /el nombre dice .*Calendario.*el contenido dice .*Organigrama/.test(a)), r.avisos.join(' | '));
});

test('A6: una lista de cotejo no es anexo', async () => {
  const buf = await wordSintetico(P('LISTA DE COTEJO PARA LA EVALUACIÓN DEL PIPC 2027') + P('CONCEPTO SÍ NO') + P('MISIÓN Y VISIÓN') + P('CARTA DE CORRESPONSABILIDAD') + relleno(5));
  const r = await L.analizarArchivo('Carta corresponsabilidad revisada.docx', buf.length, async () => buf, anexos, libs);
  assert.equal(r.anexoId, null); assert.equal(r.por, 'cotejo');
  assert.deepEqual(L.anexosFaltantes([r], anexos).length, anexos.length);
});

test('A2: formato vacío o de ejemplo se avisa', async () => {
  const vacio = await wordSintetico(P('CARTA DE CORRESPONSABILIDAD') + P('NOMBRE DE LA UNIDAD: XXXXXXXX'));
  const r = await L.analizarArchivo('Carta.docx', vacio.length, async () => vacio, anexos, libs);
  assert.equal(r.anexoId, 'CARTA');
  assert.ok(r.avisos.some(a => /Formato vacío o de ejemplo/.test(a)));
  const corto = await wordSintetico(P('ORGANIGRAMA') + P('Director'));
  const r2 = await L.analizarArchivo('Organigrama.docx', corto.length, async () => corto, anexos, libs);
  assert.ok(r2.avisos.some(a => /casi vacío/.test(a)));
  const lleno = await wordSintetico(P('ORGANIGRAMA 2027') + P('Por ejemplo, el coordinador.') + relleno(10));
  const r3 = await L.analizarArchivo('Organigrama.docx', lleno.length, async () => lleno, anexos, libs);
  assert.deepEqual(r3.avisos, [], '«por ejemplo» no es un formato de ejemplo');
});

test('A3: año y unidad del encabezado, la portada y la fecha de la carta', async () => {
  const z = new JSZip();
  z.file('word/document.xml', `<w:document xmlns:w="w"><w:body>${P('CARTA DE CORRESPONSABILIDAD') + P('Torreón, Coahuila, a 15 de enero de 2026') + relleno(10)
    + P('Punto de reunión: UMF No. 93') }</w:body></w:document>`);
  z.file('word/header1.xml', `<w:hdr xmlns:w="w">${P('PROGRAMA INTERNO DE PROTECCIÓN CIVIL 2026 · UMF No. 99')}</w:hdr>`);
  const buf = await z.generateAsync({ type: 'nodebuffer' });
  const r = await L.analizarArchivo('Carta.docx', buf.length, async () => buf, anexos, libs, { anio: 2027, unidad: 'UMF 99 Torreón' });
  assert.ok(r.avisos.some(a => /encabezado o pie dice 2026/.test(a)), r.avisos.join(' | '));
  assert.ok(r.avisos.some(a => /fecha de la carta no es de 2027/.test(a)));
  assert.ok(!r.avisos.some(a => /Revisar unidad/.test(a)), 'la unidad 99 sí coincide; la UMF 93 del cuerpo no cuenta');
  const r2 = await L.analizarArchivo('Carta.docx', buf.length, async () => buf, anexos, libs, { anio: 2027, unidad: 'UMAA 90' });
  assert.ok(r2.avisos.some(a => /Revisar unidad: el documento dice UMF 99/.test(a)), r2.avisos.join(' | '));
});

test('A5: Word con solo una imagen = evaluación manual; con imágenes se cuentan', async () => {
  const z = new JSZip();
  z.file('word/document.xml', `<w:document xmlns:w="w"><w:body>${P('ORGANIGRAMA')}</w:body></w:document>`);
  z.file('word/media/image1.png', 'png');
  const buf = await z.generateAsync({ type: 'nodebuffer' });
  const r = await L.analizarArchivo('Organigrama.docx', buf.length, async () => buf, anexos, libs);
  assert.equal(r.estado, 'imagen'); assert.match(r.detalle, /1 imagen sin leer/);
});

test('B2 y B7: cuadros de texto sin duplicar; notas al pie, notas finales y comentarios sí se leen', async () => {
  const z = new JSZip();
  z.file('word/document.xml', `<w:document xmlns:w="w"><w:body><w:p><mc:AlternateContent><mc:Choice><wp:posOffset>1291217</wp:posOffset><w:p><w:r><w:t>TEXTO DEL CUADRO</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>TEXTO DEL CUADRO</w:t></w:r></w:p></mc:Fallback></mc:AlternateContent></w:p></w:body></w:document>`);
  z.file('word/footnotes.xml', `<w:footnotes xmlns:w="w">${P('NOTA AL PIE UNO')}</w:footnotes>`);
  z.file('word/endnotes.xml', `<w:endnotes xmlns:w="w">${P('NOTA FINAL DOS')}</w:endnotes>`);
  z.file('word/comments.xml', `<w:comments xmlns:w="w">${P('COMENTARIO TRES')}</w:comments>`);
  const r = await L.leerDocx(await z.generateAsync({ type: 'nodebuffer' }), libs);
  assert.equal(r.texto.match(/TEXTO DEL CUADRO/g).length, 1);
  assert.ok(!/1291217/.test(r.texto), 'la posición de la imagen no es texto');
  for (const t of ['NOTA AL PIE UNO', 'NOTA FINAL DOS', 'COMENTARIO TRES']) assert.ok(r.texto.includes(t), t);
});

async function excelSintetico() {
  const z = new JSZip();
  z.file('xl/workbook.xml', '<workbook><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/><sheet name="Listas" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>');
  z.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>');
  z.file('xl/sharedStrings.xml', '<sst><si><t>UNO</t></si><si/><si><r><t>TR</t></r><r><t>ES</t></r><rPh sb="0" eb="1"><t>トレス</t></rPh></si></sst>');
  z.file('xl/styles.xml', '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd&quot;/&quot;mmm&quot;/&quot;yyyy"/></numFmts><cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>');
  z.file('xl/worksheets/sheet1.xml', `<worksheet><sheetData><row r="1">
    <c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c>
    <c r="A2" s="1"><v>46023</v></c><c r="B2" s="2"><v>46388</v></c><c r="C2"><v>46023</v></c>
    <c r="A3" t="b"><v>1</v></c><c r="B3" t="e"><v>#DIV/0!</v></c><c r="C3"><f>SUM(A1:A2)</f></c></row></sheetData></worksheet>`);
  z.file('xl/worksheets/sheet2.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>OCULTA</t></is></c></row></sheetData></worksheet>');
  return z.generateAsync({ type: 'nodebuffer' });
}

test('M6 y B4: Excel con <si/> vacío, fechas, booleanos, errores, fórmulas sin valor, fonética y hoja oculta', async () => {
  const buf = await excelSintetico();
  const r = await L.analizarArchivo('Calendario de actividades.xlsx', buf.length, async () => buf, anexos, libs);
  const c = r.hojas[0].celdas;
  assert.equal(c.A1, 'UNO'); assert.equal(c.B1, undefined, '<si/> vacío no recorre los textos'); assert.equal(c.C1, 'TRES');
  assert.equal(c.A2, '01/01/2026'); assert.equal(c.B2, '01/01/2027'); assert.equal(c.C2, '46023', 'sin formato de fecha queda como número');
  assert.equal(c.A3, 'VERDADERO');
  assert.equal(r.hojas.length, 1); assert.ok(!/OCULTA/.test(r.texto));
  assert.ok(r.avisos.some(a => /hoja\(s\) oculta\(s\).*Listas/.test(a)));
  assert.ok(r.avisos.some(a => /1 fórmula\(s\) sin resultado/.test(a)));
  assert.ok(r.avisos.some(a => /error de fórmula.*Datos!B3/.test(a)));
  assert.equal(L.esFormatoFecha(0, 'h:mm'), false); assert.equal(L.esFormatoFecha(165, 'mmm-yy'), true);
});

// PDF mínimo hecho a mano: páginas con texto (o vacías = «escaneadas»)
function pdfSintetico(paginas) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids = [];
  for (const txt of paginas) {
    const flujo = txt ? `BT /F1 12 Tf 50 700 Td (${txt}) Tj ET` : '';
    objs.push(`<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length} 0 R >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const pos = [];
  objs.forEach((o, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

test('A4: PDF mixto = «Leído en parte» con la lista de páginas para OCR', async () => {
  const texto = 'ORGANIGRAMA DE LA UNIDAD INTERNA DE PROTECCION CIVIL 2027 CON TODOS SUS INTEGRANTES';
  const buf = pdfSintetico([texto, '', 'Folio 3', '']);
  const r = await L.analizarArchivo('Organigrama.pdf', buf.length, async () => new Uint8Array(buf).buffer, anexos, libs);
  assert.equal(r.estado, 'parcial'); assert.deepEqual(r.paginasSinTexto, [2, 3, 4]);
  assert.match(r.detalle, /3 de 4 págs\. sin texto \(págs\. 2-4\): usa el botón de OCR/);
  assert.ok(!L.anexosFaltantes([r], anexos).some(a => a.id === 'B'));
  const todo = pdfSintetico(['Folio 1', 'Folio 2']);
  const r2 = await L.analizarArchivo('x.pdf', todo.length, async () => new Uint8Array(todo).buffer, anexos, libs);
  assert.equal(r2.estado, 'escaneado', 'un folio en cada página no lo hace «leído»');
});

test('M5: OCR limita los pixeles de planos grandes', () => {
  assert.deepEqual(L.escalaOcr(612, 792), { escala: 300 / 72, reducida: false });   // carta
  const a0 = L.escalaOcr(2384, 3370);                                                // A0 en puntos
  assert.equal(a0.reducida, true);
  assert.ok(Math.abs(2384 * 3370 * a0.escala ** 2 - L.MAX_PIXELES_OCR) < 1);
});

test('B3: OCR sigue si una página falla, lee solo las páginas pedidas y se puede continuar', async () => {
  const pdfjsFalso = { getDocument: () => ({ promise: Promise.resolve({ numPages: 5,
    getPage: async (n) => ({ getViewport: ({ scale }) => ({ width: 612 * scale, height: 792 * scale }),
      render: () => ({ promise: Promise.resolve() }), cleanup() {}, n }) }), destroy: async () => {} }) };
  let pagina = 0;
  const libsFalsas = { pdfjs: { getDocument: (o) => { const t = pdfjsFalso.getDocument(o);
      return { ...t, promise: t.promise.then(d => ({ ...d, getPage: async (n) => { pagina = n; return d.getPage(n); } })) }; } },
    Tesseract: { createWorker: async () => ({}), createScheduler: () => ({ addWorker() {}, terminate: async () => {},
      addJob: async (_, img) => { if (img.n === 3) throw new Error('falla'); return { data: { text: img.n === 2 ? 'ACTA CONSTITUTIVA' : 'texto', confidence: 80 } }; } }) } };
  const crearCanvas = () => { const n = pagina; return { getContext: () => ({}), convertToBlob: async () => ({ n }) }; };
  const r = await L.ocrPdf(new ArrayBuffer(8), libsFalsas, { anexos, crearCanvas, hilos: 1, paginas: [2, 3, 4] });
  assert.deepEqual(r.porPagina.map(p => p.n), [2, 4]); assert.deepEqual(r.paginasFallidas, [3]);
  assert.deepEqual(r.motivosFallo, [{ n: 3, motivo: 'falla' }], 'v0.9.0: el motivo de la falla no se pierde');
  const ocr = Object.fromEntries(r.porPagina.map(p => [p.n, p]));
  const s = L.resumirOcr(ocr, 5, ['uno', '', '', '', 'cinco'], [2, 3, 4]);
  assert.deepEqual(s.paginasPendientes, [3], 'la página que falló queda para «Continuar OCR»');
  assert.deepEqual(s.anexosEnPaginas, { B4: [2] });
  assert.match(s.texto, /\[Página 1\]\nuno[\s\S]*Página 2 · OCR[\s\S]*\[Página 5\]\ncinco/);
});

test('v0.9.0 M5: leerPdf libera el documento aunque una página falle', async () => {
  let liberado = false;
  const pdfjsFalso = { getDocument: () => ({ promise: Promise.resolve({ numPages: 2,
    getPage: async (n) => { if (n === 2) throw new Error('página dañada'); return { getTextContent: async () => ({ items: [] }) }; } }),
    destroy: async () => { liberado = true; } }) };
  await assert.rejects(L.leerPdf(new ArrayBuffer(8), { pdfjs: pdfjsFalso }), /página dañada/);
  assert.equal(liberado, true);
});

test('v0.9.0 B9: el texto del OCR pasa por los avisos de año y de formato', () => {
  const t = '[Página 1 · OCR · confianza 80 %]\nPROGRAMA INTERNO DE PROTECCION CIVIL 2026 UMF 23 ' + 'texto '.repeat(80);
  const a = L.avisosOcr(t, 'B', { anio: 2027, unidad: 'UMF 23' });
  assert.ok(a.some(x => /2027/.test(x)), 'avisa que no es 2027: ' + JSON.stringify(a));
  assert.deepEqual(L.avisosOcr('', 'B', { anio: 2027 }), []);
});

test('v0.13.0: control de cambios con un salto de párrafo borrado no se traga el texto vigente', () => {
  const xml = '<w:p><w:pPr><w:rPr><w:del w:id="1" w:author="x"/></w:rPr></w:pPr><w:r><w:t>UNO</w:t></w:r></w:p><w:p><w:r><w:t>DOS</w:t></w:r></w:p>'
    + '<w:p><w:del w:id="2"><w:r><w:delText>viejo</w:delText><w:t>BORRADO</w:t></w:r></w:del><w:r><w:t>TRES</w:t></w:r></w:p>';
  assert.equal(L.textoDeWordXml(xml).replace(/\n+/g, ' '), 'UNO DOS TRES');
});

test('un PIPC cuyo índice cita la «Lista de cotejo» no es una lista de cotejo', () => {
  const pipc = 'PROGRAMA INTERNO DE PROTECCIÓN CIVIL 2027\nUMF 99\nCONTENIDO\n1. Organización\n2. Calendario de actividades\nAnexo Z. Lista de cotejo\nRevisión rápida ........ 45\n1.2.1 ACTA CONSTITUTIVA\nReunidos en la unidad';
  assert.equal(L.esListaCotejo(pipc, 'docx', anexos), false);
  assert.equal(L.esListaCotejo('IMSS OOAD COAHUILA\nLISTA DE COTEJO PIPC 2027\nCONCEPTO\nSI\nNO', 'docx', anexos), true);
});
