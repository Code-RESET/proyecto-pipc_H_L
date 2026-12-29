import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, addDoc, collection, deleteDoc, writeBatch, FieldPath, deleteField } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-pipc', firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  await setDoc(doc(db, 'usuarios/rev1'), { rol: 'evaluador' });
  await setDoc(doc(db, 'usuarios/rev2'), { rol: 'evaluador' });
  await setDoc(doc(db, 'usuarios/nada'), { rol: 'visitante' });
  await setDoc(doc(db, 'usuarios/jefe'), { rol: 'admin' });
  for (const [id, uid, estado] of [['borrar1', 'rev1', 'borrador'], ['borrar2', 'rev1', 'cerrada'], ['borrar3', 'rev2', 'borrador']]) {
    await setDoc(doc(db, 'evaluaciones/' + id), { evaluadorUid: uid, estado, unidad: { nombreCompleto: 'X' }, resumen: { avance: 0, cumplimiento: 0 }, fecha: 'f' });
    for (let i = 1; i <= 462; i++) await setDoc(doc(db, `evaluaciones/${id}/puntos/P${i}`), { humano: { valor: 'SI', observacion: '', uid, fecha: 'f' } });
  }
  await setDoc(doc(db, 'evaluaciones/abierta'), { evaluadorUid: 'rev1', estado: 'borrador', unidad: { nombreCompleto: 'X' }, resumen: { avance: 0, cumplimiento: 0 }, fecha: 'f' });
  for (const id of ['aceptar', 'cerrada']) await setDoc(doc(db, 'evaluaciones/' + id), { evaluadorUid: 'rev1', estado: 'cerrada', unidad: { nombreCompleto: 'X' }, resumen: { avance: 0, cumplimiento: 0 }, fecha: 'f' });
});
const rev1 = env.authenticatedContext('rev1').firestore();
const rev2 = env.authenticatedContext('rev2').firestore();
const jefe = env.authenticatedContext('jefe').firestore();
const sinRol = env.authenticatedContext('nada').firestore();
const sinCuenta = env.authenticatedContext('fantasma').firestore();
const anon = env.unauthenticatedContext().firestore();
// Evaluación nueva tal como la crea la app
const nueva = (uid, extra = {}) => ({ unidad: { tipo: 'UMF', nombreCompleto: 'UMF 1', clavePresupuestal: '', municipio: 'Torreón', estado: 'Coahuila', turnos: ['MATUTINO'] },
  catalogoVersion: '2027', evaluadorUid: uid, evaluadorCorreo: uid + '@x.mx', fecha: 'f', actualizado: 'f', estado: 'borrador',
  resumen: { avance: 0, cumplimiento: 0, si: 0, no: 0, na: 0 }, ...extra });
const punto = (uid, valor = 'SI') => ({ humano: { valor, observacion: '', uid, fecha: 'f' } });
let ok = 0, mal = 0;
async function t(nombre, p) { try { await p; ok++; console.log('✓', nombre); } catch (e) { mal++; console.log('✗', nombre, e.message); } }

await t('evaluador lee evaluaciones', assertSucceeds(getDoc(doc(rev1, 'evaluaciones/abierta'))));
await t('usuario sin rol NO lee evaluaciones', assertFails(getDoc(doc(sinRol, 'evaluaciones/abierta'))));
await t('usuario sin documento NO lee evaluaciones', assertFails(getDoc(doc(sinCuenta, 'evaluaciones/abierta'))));
await t('anónimo NO lee evaluaciones', assertFails(getDoc(doc(anon, 'evaluaciones/abierta'))));
await t('evaluador lee su usuario', assertSucceeds(getDoc(doc(rev1, 'usuarios/rev1'))));
await t('evaluador NO lee otro usuario', assertFails(getDoc(doc(rev1, 'usuarios/rev2'))));
await t('evaluador NO se da rol admin', assertFails(setDoc(doc(rev1, 'usuarios/rev1'), { rol: 'admin' })));
await t('crear evaluación a su nombre', assertSucceeds(addDoc(collection(rev1, 'evaluaciones'), nueva('rev1'))));
await t('NO crear evaluación a nombre de otro', assertFails(addDoc(collection(rev1, 'evaluaciones'), nueva('rev2'))));
await t('NO crear evaluación ya cerrada', assertFails(addDoc(collection(rev1, 'evaluaciones'), nueva('rev1', { estado: 'cerrada' }))));
await t('guardar punto + resumen en lote', assertSucceeds((() => { const b = writeBatch(rev1);
  b.set(doc(rev1, 'evaluaciones/abierta/puntos/S01.01'), punto('rev1')); b.update(doc(rev1, 'evaluaciones/abierta'), { resumen: { si: 1, avance: 0.22, cumplimiento: 100 }, actualizado: 'f' }); return b.commit(); })()));
