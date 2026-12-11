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
