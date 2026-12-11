import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as K from '../calificacion.js';

const cedula = JSON.parse(readFileSync(new URL('../data/cedula-2027.json', import.meta.url)));
const todos = (v) => Object.fromEntries(cedula.grupos.flatMap(g => g.indicadores.map(i => [i.id, v])));

test('la cédula 2027 tiene 160 indicadores y suma 99.99', () => {
  const inds = cedula.grupos.flatMap(g => g.indicadores);
  assert.equal(inds.length, 160);
  assert.equal(new Set(inds.map(i => i.id)).size, 160);
  assert.equal(Math.round(inds.reduce((s, i) => s + i.peso, 0) * 100) / 100, 99.99);
});

test('todo cumple = 99.99 %, Cumple, Avanzado', () => {
  const r = K.calificar(cedula, todos('C'));
  assert.equal(r.porcentaje, 99.99); assert.equal(r.resultado, 'Cumple'); assert.equal(r.estatus, 'Avanzado'); assert.ok(r.completa);
});

test('nada contestado = 0 %', () => {
  const r = K.calificar(cedula, {});
  assert.equal(r.porcentaje, 0); assert.equal(r.contestados, 0); assert.ok(!r.completa);
});

test('«No aplica» suma solo en opcionales', () => {
  const r = todos('C'); r['6.9'] = 'NA';       // elevadores: opcional
  assert.equal(K.calificar(cedula, r).porcentaje, 99.99);
  r['CC'] = 'NA';                               // carta: obligatoria
  assert.equal(K.calificar(cedula, r).porcentaje, Math.round((99.99 - 9.2) * 100) / 100);
});

test('autorización local: si aplica y no cumple, total 0', () => {
  const r = K.calificar(cedula, todos('C'), { aplica: true, cumple: false });
  assert.equal(r.porcentaje, 0); assert.ok(r.bloqueado); assert.equal(r.sinBloqueo, 99.99);
  assert.equal(K.calificar(cedula, todos('C'), { aplica: true, cumple: true }).porcentaje, 99.99);
});

test('rangos 2027 y estatus regional en los límites', () => {
  assert.equal(K.resultado2027(89.99), 'Cumple parcialmente'); assert.equal(K.resultado2027(90), 'Cumple');
  assert.equal(K.resultado2027(69.99), 'No cumple'); assert.equal(K.resultado2027(70), 'Cumple parcialmente');
  assert.equal(K.estatusRegional(50.99), 'Crítico'); assert.equal(K.estatusRegional(70), 'Semicrítico');
  assert.equal(K.estatusRegional(90.99), 'Operable'); assert.equal(K.estatusRegional(91), 'Avanzado');
});

test('nivel por grupo: 7.2 cuenta «no aplica» como cumplido', () => {
  const r = todos('C'); r['7.2.1.1'] = 'NA'; r['4.1.1'] = 'N';
  const g = Object.fromEntries(K.calificar(cedula, r).grupos.map(x => [x.id, x]));
  assert.equal(g['7.2'].nivel, 100);
  assert.equal(g['4.1'].nivel, 87.5); assert.equal(g['4.1'].resultado, 'Cumple parcialmente');
});

test('mismo cálculo que la hoja oficial: cédula real 2026 de una UMF = 95.41 %', () => {
  const ej = JSON.parse(readFileSync(new URL('./archivos-prueba/cedula-2026-ejemplo.json', import.meta.url)));
  const ced = { grupos: [{ id: 'g', nombre: 'g', indicadores: ej.indicadores.map((x, i) => ({ id: 'i' + i, peso: x.peso, opcional: x.opcional })) }] };
  const resp = Object.fromEntries(ej.indicadores.map((x, i) => ['i' + i, x.valor]));
  const r = K.calificar(ced, resp, ej.autorizacionLocal);
  assert.equal(r.porcentaje, ej.esperado);
});
