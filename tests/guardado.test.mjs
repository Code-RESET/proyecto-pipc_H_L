// Pruebas del guardado seguro (v0.13.0). «Base» de mentira: un objeto, con retraso y fallas a voluntad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearRastreador, crearColaCedula, esRechazo, diferencias, aplicar } from '../guardado.js';

const pausa = (ms) => new Promise(ok => setTimeout(ok, ms));
function montar({ ms = 5 } = {}) {
  const base = { a: { id: 'a', cedula: undefined } }, control = { falla: false, envios: [], avisos: 0 };
  const cola = crearColaCedula({
    async enviar(id, datos, cambios) {
      control.envios.push(cambios); await pausa(ms);
      if (control.falla) throw new Error('red caída');
      base[id] = { ...base[id], ...datos, cedula: aplicar(base[id].cedula, cambios) };
    },
    alFallar: () => control.avisos++
  });
  return { base, control, cola, leer: () => cola.leer('a', async () => { const x = structuredClone(base.a); await pausa(1); return x; }) };
}

test('diferencias y aplicar son inversas', () => {
  const a = { P: 'C', CC: 'N' }, b = { P: 'C', '1.1': 'NA' };
  assert.deepEqual(diferencias(a, b), { CC: null, '1.1': 'NA' });
  assert.deepEqual(aplicar(a, diferencias(a, b)), b);
  assert.deepEqual(diferencias(undefined, {}), {});
});

test('clics rápidos: todo llega y en orden', async () => {
  const { base, cola } = montar();
  cola.guardar('a', {}, { P: 'C' }); cola.guardar('a', {}, { CC: 'N' }); cola.guardar('a', {}, { P: null });
  assert.ok(await cola.asentar('a'));
  assert.deepEqual(base.a.cedula, { CC: 'N' });
});

test('salir y volver antes de que guarde: la lectura incluye lo que va en camino', async () => {
  const { base, cola, leer } = montar({ ms: 30 });
  cola.guardar('a', {}, { P: 'C' }); cola.guardar('a', { calificacion: 1 }, { CC: 'N' });
  const ev = await leer();
  assert.deepEqual(ev.cedula, { P: 'C', CC: 'N' }); assert.equal(ev.calificacion, 1);
  cola.guardar('a', {}, { '1.2.1': 'C' });
  await cola.asentar('a');
  assert.deepEqual(base.a.cedula, { P: 'C', CC: 'N', '1.2.1': 'C' });
});

test('si un guardado falla no se olvida: va con el siguiente cambio', async () => {
  const { base, control, cola } = montar();
  control.falla = true;
  assert.equal(await cola.guardar('a', {}, { CC: 'N' }), false);
  assert.equal(control.avisos, 1); assert.ok(cola.hayPendientes());
  control.falla = false;
  await cola.guardar('a', {}, { P: 'C' });
  assert.deepEqual(base.a.cedula, { CC: 'N', P: 'C' }); assert.ok(!cola.hayPendientes());
});

test('asentar reintenta; si sigue fallando dice que no', async () => {
  const { base, control, cola } = montar();
  control.falla = true; await cola.guardar('a', {}, { CC: 'N' });
  assert.equal(await cola.asentar('a'), false);
  control.falla = false;
  assert.equal(await cola.asentar('a'), true);
  assert.deepEqual(base.a.cedula, { CC: 'N' });
});

test('un cambio más nuevo gana aunque el viejo falle después', async () => {
  const { base, control, cola } = montar({ ms: 10 });
  control.falla = true;
  const p = cola.guardar('a', {}, { P: 'C' }); await pausa(2); cola.guardar('a', {}, { P: 'N' });
  await p; control.falla = false; await cola.asentar('a');
  assert.equal(base.a.cedula.P, 'N');
});

test('dos pantallas a la vez no se borran respuestas', async () => {
  const { base, cola } = montar();
  base.a.cedula = { P: 'C' };
  base.a.cedula['7.2.1.1'] = 'NA';       // otra pestaña
  await cola.guardar('a', {}, { CC: 'N' }); // esta solo manda lo suyo
  assert.deepEqual(base.a.cedula, { P: 'C', '7.2.1.1': 'NA', CC: 'N' });
});

test('rastreador: cuenta, espera y avisa si se acaba el tiempo', async () => {
  let cambios = 0; const r = crearRastreador(() => cambios++);
  r.seguir('a', pausa(20)); r.seguir('b', new Promise(() => {})); // «b» nunca responde: sin internet
  assert.equal(r.cuantos(), 2); assert.equal(r.cuantos('a'), 1);
  assert.equal(await r.esperar('a', 500), true);
  assert.equal(await r.esperar('b', 30), false);
  assert.ok(r.espera() >= 20); assert.ok(cambios >= 3);
  r.seguir('c', Promise.reject(new Error('x'))).catch(() => {});
  assert.equal(await r.esperar('c', 100), true);
});

test('lo que la base RECHAZA no se conserva ni se muestra: se avisa cuáles fueron', async () => {
  const base = { a: { id: 'a', estado: 'cerrada', cedula: { P: 'N' } } }, avisos = [];
  const cola = crearColaCedula({ enviar: async () => { throw Object.assign(new Error('Missing permissions'), { code: 'permission-denied' }); },
    alFallar: (err, x) => avisos.push(x) });
  assert.equal(await cola.guardar('a', { calificacion: 1 }, { P: 'C', CC: 'C' }), false);
  assert.deepEqual(avisos, [{ id: 'a', descartados: ['P', 'CC'] }]);
  assert.equal(cola.hayPendientes(), false);
  assert.deepEqual((await cola.leer('a', async () => base.a)).cedula, { P: 'N' });
  assert.equal(await cola.asentar('a'), false, 'quien quiera cerrar se entera de que algo se perdió');
  assert.equal(await cola.asentar('a'), true, 'y después ya puede seguir');
});

test('sin red el cambio se conserva, pero una evaluación cerrada se muestra como está en la base', async () => {
  const { control, cola } = montar();
  control.falla = true;
  await cola.guardar('a', {}, { P: 'C' });
  assert.equal(cola.cambiosPendientes('a'), 1);
  assert.deepEqual((await cola.leer('a', async () => ({ id: 'a', estado: 'cerrada', cedula: { P: 'N' } }))).cedula, { P: 'N' });
  assert.ok(esRechazo(new Error('La evaluación está cerrada.'))); assert.ok(!esRechazo(new Error('unavailable')));
});
