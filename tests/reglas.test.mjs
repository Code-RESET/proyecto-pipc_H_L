import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, addDoc, collection, deleteDoc, writeBatch } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-pipc', firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'usuarios/rev1'), { rol: 'revisor' });
  await setDoc(doc(db, 'usuarios/rev2'), { rol: 'revisor' });
  await setDoc(doc(db, 'usuarios/nada'), { rol: 'visitante' });
  await setDoc(doc(db, 'revisiones/abierta'), { revisorUid: 'rev1', estado: 'borrador', unidad: { nombreCompleto: 'X' }, resumen: {}, fecha: 'f' });
  await setDoc(doc(db, 'revisiones/cerrada'), { revisorUid: 'rev1', estado: 'cerrada', unidad: { nombreCompleto: 'X' }, resumen: {}, fecha: 'f' });
});
const rev1 = env.authenticatedContext('rev1').firestore();
const sinRol = env.authenticatedContext('nada').firestore();
const sinCuenta = env.authenticatedContext('fantasma').firestore();
const anon = env.unauthenticatedContext().firestore();
const punto = (uid, valor = 'SI') => ({ humano: { valor, observacion: '', uid, fecha: 'f' } });
let ok = 0, mal = 0;
async function t(nombre, p) { try { await p; ok++; console.log('✓', nombre); } catch (e) { mal++; console.log('✗', nombre, e.message); } }

await t('revisor lee revisiones', assertSucceeds(getDoc(doc(rev1, 'revisiones/abierta'))));
await t('usuario sin rol NO lee revisiones', assertFails(getDoc(doc(sinRol, 'revisiones/abierta'))));
await t('usuario sin documento NO lee revisiones', assertFails(getDoc(doc(sinCuenta, 'revisiones/abierta'))));
await t('anónimo NO lee revisiones', assertFails(getDoc(doc(anon, 'revisiones/abierta'))));
await t('revisor lee su usuario', assertSucceeds(getDoc(doc(rev1, 'usuarios/rev1'))));
await t('revisor NO lee otro usuario', assertFails(getDoc(doc(rev1, 'usuarios/rev2'))));
await t('revisor NO se da rol admin', assertFails(setDoc(doc(rev1, 'usuarios/rev1'), { rol: 'admin' })));
await t('crear revisión a su nombre', assertSucceeds(addDoc(collection(rev1, 'revisiones'), { revisorUid: 'rev1', estado: 'borrador' })));
await t('NO crear revisión a nombre de otro', assertFails(addDoc(collection(rev1, 'revisiones'), { revisorUid: 'rev2', estado: 'borrador' })));
await t('NO crear revisión ya cerrada', assertFails(addDoc(collection(rev1, 'revisiones'), { revisorUid: 'rev1', estado: 'cerrada' })));
await t('guardar punto + resumen en lote', assertSucceeds((() => { const b = writeBatch(rev1);
  b.set(doc(rev1, 'revisiones/abierta/puntos/S01.01'), punto('rev1')); b.update(doc(rev1, 'revisiones/abierta'), { resumen: { si: 1 }, actualizado: 'f' }); return b.commit(); })()));
await t('NO cambiar la unidad', assertFails(updateDoc(doc(rev1, 'revisiones/abierta'), { unidad: { nombreCompleto: 'Y' } })));
await t('NO cambiar el revisor', assertFails(updateDoc(doc(rev1, 'revisiones/abierta'), { revisorUid: 'rev2' })));
await t('NO punto con valor inválido', assertFails(setDoc(doc(rev1, 'revisiones/abierta/puntos/S01.02'), punto('rev1', 'TAL VEZ'))));
await t('NO punto a nombre de otro', assertFails(setDoc(doc(rev1, 'revisiones/abierta/puntos/S01.02'), punto('rev2'))));
await t('NO observación de más de 500', assertFails(setDoc(doc(rev1, 'revisiones/abierta/puntos/S01.02'), { humano: { valor: 'SI', observacion: 'x'.repeat(501), uid: 'rev1', fecha: 'f' } })));
await t('NO borrar revisión', assertFails(deleteDoc(doc(rev1, 'revisiones/abierta'))));
await t('NO editar punto de revisión cerrada', assertFails(setDoc(doc(rev1, 'revisiones/cerrada/puntos/S01.01'), punto('rev1'))));
await t('NO reabrir revisión cerrada', assertFails(updateDoc(doc(rev1, 'revisiones/cerrada'), { estado: 'borrador' })));
await t('NO cambiar resumen de revisión cerrada', assertFails(updateDoc(doc(rev1, 'revisiones/cerrada'), { resumen: {} })));
await t('cerrar revisión abierta', assertSucceeds(updateDoc(doc(rev1, 'revisiones/abierta'), { estado: 'cerrada', cerradaPor: 'rev1', cerradaFecha: 'f' })));
await t('registrar error con sesión', assertSucceeds(addDoc(collection(sinRol, 'errores'), { uid: 'nada', mensaje: 'x' })));
await t('NO registrar error sin sesión', assertFails(addDoc(collection(anon, 'errores'), { uid: 'x', mensaje: 'x' })));
await t('NO leer errores', assertFails(getDoc(doc(rev1, 'errores/a'))));
console.log(`\n${ok} pasaron, ${mal} fallaron`);
await env.cleanup(); process.exit(mal ? 1 : 0);
