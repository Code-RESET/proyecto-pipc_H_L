// Pruebas de la calificación automática (sin IA). Textos inventados: no hay datos de ninguna unidad real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autocalificar, paraGuardar, valores, lineas, marcasPlantilla, telefonos, personas, procesosCriticos,
  numeros, quitarNumeroDeLista, sinConsecutivos, titulos, totales, leerGuardada } from '../autocalificacion.js';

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

/* v0.13.0 · fallas de la auditoría del 28-dic-2026 */
const uno = (texto, id, extra = {}) => autocalificar([{ ...doc(texto), ...extra }], reglas, cedula, ctx).detalle[id];
const gente = 'LIC. JUAN PEREZ LOPEZ\nLIC. ANA RUIZ SOTO\nING. LUIS MORA DIAZ\nENF. EVA LARA CRUZ\nDRA. SARA VEGA LUNA';
const relleno = '\nTexto de relleno para que el archivo pase de cincuenta caracteres';

test('anexo reconocido por su nombre o elegido a mano, sin el título en el texto', () => {
  assert.equal(uno(gente + relleno, '1.2.2', { anexoId: 'B' }).valor, 'C');
  assert.equal(uno(gente + relleno, '1.2.2').valor, 'N');
  // Un PIPC completo no cuenta como un solo anexo
  assert.equal(uno(gente + relleno, '1.2.2', { anexoId: 'B', anexosEnTexto: { B: 1, C: 2, E: 3 } }).valor, 'N');
  // Un anexo que sirve a varios indicadores no da «Cumple» a todos: queda por revisar
  assert.equal(uno('Azotea\nPasillo norte\nCaseta' + relleno, '4.1.3', { anexoId: 'CROQUIS' }).valor, null);
});

test('la raya para firmar no es un espacio en blanco; un dato sin llenar sí', () => {
  const p = 'La unidad UMF 99 asume la responsabilidad del programa interno de protección civil.';
  const carta = `CARTA DE CORRESPONSABILIDAD\n${p}\n${p} Dos.\n${p} Tres.\n`;
  assert.equal(uno(carta + '______________________\nLIC. JUAN PEREZ LOPEZ', 'CC').valor, 'C');
  assert.equal(uno(carta + 'Nombre y firma: ____________', 'CC').valor, 'C');
  assert.equal(uno(carta + 'El inmueble ubicado en __________ de esta ciudad', 'CC').valor, 'N');
});

test('citar «Ciudad de México» es normal; el lugar y fecha del ejemplo no', () => {
  assert.deepEqual(marcasPlantilla(lineas('Decreto publicado en la Ciudad de México el 6 de junio de 2012'), ctx), []);
  assert.deepEqual(marcasPlantilla(lineas('Dado en la Ciudad de México, a los seis días del mes'), ctx), []);
  assert.equal(marcasPlantilla(lineas('Ciudad de México, a 4 de enero de 2027'), ctx).length, 1);
});

test('teléfonos escritos de varias formas', () => {
  for (const t of ['871 729 08 00', '(871) 729-0800', '871-729-08-00', '8717290800', '55 1234 5678', '52 871 123 4567']) assert.equal(telefonos([t]), 1, t);
  for (const t of ['12345678901', '99051234', '12/05/2027', '911']) assert.equal(telefonos([t]), 0, t);
});

test('directorio numerado a mano: son personas, no títulos', () => {
  const t = '3.1.2 DIRECTORIO DE LOS INTEGRANTES DE LA UNIDAD INTERNA DE PROTECCION CIVIL\n';
  const lista = ['JUAN PEREZ LOPEZ', 'ANA RUIZ SOTO', 'LUIS MORA DIAZ', 'EVA LARA CRUZ'].map((n, i) => `${i + 1}. ${n}\n(871) 729-08-0${i}`).join('\n');
  assert.equal(uno(t + lista + '\n3.1.3 DIRECTORIO DE LOS INTEGRANTES DE LAS BRIGADAS', '3.1.2').valor, 'C');
  assert.deepEqual(quitarNumeroDeLista(lineas('5. SENALIZACION\n6. MANTENIMIENTO PREVENTIVO ANUAL')), ['5. SENALIZACION', '6. MANTENIMIENTO PREVENTIVO ANUAL']);
});