await t('NO cambiar la unidad', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { unidad: { nombreCompleto: 'Y' } })));
await t('NO cambiar el evaluador', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { evaluadorUid: 'rev2' })));
await t('punto «No aplica» (NA)', assertSucceeds(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/S01.03'), punto('rev1', 'NA'))));
await t('NO punto con valor inválido', assertFails(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/S01.02'), punto('rev1', 'TAL VEZ'))));
await t('NO punto a nombre de otro', assertFails(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/S01.02'), punto('rev2'))));
// v0.13.1: la app manda solo el campo que cambió (merge). Lo demás se conserva.
const parte = (db, id, humano) => setDoc(doc(db, 'evaluaciones/abierta/puntos/' + id), { humano: { uid: 'rev1', fecha: 'f', ...humano } }, { merge: true });
const leido = async (id) => (await getDoc(doc(rev1, 'evaluaciones/abierta/puntos/' + id))).data().humano;
await t('primer cambio con solo el valor', assertSucceeds(parte(rev1, 'S01.07', { valor: 'SI' })));
await t('la observación no borra el valor', (async () => { await parte(rev1, 'S01.07', { observacion: 'falta sello' }); const h = await leido('S01.07'); if (h.valor !== 'SI' || h.observacion !== 'falta sello') throw new Error(JSON.stringify(h)); })());
await t('el valor no borra la observación', (async () => { await parte(rev1, 'S01.07', { valor: 'NO' }); const h = await leido('S01.07'); if (h.valor !== 'NO' || h.observacion !== 'falta sello') throw new Error(JSON.stringify(h)); })());
await t('primer cambio con solo la observación', assertSucceeds(parte(rev1, 'S02.01', { observacion: 'sin foto' })));
await t('NO parte con valor inválido', assertFails(parte(rev1, 'S01.07', { valor: 'TAL VEZ' })));
await t('NO parte a nombre de otro', assertFails(parte(rev1, 'S01.07', { valor: 'SI', uid: 'rev2' })));
await t('NO observación de más de 500', assertFails(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/S01.02'), { humano: { valor: 'SI', observacion: 'x'.repeat(501), uid: 'rev1', fecha: 'f' } })));
// Borrado: evaluación + sus 462 puntos en un solo lote (como lo hace la app)
const borrarLote = (db, id) => { const b = writeBatch(db);
  for (let i = 1; i <= 462; i++) b.delete(doc(db, `evaluaciones/${id}/puntos/P${i}`)); b.delete(doc(db, 'evaluaciones/' + id)); return b.commit(); };
await t('NO borrar evaluación de otro evaluador', assertFails(borrarLote(rev1, 'borrar3')));
await t('NO borrar evaluación cerrada siendo evaluador', assertFails(borrarLote(rev1, 'borrar2')));
await t('NO borrar sin rol', assertFails(borrarLote(sinRol, 'borrar1')));
await t('NO borrar puntos sueltos de otro', assertFails(deleteDoc(doc(rev1, 'evaluaciones/borrar3/puntos/P1'))));
await t('evaluador borra SU evaluación en curso con 462 puntos', assertSucceeds(borrarLote(rev1, 'borrar1')));
await t('admin borra evaluación cerrada con 462 puntos', assertSucceeds(borrarLote(jefe, 'borrar2')));
await t('guardar calificación (cédula) en evaluación abierta', assertSucceeds(updateDoc(doc(rev1, 'evaluaciones/abierta'), { cedula: { P: 'C', CC: 'N' }, autorizacionLocal: { aplica: false, cumple: null }, calificacion: { porcentaje: 3 }, actualizado: 'f' })));
await t('NO cédula con más de 200 respuestas', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { cedula: Object.fromEntries(Array.from({ length: 201 }, (_, i) => ['i' + i, 'C'])) })));
await t('NO calificación en evaluación cerrada', assertFails(updateDoc(doc(rev1, 'evaluaciones/cerrada'), { calificacion: { porcentaje: 99 } })));
await t('NO editar punto de evaluación cerrada', assertFails(setDoc(doc(rev1, 'evaluaciones/cerrada/puntos/S01.01'), punto('rev1'))));
await t('NO reabrir evaluación cerrada', assertFails(updateDoc(doc(rev1, 'evaluaciones/cerrada'), { estado: 'borrador' })));
await t('NO cambiar resumen de evaluación cerrada', assertFails(updateDoc(doc(rev1, 'evaluaciones/cerrada'), { resumen: { avance: 0, cumplimiento: 0 } })));
// v0.9.0: dueño, forma de los datos y tamaños (hallazgos A1, A2, B2, B3 de la auditoría)
await t('NO punto en evaluación de otro evaluador', assertFails(setDoc(doc(rev2, 'evaluaciones/abierta/puntos/S01.04'), punto('rev2'))));
await t('admin SÍ guarda punto en evaluación de otro', assertSucceeds(setDoc(doc(jefe, 'evaluaciones/abierta/puntos/S01.05'), punto('jefe'))));
await t('NO punto con id inventado', assertFails(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/BASURA'), punto('rev1'))));
await t('NO punto con campos extra', assertFails(setDoc(doc(rev1, 'evaluaciones/abierta/puntos/S01.06'), { humano: { valor: 'SI', observacion: '', uid: 'rev1', fecha: 'f', extra: 'x' } })));
await t('NO resumen/calificación de otro evaluador', assertFails(updateDoc(doc(rev2, 'evaluaciones/abierta'), { resumen: { avance: 1, cumplimiento: 1 } })));
await t('NO resumen con texto', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { resumen: { avance: 'hola', cumplimiento: 0 } })));
await t('NO calificación con texto', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacion: { porcentaje: 'x' } })));
await t('NO cédula con valores inválidos', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { cedula: { P: 'TAL VEZ' } })));
await t('NO cerrar evaluación de otro', assertFails(updateDoc(doc(rev2, 'evaluaciones/abierta'), { estado: 'cerrada', cerradaPor: 'rev2', cerradaFecha: 'f' })));
await t('NO cerrar a nombre de otro', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { estado: 'cerrada', cerradaPor: 'rev2', cerradaFecha: 'f' })));
await t('NO crear con calificación o campos extra', assertFails(addDoc(collection(rev1, 'evaluaciones'), nueva('rev1', { calificacion: { porcentaje: 99.99 } }))));
await t('NO crear sin unidad', assertFails(addDoc(collection(rev1, 'evaluaciones'), { evaluadorUid: 'rev1', estado: 'borrador', fecha: 'f', resumen: { avance: 0, cumplimiento: 0 } })));
await t('NO crear sin resumen', assertFails(addDoc(collection(rev1, 'evaluaciones'), (({ resumen, ...x }) => x)(nueva('rev1')))));
await t('NO crear con nombre de 151 letras', assertFails(addDoc(collection(rev1, 'evaluaciones'), nueva('rev1', { unidad: { nombreCompleto: 'x'.repeat(151) } }))));
await t('NO error con stack enorme', assertFails(addDoc(collection(sinRol, 'errores'), { uid: 'nada', mensaje: 'x', stack: 'y'.repeat(900000) })));
await t('NO error con campos extra', assertFails(addDoc(collection(sinRol, 'errores'), { uid: 'nada', mensaje: 'x', foo: 1 })));
// v0.12.0: calificación automática y visto bueno del jefe
const auto = (uid, extra = {}) => ({ porcentaje: 45.2, minimo: 45.2, maximo: 62.4, estatus: 'Crítico', respuestas: { P: 'C', CC: 'N' },
  detalle: { P: { v: 'C', m: 'Portada' } }, porRevisar: ['5.1'], archivos: 1, version: 'x', fecha: 'f', uid, ...extra });
