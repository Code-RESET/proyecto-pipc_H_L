import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import * as K from '../calificacion.js';
import * as F from '../formato.js';

const cedula = JSON.parse(readFileSync(new URL('../data/cedula-2027.json', import.meta.url)));
const plantilla = readFileSync(new URL('../data/formato-evaluacion-2027.xlsx', import.meta.url));
const todos = (v) => Object.fromEntries(cedula.grupos.flatMap(g => g.indicadores.map(i => [i.id, v])));
const celda = (xml, ref) => xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`))?.[0];

test('cada grupo de la cédula tiene exactamente una fila en el formato', () => {
  const enFormato = F.FILAS.filter(f => f.grupo).map(f => f.grupo).sort();
  assert.deepEqual(enFormato, cedula.grupos.map(g => g.id).sort());
});

test('todo cumple: 160 puntos, 99.99 %, Avanzado', () => {
  const d = F.datosFormato(K.calificar(cedula, todos('C')));
  assert.equal(d.totalCumplidos, 160); assert.equal(d.porcentaje, 99.99); assert.equal(d.estado, 'Avanzado');
  assert.ok(d.filas.filter(f => !f.titulo).every(f => f.resultado === 'Avanzado' && f.nivel === 100));
});

test('Excel lleno: datos, total con fórmula, sin calcChain', async () => {
  const r = todos('C'); r['CC'] = 'N';
  const d = F.datosFormato(K.calificar(cedula, r));
  const zip = await F.llenarExcel(JSZip, plantilla, d, { unidad: 'UMF 99 Prueba <&>', fecha: new Date(2027, 2, 5) });
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(celda(xml, 'A2'), /UMF 99 Prueba &lt;&amp;&gt;/);
  assert.match(celda(xml, 'A3'), /05 \/ 03 \/ 2027/);
  assert.match(celda(xml, 'C8'), /<v>0<\/v>/);
  assert.match(celda(xml, 'F8'), /Crítico/);
  assert.match(celda(xml, 'E7'), /<v>0.03<\/v>/);
  assert.match(celda(xml, 'E46'), /<f>SUM\(E7:E45\)<\/f><v>0.9079<\/v>/);
  assert.match(celda(xml, 'C49'), /Operable/); // 90.79 %
  assert.match(celda(xml, 'H1'), /t="s"/); // las firmas no se tocan
  assert.equal(zip.file('xl/calcChain.xml'), null);
  assert.match(await zip.file('xl/workbook.xml').async('string'), /fullCalcOnLoad="1"/);
  writeFileSync(new URL('./salida-formato.xlsx', import.meta.url), await zip.generateAsync({ type: 'nodebuffer' }));
});

test('autorización local no cumplida: total 0 sin fórmula', async () => {
  const d = F.datosFormato(K.calificar(cedula, todos('C'), { aplica: true, cumple: false }));
  assert.ok(d.bloqueado); assert.equal(d.porcentaje, 0);
  const xml = await (await F.llenarExcel(JSZip, plantilla, d, { unidad: 'Guardería', fecha: null })).file('xl/worksheets/sheet1.xml').async('string');
  assert.equal(celda(xml, 'E46'), '<c r="E46" s="18"><v>0</v></c>');
  assert.match(celda(xml, 'A3'), /____/);
});

test('sin calificar: filas vacías', () => {
  const d = F.datosFormato(null);
  assert.ok(d.filas.every(f => f.titulo || f.vacio)); assert.equal(d.porcentaje, null);
});

test('v0.13.0: la suma del Excel da lo mismo que la pantalla', () => {
  const ids = cedula.grupos.flatMap(g => g.indicadores.map(i => i.id));
  let semilla = 7; const azar = () => (semilla = semilla * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 2000; n++) {
    const k = K.calificar(cedula, Object.fromEntries(ids.map(i => [i, azar() < 0.6 ? 'C' : 'N'])));
    const suma = F.datosFormato(k).filas.reduce((s, f) => s + (f.exacto || 0), 0);
    assert.equal(Math.round(suma * 100) / 100, k.porcentaje);
  }
});

test('v0.13.0: un «$&» en el nombre de la unidad no daña el Excel', async () => {
  const zip = await F.llenarExcel(JSZip, plantilla, F.datosFormato(null), { unidad: "Tienda $& $1 $'", fecha: null });
  assert.match(celda(await zip.file('xl/worksheets/sheet1.xml').async('string'), 'A2'), /Tienda \$&amp; \$1 \$'<\/t>/);
});