test('cargos y áreas no son nombres; nombre y cargo en el mismo renglón sí', () => {
  assert.equal(personas(['JEFE DE ENFERMERIA', 'SALA DE ESPERA', 'DIRECTOR DE LA UNIDAD', 'LOS MIEMBROS DE LA BRIGADA']), 0);
  assert.equal(personas(['JUAN PEREZ LOPEZ JEFE DE ENFERMERIA', 'MARIA DE LA CRUZ SOTO']), 2);
});

test('portada con el título partido o el año en otro renglón', () => {
  assert.equal(uno('PROGRAMA INTERNO\nDE PROTECCIÓN CIVIL\n\nUNIDAD DE MEDICINA FAMILIAR N° 99\nTorreón, Coahuila\n2027', 'P').valor, 'C');
  assert.equal(uno('Este documento cita el Programa Interno de Protección Civil 2027 de la UMF 99 en un párrafo', 'P').valor, 'N');
  assert.equal(uno('PROGRAMA INTERNO DE PROTECCION CIVIL 2027\nUMF 99\n' + relleno, 'P', { anexoId: 'B' }).valor, null);
});

test('equipo: «no hay», ceros y pendientes no son equipo', () => {
  const eq = (...datos) => uno(`7.2.1.1. DETECTOR DE CALOR\nCantidad:\n${datos.join('\n')}\n7.2.9. OTRO TITULO${relleno}`, '7.2.1.1').valor;
  const opc = cedula.grupos.flatMap(g => g.indicadores).find(i => i.id === '7.2.1.1').opcional;
  for (const t of ['NO HAY', 'NO EXISTE', 'NINGUNO', 'SIN EQUIPO', 'NO CONTAMOS CON DETECTORES', 'N/A']) assert.equal(eq(t), opc ? 'NA' : 'N', t);
  assert.equal(eq('PENDIENTE DE COMPRA'), 'N');
  for (const t of ['00', '--', '4']) assert.notEqual(eq(t), 'C', t);
  assert.equal(eq('12', 'PASILLO PRINCIPAL', 'N/A'), 'C');
  assert.equal(eq('4', 'PASILLO PRINCIPAL'), 'C');
  assert.equal(eq('PASILLO PRINCIPAL', 'PENDIENTE DE COMPRA'), null);
});

test('curso y mantenimiento que no se hicieron no cumplen', () => {
  assert.equal(uno('No se ha impartido el curso de evacuación 2027\nLista de asistencia pendiente' + relleno, '9.2').valor, 'N');
  assert.equal(uno('Curso de evacuación, 5 de marzo de 2027\nLista de asistencia\nJUAN PEREZ LOPEZ\nANA RUIZ SOTO\nLUIS MORA DIAZ' + relleno, '9.2').valor, 'C');
  assert.equal(uno('Curso de evacuación, 5 de marzo de 2027\nLista de asistencia\nNombre\nFirma' + relleno, '9.2').valor, null);
  const prog = (l) => uno('6. MANTENIMIENTO PREVENTIVO\n' + ['Equipo uno', 'Equipo dos', 'Equipo tres', 'Equipo cuatro', 'Equipo cinco', 'Equipo seis', 'Equipo siete', l].join('\n'), '6.1').valor;
  assert.equal(prog('Instalación eléctrica: enero y julio'), 'C');
  assert.equal(prog('Instalación eléctrica: no se realizó'), 'N');
});

test('números dentro de un renglón de tabla (PDF)', () => {
  assert.equal(numeros(['1 AREA DE CAJAS 12 4 8']), 3);
  assert.equal(numeros(['TORREON A 5 DE ENERO DE 2027', 'EL ARTICULO 12 DE LA LEY SENALA QUE SON 3 LOS CASOS', '871 729 08 00']), 0);
  assert.equal(numeros(['12', '0', '45 M2'], { sinCeros: true }), 2);
});