const dict = (uid, extra = {}) => ({ resultado: 'aceptada', porcentaje: 91.5, comentario: '', porUid: uid, porCorreo: 'j@x.mx', fecha: 'f', ...extra });
await t('dueño guarda calificación automática', assertSucceeds(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1'), actualizado: 'f' })));
await t('NO calificación automática a nombre de otro', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev2') })));
await t('NO calificación automática con respuesta inválida', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1', { respuestas: { P: 'QUIZA' } }) })));
await t('NO calificación automática con campos extra', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1', { texto: 'todo el PIPC' }) })));
await t('NO calificación automática de otro evaluador', assertFails(updateDoc(doc(rev2, 'evaluaciones/abierta'), { calificacionAuto: auto('rev2') })));
await t('NO dictamen en evaluación abierta (ni el jefe)', assertFails(updateDoc(doc(jefe, 'evaluaciones/abierta'), { dictamen: dict('jefe') })));
await t('NO calificación automática en evaluación cerrada', assertFails(updateDoc(doc(rev1, 'evaluaciones/cerrada'), { calificacionAuto: auto('rev1') })));
await t('NO dictamen del evaluador dueño', assertFails(updateDoc(doc(rev1, 'evaluaciones/cerrada'), { dictamen: dict('rev1') })));
await t('jefe acepta evaluación cerrada', assertSucceeds(updateDoc(doc(jefe, 'evaluaciones/aceptar'), { dictamen: dict('jefe'), actualizado: 'f' })));
// v0.13.1: aceptada es definitiva. Si se pudiera rechazar, bastaba eso para reabrirla
await t('NO rechazar una ya aceptada', assertFails(updateDoc(doc(jefe, 'evaluaciones/aceptar'), { dictamen: dict('jefe', { resultado: 'rechazada', comentario: 'me equivoqué' }) })));
await t('NO volver a aceptar con otro porcentaje', assertFails(updateDoc(doc(jefe, 'evaluaciones/aceptar'), { dictamen: dict('jefe', { porcentaje: 99 }) })));
await t('NO dictamen a nombre de otro', assertFails(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('rev1') })));
await t('NO rechazo sin comentario', assertFails(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe', { resultado: 'rechazada' }) })));
await t('jefe rechaza con comentario', assertSucceeds(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe', { resultado: 'rechazada', comentario: 'Faltan directorios' }) })));
await t('NO dictamen con resultado inventado', assertFails(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe', { resultado: 'quizá' }) })));
await t('NO jefe cambia la cédula junto con el dictamen', assertFails(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe'), cedula: { P: 'C' } })));
await t('NO jefe reabre con el dictamen', assertFails(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe'), estado: 'borrador' })));
// v0.13.0: tipos, tamaños y cierre con cédula
await t('NO automática con texto largo en estatus', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1', { estatus: 'x'.repeat(5000) }) })));
await t('NO automática con máximo de texto', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1', { maximo: 'cien' }) })));
await t('NO automática con lista enorme', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacionAuto: auto('rev1', { porRevisar: Array.from({ length: 201 }, (_, i) => 'x' + i) }) })));
await t('NO calificación con campos extra', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { calificacion: { porcentaje: 3, nota: 'texto del PIPC' } })));
await t('NO autorización con texto', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { autorizacionLocal: { aplica: true, cumple: 'sí' } })));
await t('NO autorización con campos extra', assertFails(updateDoc(doc(rev1, 'evaluaciones/abierta'), { autorizacionLocal: { aplica: true, cumple: null, x: 'y' } })));
await t('guardar UN indicador con puntos en el número, como lo hace la app', assertSucceeds(updateDoc(doc(rev1, 'evaluaciones/abierta'), 'actualizado', 'f', new FieldPath('cedula', '7.2.1.1'), 'NA',
  'calificacion', { porcentaje: 3, resultado: 'No cumple', estatus: 'Crítico', bloqueado: false, completa: false, version: '2027' }, 'autorizacionLocal', { aplica: true, cumple: null })));
await t('los demás indicadores siguen ahí', getDoc(doc(rev1, 'evaluaciones/abierta')).then(s => { const c = s.data().cedula; if (c.P !== 'C' || c['7.2.1.1'] !== 'NA') throw new Error(JSON.stringify(c)); }));
await t('quitar UN indicador', assertSucceeds(updateDoc(doc(rev1, 'evaluaciones/abierta'), new FieldPath('cedula', '7.2.1.1'), deleteField())));
await t('NO cerrar sin cédula contestada', assertFails(updateDoc(doc(jefe, 'evaluaciones/borrar3'), { estado: 'cerrada', cerradaPor: 'jefe', cerradaFecha: 'f' })));
await t('jefe rechaza una cerrada sin calificar', assertSucceeds(updateDoc(doc(jefe, 'evaluaciones/cerrada'), { dictamen: dict('jefe', { resultado: 'rechazada', porcentaje: 0, comentario: 'Se cerró sin cédula' }) })));
// v0.13.0: el jefe reabre una rechazada (aquí «cerrada» tiene dictamen rechazada)
const actual = (await getDoc(doc(jefe, 'evaluaciones/cerrada'))).data().dictamen;
const reabrir = (uid, reg = {}, extra = {}) => ({ estado: 'borrador', actualizado: 'f', dictamen: deleteField(), cerradaPor: deleteField(), cerradaFecha: deleteField(),
  reaperturas: [{ porUid: uid, porCorreo: 'j@x.mx', fecha: 'f', dictamen: actual, ...reg }], ...extra });
const refCerrada = (db) => doc(db, 'evaluaciones/cerrada');
await t('NO reabre el evaluador dueño', assertFails(updateDoc(refCerrada(rev1), reabrir('rev1'))));
await t('NO reabrir sin registro', assertFails(updateDoc(refCerrada(jefe), { estado: 'borrador', dictamen: deleteField() })));
await t('NO reabrir a nombre de otro', assertFails(updateDoc(refCerrada(jefe), reabrir('rev1'))));
await t('NO reabrir cambiando el rechazo', assertFails(updateDoc(refCerrada(jefe), reabrir('jefe', { dictamen: { ...actual, comentario: 'otro motivo' } }))));
await t('NO reabrir cambiando la cédula', assertFails(updateDoc(refCerrada(jefe), reabrir('jefe', {}, { cedula: { P: 'C' } }))));
await t('jefe reabre una rechazada', assertSucceeds(updateDoc(refCerrada(jefe), reabrir('jefe'))));
await t('el dueño ya puede corregirla', assertSucceeds(updateDoc(refCerrada(rev1), { cedula: { P: 'C' }, actualizado: 'f' })));
await t('NO borra el dueño una reabierta (guarda el rechazo)', assertFails(deleteDoc(refCerrada(rev1))));
await t('NO cambia el dueño el historial', assertFails(updateDoc(refCerrada(rev1), { reaperturas: [] })));
await t('se vuelve a cerrar', assertSucceeds(updateDoc(refCerrada(rev1), { estado: 'cerrada', cerradaPor: 'rev1', cerradaFecha: 'f' })));
await t('NO reabrir sin dictamen', assertFails(updateDoc(refCerrada(jefe), reabrir('jefe'))));
await t('segundo rechazo', assertSucceeds(updateDoc(refCerrada(jefe), { dictamen: dict('jefe', { resultado: 'rechazada', comentario: 'Sigue incompleta' }) })));
const historial = (await getDoc(refCerrada(jefe))).data();
await t('NO reabrir borrando el historial', assertFails(updateDoc(refCerrada(jefe), reabrir('jefe', { dictamen: historial.dictamen }))));
await t('segunda reapertura conserva la primera', assertSucceeds(updateDoc(refCerrada(jefe), reabrir('jefe', {}, { reaperturas: [...historial.reaperturas, { porUid: 'jefe', porCorreo: '', fecha: 'f2', dictamen: historial.dictamen }] }))));
await t('se cierra y se acepta', (async () => { await updateDoc(refCerrada(rev1), { estado: 'cerrada', cerradaPor: 'rev1', cerradaFecha: 'f' }); await updateDoc(refCerrada(jefe), { dictamen: dict('jefe') }); })());
await t('NO reabrir una aceptada', assertFails(updateDoc(refCerrada(jefe), reabrir('jefe', {}, { reaperturas: [...historial.reaperturas, historial.reaperturas[0], historial.reaperturas[0]] }))));
await t('cerrar evaluación abierta', assertSucceeds(updateDoc(doc(rev1, 'evaluaciones/abierta'), { estado: 'cerrada', cerradaPor: 'rev1', cerradaFecha: 'f' })));
await t('registrar error con sesión', assertSucceeds(addDoc(collection(sinRol, 'errores'), { uid: 'nada', mensaje: 'x', stack: '', url: 'u', version: '0.9.0', fecha: 'f' })));
await t('NO registrar error sin sesión', assertFails(addDoc(collection(anon, 'errores'), { uid: 'x', mensaje: 'x' })));
await t('NO leer errores', assertFails(getDoc(doc(rev1, 'errores/a'))));
console.log(`\n${ok} pasaron, ${mal} fallaron`);
await env.cleanup(); process.exit(mal ? 1 : 0);
