import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../guia.js';

const catalogo = JSON.parse(readFileSync(new URL('../data/catalogo-2027.json', import.meta.url)));
const sec = (id) => catalogo.secciones.find(s => s.id === id);

// Arma una pestaña como la de la plantilla: título, encabezados y renglones numerados.
// marcas: arreglo con 'SI' | 'NO' | 'AMBOS' | '' por renglón
function hoja(nombre, textos, marcas, { fila0 = 2 } = {}) {
  const celdas = { A1: nombre, B2: 'CONCEPTO', D2: 'SI', E2: 'NO', F2: 'OBSERVACIONES' };
  textos.forEach((t, k) => {
    const f = fila0 + 1 + k;
    celdas['A' + f] = String(k + 1); celdas['B' + f] = t;
    if (['SI', 'AMBOS'].includes(marcas[k])) celdas['D' + f] = 'X';
    if (['NO', 'AMBOS'].includes(marcas[k])) celdas['E' + f] = 'X';
  });
  return { nombre, celdas };
}
const textos = (id) => sec(id).items.map(i => i.texto);

test('una pestaña se asigna a su sección y cada renglón a su punto', () => {
  const s = sec('S37'); // 6 puntos
  const g = G.guiaDesdeHojas([hoja('AUTOPROTECCION', textos('S37'), ['SI', 'NO', '', 'AMBOS', 'SI', ''])], catalogo);
  assert.equal(g.sugerencias[s.items[0].id], 'SI');
  assert.equal(g.sugerencias[s.items[1].id], 'NO');
  assert.equal(g.sugerencias[s.items[2].id], 'VACIO');
  assert.equal(g.sugerencias[s.items[3].id], 'AMBOS');
  assert.deepEqual([g.si, g.no, g.ambos, g.vacios], [2, 1, 1, 2]);
  assert.equal(g.sinDato.length, catalogo.totalPuntos - 6);
});

test('los textos se comparan sin acentos ni signos', () => {
  const t = textos('S28').map(x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,]/g, '').toLowerCase());
  const g = G.guiaDesdeHojas([hoja('MINUTA', t, t.map(() => 'SI'))], catalogo);
  assert.equal(g.si, sec('S28').items.length);
});

test('dos secciones con los mismos textos (turnos) no se encima una sobre otra', () => {
  const g = G.guiaDesdeHojas([
    hoja('MAT', textos('S09'), textos('S09').map(() => 'SI')),
    hoja('VES', textos('S10'), textos('S10').map(() => 'NO'))], catalogo);
  assert.equal(g.si, 8); assert.equal(g.no, 8);
  assert.ok(sec('S09').items.every(i => g.sugerencias[i.id] === 'SI'));
  assert.ok(sec('S10').items.every(i => g.sugerencias[i.id] === 'NO'));
});

test('pestaña que no se parece a ninguna sección: no se usa y se avisa', () => {
  const g = G.guiaDesdeHojas([hoja('CARTA 2', ['NOMBRE Y FIRMA', 'OTRA COSA DISTINTA'], ['SI', 'SI'])], catalogo);
  assert.equal(g.si, 0);
  assert.deepEqual(g.hojasSinUsar, ['CARTA 2']);
});

test('la Hoja1 (lista maestra) vacía no convierte todo en «No aplica»', () => {
  const todos = catalogo.secciones.flatMap(s => s.items.map(i => i.texto));
  const g = G.guiaDesdeHojas([hoja('Hoja1', todos, [])], catalogo);
  assert.equal(g.vacios, 0);
  assert.match(G.problemaGuia(g), /No encontré/);
});

test('la Hoja1 con marcas sí se usa, punto por punto', () => {
  const todos = catalogo.secciones.flatMap(s => s.items.map(i => i.texto));
  const g = G.guiaDesdeHojas([hoja('Hoja1', todos, todos.map((_, k) => (k % 2 ? 'SI' : 'NO')))], catalogo);
  assert.equal(g.si + g.no, catalogo.totalPuntos);
});

test('Excel casi sin marcas: no se usa', () => {
  const t = textos('S38'); // 49 puntos, 2 marcados
  const g = G.guiaDesdeHojas([hoja('PCO', t, t.map((_, k) => (k < 2 ? 'SI' : '')))], catalogo);
  assert.match(G.problemaGuia(g), /casi no tiene marcas/);
  const t2 = G.guiaDesdeHojas([hoja('PCO', t, t.map((_, k) => (k < 30 ? 'SI' : '')))], catalogo);
  assert.equal(G.problemaGuia(t2), null);
});

test('«No aplica» solo en vacíos que el evaluador no ha contestado', () => {
  const s = sec('S37');
  const g = G.guiaDesdeHojas([hoja('AUTOPROTECCION', textos('S37'), ['', '', '', 'SI', 'SI', 'SI'])], catalogo);
  const puntos = { [s.items[0].id]: { humano: { valor: 'SI' } } };
  assert.deepEqual(G.puntosNoAplica(g, puntos), [s.items[1].id, s.items[2].id]);
});

test('renglón sin número o sin texto se ignora', () => {
  const h = hoja('AUTOPROTECCION', textos('S37'), textos('S37').map(() => 'SI'));
  delete h.celdas.A3;           // primer renglón sin número
  const g = G.guiaDesdeHojas([h], catalogo);
  assert.equal(g.si, 5);
});