test('lo guardado no lleva nombres de archivo ni texto del renglón del título', () => {
  const g = paraGuardar(autocalificar([doc('BRIGADISTAS JUAN PEREZ LOPEZ NSS 1234567890\nDirectorio de los integrantes de las brigadas ANA RUIZ' + relleno, 'Expediente de Juan Perez.docx')], reglas, cedula, ctx), { uid: 'u1', archivos: 1 });
  assert.doesNotMatch(JSON.stringify(g), /PEREZ|RUIZ|NSS|Expediente|\.docx/i);
});

test('autorización local sin contestar: mínimo 0, máximo como si la tuviera', () => {
  const r = { P: 'C', CC: 'C' };
  const falta = totales(cedula, r, { aplica: true, cumple: null });
  assert.equal(falta.minimo, 0); assert.equal(falta.maximo, 99.99); assert.equal(falta.sinBloqueo, 12.2); assert.ok(falta.faltaAutorizacion);
  assert.equal(totales(cedula, r, { aplica: true, cumple: false }).maximo, 0);
  assert.equal(totales(cedula, r, { aplica: true, cumple: true }).minimo, 12.2);
});

test('lo guardado se recalcula al mostrarlo: no se confía en los números', () => {
  const a = leerGuardada({ minimo: 99.99, maximo: 99.99, porcentaje: 99.99, estatus: 'Avanzado', respuestas: { P: 'N', X9: 'C', CC: 'QUIZA' }, detalle: { P: null, CC: { v: 'C', m: 5 } }, archivos: 30 }, cedula);
  assert.equal(a.minimo, 0); assert.equal(a.estatus, 'Crítico');
  assert.deepEqual(a.respuestas, { P: 'N' });
  assert.equal(a.detalle.CC.v, '?');
  assert.equal(leerGuardada(undefined, cedula), null);
});

/* ---------- v0.13.1: documentos completos (segunda revisión del 28-dic-2026) ---------- */
const GENTE = ['DR. JUAN PEREZ LOPEZ', 'LIC. ANA RUIZ SOTO', 'ING. LUIS MORA DIAZ', 'ENF. EVA LARA CRUZ', 'DRA. SARA VEGA LUNA'];
const calif = (texto, extra = {}, c = ctx) => autocalificar([{ ...doc(texto + relleno), ...extra }], reglas, cedula, c).detalle;
const valoresDe = (d, ids) => ids.map(i => d[i].valor);

test('las mismas personas en 4 apartados y el mismo conmutador para todos: sí son datos', () => {
  const dir = GENTE.map(g => g + '\n871 729 08 00').join('\n');
  const d = calif(['1.2.1 ACTA CONSTITUTIVA', '1.2.2 ORGANIGRAMA', '3.1.1 DIRECTORIO DEL CUERPO DE GOBIERNO', '3.1.2 DIRECTORIO DE LOS INTEGRANTES DE LA UNIDAD INTERNA'].map(t => t + '\n' + dir).join('\n') + '\n3.1.3 OTRO DIRECTORIO');
  assert.deepEqual(valoresDe(d, ['1.2.1', '1.2.2', '3.1.1', '3.1.2']), ['C', 'C', 'C', 'C']);
});

test('números de una cifra, una celda por renglón (Mosler, 8.1); el consecutivo de la tabla no cuenta', () => {
  const mosler = ['Sismo', 'Incendio', 'Fuga', 'Inundación'].map(r => [r, 3, 2, 4, 1, 2, 3].join('\n')).join('\n');
  assert.equal(calif('16. VALORACION DEL RIESGO MOSLER\n' + mosler)['16'].valor, 'C');
  assert.equal(calif('8.1. UNIDAD INTERNA DE PROTECCION CIVIL\nEquipo\nCantidad\nCasco\n5\nChaleco\n5\nSilbato\n6\nRadio\n2\n8.2. BRIGADISTAS')['8.1.'].valor, 'C');
  const vacia = 'N°\nMaterial\nCantidad\n' + Array.from({ length: 18 }, (_, i) => i + 1).join('\n\n');
  assert.equal(calif('4.3.1 CLASIFICACION DEL RIESGO DE INCENDIO\n' + vacia)['4.3.1'].valor, 'N');
  assert.deepEqual(sinConsecutivos(['8', '7', '5', '6', '4', 'X']), ['', '', '', '', '', 'X'], 'llamadas de una figura');
});

