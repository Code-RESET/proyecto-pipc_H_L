// Pruebas de la calificación automática (sin IA). Textos inventados: no hay datos de ninguna unidad real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocalificar, paraGuardar, valores, lineas, marcasPlantilla, telefonos, personas, procesosCriticos } from '../autocalificacion.js';

const leer = (p) => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url)));
const reglas = leer('reglas-auto-2027.json'), cedula = leer('cedula-2027.json');
const ctx = { unidad: 'UMF 99', anio: 2027 };
const doc = (texto, nombre = 'PIPC.docx') => ({ nombre, texto });
const sin = new Set();

test('cada indicador de la cédula tiene resultado', () => {
  const r = autocalificar([doc('PROGRAMA INTERNO DE PROTECCION CIVIL 2027\nUMF 99')], reglas, cedula, ctx);
  const ids = cedula.grupos.flatMap(g => g.indicadores.map(i => i.id));
  assert.equal(Object.keys(r.detalle).length, ids.length);
  for (const id of ids) assert.ok(r.detalle[id], id);
  assert.ok(r.minimo <= r.maximo);
});

test('sin archivos con texto: todo por revisar, 0 %', () => {
  const r = autocalificar([], reglas, cedula, ctx);
  assert.equal(r.minimo, 0);
  assert.equal(Object.keys(r.respuestas).length, 0);
});

test('portada: año y número de unidad', () => {
  const bien = autocalificar([doc('PROGRAMA INTERNO DE PROTECCION CIVIL 2027\nUNIDAD DE MEDICINA FAMILIAR N° 99')], reglas, cedula, ctx);
  assert.equal(bien.detalle.P.valor, 'C');
  const viejo = autocalificar([doc('PROGRAMA INTERNO DE PROTECCION CIVIL 2026\nUNIDAD DE MEDICINA FAMILIAR N° 99')], reglas, cedula, ctx);
  assert.equal(viejo.detalle.P.valor, 'N');
  assert.match(viejo.detalle.P.motivo, /2027/);
});

test('las etiquetas y las instrucciones no cuentan como datos', () => {
  const ls = lineas('Cantidad:\nUbicación\nINDICAR LA UBICACIÓN DE LOS EXTINTORES\n12\nPasillo principal');
  assert.deepEqual(valores(ls, sin), ['12', 'PASILLO PRINCIPAL']);
});

test('texto de ejemplo sin adaptar se detecta', () => {
  const m = marcasPlantilla(lineas('EJEMPLO\nCiudad de México a 4 de enero\nLic. Mario Martínez García'), ctx);
  assert.ok(m.some(x => /EJEMPLO/.test(x)) && m.some(x => /Ciudad de México/.test(x)) && m.some(x => /Mario/.test(x)));
  assert.deepEqual(marcasPlantilla(lineas('Torreón, Coahuila a 4 de enero de 2027'), ctx), []);
});

test('teléfonos: los de la plantilla (911, SETIQ) no cuentan', () => {
  assert.equal(telefonos(['911', '800 00 21 400', '871 123 4567', 'EXT. 41234', 'jefe@imss.gob.mx']), 3);
});

test('personas: nombres con título o de 3 palabras; cargos no', () => {
  assert.equal(personas(['DR. JUAN PEREZ LOPEZ', 'ANA RUIZ SOTO', 'COORDINADOR DE BRIGADA', 'BRIGADA DE EVACUACION']), 2);
});

test('directorio vacío no cumple; lleno con teléfonos cumple', () => {
  const titulo = '3.1.2 DIRECTORIO DE LOS INTEGRANTES DE LA UNIDAD INTERNA DE PROTECCION CIVIL';
  const vacio = autocalificar([doc(`${titulo}\nNombre\nCargo\nTeléfono\n3.1.3 DIRECTORIO DE LOS INTEGRANTES DE LAS BRIGADAS`)], reglas, cedula, ctx);
  assert.equal(vacio.detalle['3.1.2'].valor, 'N');
  const gente = ['DR. JUAN PEREZ LOPEZ', 'LIC. ANA RUIZ SOTO', 'ING. LUIS MORA DIAZ', 'ENF. EVA LARA CRUZ', 'DRA. SARA VEGA LUNA']
    .map((n, i) => `${n}\n871 100 00${10 + i}`).join('\n');
  const lleno = autocalificar([doc(`${titulo}\nNombre\nTeléfono\n${gente}\n3.1.3 DIRECTORIO DE LOS INTEGRANTES DE LAS BRIGADAS`)], reglas, cedula, ctx);
  assert.equal(lleno.detalle['3.1.2'].valor, 'C', lleno.detalle['3.1.2'].motivo);
});

test('el índice no cuenta como apartado lleno', () => {
  const indice = 'INDICE\n3.1.2 DIRECTORIO DE LOS INTEGRANTES DE LA UNIDAD INTERNA DE PROTECCION CIVIL\n3.1.3 DIRECTORIO DE LOS INTEGRANTES DE LAS BRIGADAS\n';
  const r = autocalificar([doc(indice)], reglas, cedula, ctx);
  assert.equal(r.detalle['3.1.2'].valor, 'N');
});

test('fotos, papel y carpeta física quedan por revisar', () => {
  const r = autocalificar([doc('PROGRAMA INTERNO DE PROTECCION CIVIL 2027')], reglas, cedula, ctx);
  for (const id of ['5.1', '7.1.4', '11.2.7']) assert.equal(r.detalle[id].valor, null, id);
  assert.ok(r.porRevisar.includes('5.1'));
});

test('plan de continuidad: cuenta solo procesos críticos llenados', () => {
  const d = (t) => [{ ls: lineas(t) }];
  assert.equal(procesosCriticos(d('Función crítica 1:\nActividad (es) principal (es):')), 0);
  assert.equal(procesosCriticos(d('Función crítica 1: Consulta externa\nFunción crítica 2:\nFarmacia')), 2);
});

test('lo que se guarda no lleva texto del PIPC, solo motivos cortos', () => {
  const texto = 'PROGRAMA INTERNO DE PROTECCION CIVIL 2027\nUMF 99\n' + 'DATO PRIVADO '.repeat(50);
  const g = paraGuardar(autocalificar([doc(texto)], reglas, cedula, ctx), { uid: 'u1', archivos: 1 });
  assert.ok(!JSON.stringify(g).includes('DATO PRIVADO'));
  assert.deepEqual(Object.keys(g).sort(), ['archivos', 'conFirma', 'detalle', 'estatus', 'fecha', 'maximo', 'minimo', 'porRevisar', 'porcentaje', 'respuestas', 'resultado', 'uid', 'version'].sort());
  assert.ok(Object.values(g.respuestas).every(v => ['C', 'N', 'NA'].includes(v)));
  assert.ok(Object.keys(g.detalle).length <= 200);
});