test('un renglón que empieza con número no corta el apartado', () => {
  const tabla = ['AREA DE CAJAS 120 0 4 80', 'ARCHIVO CLINICO 60 0 2 40', 'FARMACIA CENTRAL 85 5 12 300'].map((x, i) => `${i + 1} ${x}`).join('\n');
  assert.equal(calif('4.3.1 CLASIFICACION DEL RIESGO DE INCENDIO\n' + tabla + '\n4.3.2 METODO MESERI')['4.3.1'].valor, 'C');
  const d = calif('7.2.3.7 EXTINTORES DE PQS\n12 EXTINTORES DE 6 KG EN PASILLOS\n7.2.3.8 EXTINTORES DE CO2\n2 PIEZAS EN SITE\n7.2.3.9 EXTINTORES TIPO K\nCantidad:\nUbicación\n7.2.3.10 OTRO TIPO DE EXTINTOR');
  assert.deepEqual(valoresDe(d, ['7.2.3.7', '7.2.3.8', '7.2.3.9']), ['C', 'C', null], 'el opcional en blanco se revisa');
  assert.deepEqual(titulos(lineas('3. DIRECTORIOS\n6 PROGRAMA DE MANTENIMIENTO\n12 EXTINTORES DE 6 KG\n2.5 KG DE POLVO')).map(t => t.num), ['3', '6']);
});

test('formatos oficiales en blanco: ninguno da «Cumple»', () => {
  const mant = '6. MANTENIMIENTO PREVENTIVO Y CORRECTIVO 2027\n' + ['MANTENIMIENTO PREVENTIVO A INSTALACIÓN ELÉCTRICA', 'SISTEMA HIDRO-SANITARIO', 'EXTERIORES', 'EQUIPOS SUJETOS A PRESIÓN'].map(x => x + '\n1\n2\n00-00-00\nP\nR').join('\n');
  const cal = '2. CALENDARIO DE ACTIVIDADES 2027\nSesiones de trabajo\nDifusión\nSimulacros\nCapacitación\nENE\nFEB\nMAR';
  const org = '1.2.2 ORGANIGRAMA\nTitular del inmueble\nApoyo técnico operativo\nComité de seguridad interna\nGrupo de apoyo externo\nOperaciones y logística\nControl de fluidos energéticos';
  const gral = '3.2.1 INFORMACION GENERAL\nCalle\nNúmero exterior\nColonia\nMunicipio\nEstado\nCódigo postal\nSuperficie construida\nZona de Ubicación:\nRural\nCuentan con elevadores en el inmueble';
  const d = calif([org, cal, gral, mant, '9. CAPACITACION\nLISTA DE ASISTENCIA\nCurso de evacuación 2027\nNombre\nFirma'].join('\n'));
  for (const i of ['1.2.2', '2.1', '2.2', '2.3', '2.4', '3.2.1', '6.1', '6.2', '6.8', '6.12', '9.2']) assert.notEqual(d[i].valor, 'C', i + ': ' + d[i].motivo);
  assert.equal(d['1.2.2'].valor, 'N'); assert.equal(d['6.1'].valor, null, 'puede estar marcado con color: lo ve una persona');
});

test('mantenimiento, calendario y cursos llenados sí cumplen; «no se realizó» en la celda de al lado no', () => {
  const m = calif('6. MANTENIMIENTO PREVENTIVO\nInstalación eléctrica\nJefe de conservación\n15/03/2027\nInstalación hidrosanitaria\nNo se realizó\nExteriores\nX');
  assert.deepEqual(valoresDe(m, ['6.1', '6.8']), ['C', 'C']); assert.notEqual(m['6.2'].valor, 'C');
  const c = calif('2. CALENDARIO DE ACTIVIDADES 2027\nSesión ordinaria\n15 de enero\nDifusión del programa\nMarzo\nSimulacro de evacuación\n20-MAY-2027\nCapacitación a brigadas\nX');
  assert.deepEqual(valoresDe(c, ['2.1', '2.2', '2.3', '2.4']), ['C', 'C', 'C', 'C'], 'el año solo está en el título');
  assert.equal(calif('PROGRAMA ANUAL DE CAPACITACION 2027\nEvacuación\nAl concluir se integrará la lista de asistencia.')['9.2'].valor, 'N');
});

test('nombres como se escriben en la vida real', () => {
  for (const n of ['C. JUAN PEREZ LOPEZ', 'M.C. JUAN PEREZ LOPEZ', 'MA. ELENA RIOS SOTO', 'PEREZ LOPEZ, JUAN', 'DIRECTOR: JUAN PEREZ LOPEZ', 'JUAN PEREZ LOPEZ 871 729 0801', 'PRESIDENTE JUAN PEREZ LOPEZ', 'JEFE DE CONSERVACION LUIS MORA DIAZ'])
    assert.equal(personas([n]), 1, n);
  for (const n of ['APOYO TECNICO OPERATIVO', 'CONTROL DE FLUIDOS Y ENERGETICOS', 'TORREON COAHUILA MEXICO', 'BRIGADA DE PRIMEROS AUXILIOS', 'JEFE DE RECURSOS HUMANOS'])
    assert.equal(personas([n]), 0, n);
});

test('etiqueta con la unidad, cargo de Recursos Humanos y otros tipos de unidad', () => {
  assert.equal(calif('1.2.1 ACTA CONSTITUTIVA\nNombre de la unidad: UMF 23\n' + GENTE.join('\n'))['1.2.1'].valor, 'C');
  const acta = 'ACTA CONSTITUTIVA DE LA UNIDAD INTERNA\n' + GENTE[0] + '\nJefa de Recursos Humanos\n' + GENTE.slice(1).join('\n');
  assert.equal(calif(acta, { anexoId: 'B4' })['1.2.1'].valor, 'C');
  const plan = (u) => '12.1 PLAN DE ALERTAMIENTO\n' + Array.from({ length: 6 }, (_, i) => `Paso ${i} que debe seguir todo el personal de la ${u} en una emergencia.`).join('\n');
  for (const [escrito, unidad] of [['Unidad de Medicina Familiar 99', 'UMF 99'], ['HGZ/MF 99', 'HGZ/MF 99'], ['Tienda No. 5', 'Tienda 5'], ['Subdelegación Torreón', 'Subdelegación Torreón']])
    assert.equal(calif(plan(escrito), {}, { ...ctx, unidad })['12.1'].valor, 'C', unidad);
  assert.equal(calif(plan('unidad médica'), {}, { ...ctx, unidad: 'UMF 99' })['12.1'].valor, 'N');
});

test('equipo con cantidad y un pendiente: lo decide una persona; «sin observaciones» no es un «no hay»', () => {
  const eq = (l) => calif('7.2.3.7 EXTINTORES DE PQS\n' + l + '\n7.2.3.8 EXTINTORES DE CO2')['7.2.3.7'].valor;
  assert.equal(eq('4 en pasillo principal, recarga pendiente'), null);
  assert.equal(eq('Cantidad: 6 en pasillos. Pendiente de señalizar'), null);
  assert.equal(eq('PQS 6 KG en pasillo, no tiene observaciones'), 'C');
  assert.equal(eq('Pendiente de comprar 4'), 'N');
  assert.equal(eq('Cantidad: Ubicación: Características: Funciona: SI NO'), 'N');
});
