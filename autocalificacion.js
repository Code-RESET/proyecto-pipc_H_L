// Calificación AUTOMÁTICA preliminar de la Cédula 2027 (v0.12.0). Sin IA y sin internet.
//
// Idea (pedida por Angel, 20-dic-2026): se arrastran los archivos del PIPC, la app los lee y da la
// calificación sola; después el jefe la revisa y la acepta o la rechaza.
//
// Cómo decide, indicador por indicador (reglas en data/reglas-auto-2027.json):
//   1. Busca el apartado por su título (p. ej. «3.1.2 Directorio de los integrantes…») en cada archivo,
//      o el archivo completo si el lector lo reconoció como ese anexo.
//   2. Separa lo que es PLANTILLA (títulos, etiquetas como «Cantidad:», instrucciones) de lo que la
//      unidad CAPTURÓ (nombres, teléfonos, números, texto propio).
//   3. Cumple si hay suficientes datos capturados y no hay texto de ejemplo sin adaptar
//      («Ciudad de México», «EJEMPLO», «Título, Nombre y Cargo», «____», otra unidad).
//   4. Lo que la app no puede ver (fotos, papel amarillo, carpeta física) queda «por revisar».
// Las firmas NO se pueden comprobar en un archivo: esos indicadores salen «Cumple (confirmar firmas)».
//
// Es una herramienta de apoyo: el dictamen lo da el jefe.

import { normalizar, numeroUnidad } from './lector.js';
import { calificar } from './calificacion.js';

/* ---------- 1) Texto en líneas y títulos numerados ---------- */
const RE_TITULO = /^((?:\d{1,2}\.){0,3}\d{1,2})\.?\s+([A-Z][A-Z]{2,}.*)$/;
const limpiar = (l) => normalizar(l).replace(/[\t ]+/g, ' ').trim();

export function lineas(texto) {
  return String(texto || '').split('\n').map(limpiar);
}

// Títulos: «7.2.1.2. DETECTOR DE HUMO» o títulos sin número que se buscan por texto.
export function titulos(ls) {
  const out = [];
  ls.forEach((l, i) => {
    if (!l || l.length > 160) return;
    const m = RE_TITULO.exec(l);
    if (m) out.push({ i, num: m[1], nivel: m[1].split('.').length, texto: m[2] });
  });
  return out;
}

/* ---------- 2) Plantilla contra datos capturados ---------- */
// Etiquetas de los formatos (no son datos)
const ETIQUETAS = new Set(['CANTIDAD', 'UBICACION', 'FUNCIONA', 'SI / NO', 'SI/NO', 'SI', 'NO', 'FECHA DE MANTENIMIENTO',
  'OBSERVACIONES', 'CARACTERISTICAS', 'NOMBRE', 'NOMBRE Y CARGO', 'CARGO', 'FIRMA', 'TELEFONO', 'TELEFONO O EXTENSION',
  'CORREO INSTITUCIONAL', 'CORREO ELECTRONICO', 'MATRICULA', 'UBICACION EN EL INMUEBLE', 'PUESTO O CATEGORIA', 'DEPENDENCIA',
  'DIRECTO', 'CONMUTADOR', 'EXTENSIONES', 'TELEFONO DIRECTO', 'TURNO', 'MATUTINO', 'VESPERTINO', 'NOCTURNO',
  'JORNADA ACUMULADA', 'TOTAL', 'TOTAL:', 'CONCEPTO', 'EQUIPO', 'AREAS Y SERVICIOS', 'BRIGADA', 'SIMBOLOGIA', 'NO.', 'N°',
  'TIEMPO APROXIMADO DE RESPUESTA', 'KILOMETROS DE DISTANCIA', 'RESPONSABLE', 'RECURSO', 'INMUEBLE', 'DOMICILIO',
  'TIPO DE DISCAPACIDAD O CONDICION', 'CASCO', 'BRAZALETE', 'SILBATO', 'CHALECO', 'GAFETE', 'LAMPARA', 'BOTIQUIN', 'CAMILLA',
  'EXTINTOR', 'MEGAFONO', 'RADIO', 'TOTAL DE BRIGADISTAS', 'TIPO', '0']);
const RE_INSTRUCCION = /^(INDICAR|LOCALIZACION|SENALAR|TRAZAR|EL PRESENTE|NOTA|CONSIDERAR|PARA EL CORRECTO|PARA LA|EN CASO DE QUE|SE DEBERA|DEBERA|ANEXO|CONSULTAR|AGREGAR|INTEGRAR|COLOCAR|LLENAR|UTILIZAR|ESTA INFORMACION DEBERA|\(EN CASO)/;
const RE_PLANTILLA = [
  [/(?<!POR )(?<!COMO )(?<!SIGUIENTES )\bEJEMPLO\b/, 'dice «EJEMPLO»'],
  [/CIUDAD DE MEXICO/, 'dice «Ciudad de México»'],
  [/MARIO MARTINEZ GARCIA/, 'firma de ejemplo «Lic. Mario Martínez García»'],
  [/TITULO, NOMBRE Y CARGO/, 'dice «Título, Nombre y Cargo»'],
  [/_{5,}/, 'tiene espacios en blanco «_____»'],
  [/X{4,}/, 'tiene «XXXX»'],
  [/NOMBRE DE LA UNIDAD\b/, 'dice «NOMBRE DE LA UNIDAD»'],
  [/\(ANEXO XX\)/, 'dice «Anexo XX»']
];
const RE_UNIDAD = /\b(UMF|UMAA|HGZ|HGSZ|HGR|UMAE|UNIDAD DE MEDICINA FAMILIAR|UNIDAD MEDICA DE ATENCION AMBULATORIA|HOSPITAL GENERAL DE ZONA)\.?\s*(?:NO\.?|NUM\.?|N°|#)?\s*(\d{1,3})\b/g;

export function marcasPlantilla(ls, { unidad } = {}) {
  const t = ls.join('\n'), out = RE_PLANTILLA.filter(([re]) => re.test(t)).map(([, d]) => d);
  const num = unidad ? numeroUnidad(unidad) : null;
  if (num) {
    const otras = [...new Set([...t.matchAll(RE_UNIDAD)].filter(m => String(+m[2]) !== String(+num)).map(m => `${m[1]} ${m[2]}`))];
    // Mencionar otra unidad es normal (punto de reunión, apoyo); solo cuenta junto con «EJEMPLO»
    if (otras.length && out.some(d => /EJEMPLO/.test(d))) out.push(`es de otra unidad (${otras.slice(0, 2).join(', ')})`);
  }
  return out;
}

// Líneas capturadas por la unidad: ni título, ni etiqueta, ni instrucción, ni repetida en todo el documento
export function valores(ls, repetidas, { prosa = false } = {}) {
  return ls.filter(l => l && l.length > 1 && !RE_TITULO.test(l) && !/:$/.test(l) && !ETIQUETAS.has(l)
    && !ETIQUETAS.has(l.replace(/[.:]$/, '')) && !repetidas.has(l) && !RE_INSTRUCCION.test(l)
    && (prosa || l.length <= 250) && !RE_PLANTILLA.some(([re]) => re.test(l)));
}
const RE_PERSONA = /\b(DR|DRA|LIC|ING|ENF|QFB|MTRO|MTRA|ARQ|C\.P|T\.S|TEC|PSIC|NUT|PROF)\.?\s*[A-Z]{3,}\s+[A-Z]{2,}/;
export const personas = (vs) => new Set(vs.filter(v => RE_PERSONA.test(v) || /^[A-Z]{3,}( [A-Z]{2,}){2,4}$/.test(v) && !/\b(BRIGADA|UNIDAD|PROTECCION|COORDINADOR|PRESIDENTE|DIRECTORIO|SERVICIOS|EMERGENCIA|INMUEBLE|EQUIPO|SISTEMA|TURNO|INSTITUTO|SEGURO|SOCIAL|PROGRAMA|CIVIL|ATENCION|MEDICA|PLAN|AREA|CUARTO)\b/.test(v))
  .map(v => v.match(RE_PERSONA)?.[0] || v)).size;
// Teléfonos de la plantilla (SETIQ, toxicológico, 911) no cuentan
const PREFIJADOS = /800 ?00 ?21 ?400|55 ?55 ?59 ?15 ?88|800 ?009 ?28 ?00|\b911\b/;
export const telefonos = (vs) => vs.filter(v => !PREFIJADOS.test(v) && (/(?<!\d)\d{2,3}[ -]?\d{3,4}[ -]?\d{4}(?!\d)/.test(v) || /\bEXT\.?\s*\d{3,5}\b/.test(v) || /@/.test(v))).length;
export const numeros = (vs, { sinCeros = false } = {}) => vs.filter(v => /^\d{1,6}([.,]\d+)?\s?(%|M2|M|KG|L|PZAS?)?$/.test(v) && !(sinCeros && /^0+([.,]0+)?$/.test(v))).length;
const NO_APLICA = /\bNO APLICA\b|\bN\/A\b|NO SE CUENTA CON|NO CUENTA CON/;

/* ---------- 3) Buscar el apartado de cada indicador ---------- */
// Cada documento: { nombre, ls, tit, anexoId, anexosEnTexto }
function apartados(docs, regla) {
  const out = [];
  if (regla.titulo) {
    const re = new RegExp(regla.titulo);
    for (const d of docs) {
      d.tit.forEach((t, k) => {
        if (!re.test(t.texto)) return;
        const fin = d.tit.slice(k + 1).find(x => x.nivel <= t.nivel)?.i ?? d.ls.length;
        out.push({ doc: d, ls: d.ls.slice(t.i + 1, Math.min(fin, t.i + 1500)), donde: `${d.nombre}, apartado ${t.num}` });
      });
      // Títulos sin número (formatos sueltos, tablas): una línea corta que coincide
      d.ls.forEach((l, i) => {
        if (l.length > 120 || RE_TITULO.test(l) || !re.test(l)) return;
        // Termina en el siguiente título (numerado o de otra regla)
        const fin = d.cortes.find(c => c > i) ?? d.ls.length;
        out.push({ doc: d, ls: d.ls.slice(i + 1, Math.min(fin, i + 400)), donde: `${d.nombre}, «${l.slice(0, 50)}»`, suelto: true });
      });
    }
  }
  // Archivo completo reconocido como ese anexo (por nombre o contenido)
  for (const d of docs) if (regla.anexos?.includes(d.anexoId) && !Object.keys(d.anexosEnTexto || {}).length > 2) out.push({ doc: d, ls: d.ls, donde: d.nombre });
  return out;
}

/* ---------- 4) Evaluar una regla ---------- */
const C = (motivo, extra) => ({ valor: 'C', motivo, ...extra });
const N = (motivo, extra) => ({ valor: 'N', motivo, ...extra });
const REV = (motivo, extra) => ({ valor: null, motivo, ...extra });

function evaluar(regla, ind, docs, ctx) {
  if (regla.tipo === 'revisar') return REV(regla.motivo || 'La app no lo puede comprobar en un archivo.');
  const cands = apartados(docs, regla);
  const firma = regla.firma ? { firma: true } : {};
  const nota = regla.nota ? { nota: regla.nota } : {};
  if (!cands.length) {
    if (ind.opcional) return REV('No encontré el apartado. Si la unidad no lo tiene, márcalo «No aplica».');
    return N('No encontré el apartado en los archivos.');
  }
  // De todos los lugares donde aparece el título, se califica el que tiene más datos (el índice no tiene)
  const conValores = cands.map(c => ({ ...c, vs: valores(c.ls, c.doc.repetidas, { prosa: regla.tipo === 'prosa' }) }))
    .sort((a, b) => b.vs.length - a.vs.length);
  const mejor = conValores[0], donde = { donde: mejor.donde };
  let vs = mejor.vs;
  // «tras»: solo cuentan los datos que vienen después del encabezado de la tabla
  if (regla.tras) { const k = vs.findIndex(v => new RegExp(regla.tras).test(v)); vs = k < 0 ? [] : vs.slice(k + 1); }
  if (regla.noAplica && vs.some(v => NO_APLICA.test(v)) && vs.length < 6) return { valor: ind.opcional ? 'NA' : 'N', motivo: 'El documento dice «No aplica».', ...donde };
  const plantilla = marcasPlantilla(vs.length ? mejor.ls.slice(0, 600) : [], ctx);
  if (plantilla.length && !['equipo', 'numeros'].includes(regla.tipo)) return N(`Texto de ejemplo sin adaptar: ${plantilla.join('; ')}.`, donde);
  const vacio = (que) => ind.opcional && !vs.length
    ? REV(`Formato en blanco. Si la unidad no lo tiene, márcalo «No aplica».`, donde)
    : N(`Formato en blanco o incompleto: ${que}.`, donde);
  const min = regla.min || 1;
  switch (regla.tipo) {
    case 'portada': {
      const t = docs.map(d => d.ls.slice(0, 80).join('\n')).join('\n');
      const num = ctx.unidad ? numeroUnidad(ctx.unidad) : null;
      if (!/PROGRAMA INTERNO DE PROTECCION CIVIL/.test(t)) return N('No encontré la portada.');
      if (!new RegExp(`\\b${ctx.anio}\\b`).test(t)) return N(`La portada no dice ${ctx.anio}.`);
      if (num && !new RegExp(`\\b0*${num}\\b`).test(t)) return N('La portada no dice el número de la unidad.');
      return C('Portada con año y unidad.', { ...firma });
    }
    case 'personas': {
      const n = personas(vs), tel = telefonos(vs);
      if (n < min) return vacio(`${n} nombre(s) de ${min} mínimo`);
      if (regla.telefonos && tel < regla.telefonos) return N(`Tiene ${n} nombres pero ${tel} teléfono(s) o correo(s).`, donde);
      return C(`${n} nombres${regla.telefonos ? `, ${tel} teléfonos/correos` : ''}.`, { ...donde, ...firma });
    }
    case 'telefonos': {
      const tel = telefonos(vs);
      if (tel < min || vs.length < (regla.valores || 0)) return vacio(`${tel} teléfono(s) capturado(s)`);
      return C(`${tel} teléfonos capturados.`, donde);
    }
    case 'numeros': {
      const n = numeros(vs, regla);
      if (n < min) return vacio(`${n} dato(s) numérico(s) de ${min} mínimo`);
      return C(`${n} datos numéricos capturados.`, donde);
    }
    case 'valores': case 'anexo': {
      if (vs.length < min) return vacio(`${vs.length} dato(s) capturado(s) de ${min} mínimo`);
      return C(`${vs.length} datos capturados.`, { ...donde, ...firma, ...nota });
    }
    case 'prosa': {
      const parrafos = vs.filter(v => v.length >= 40);
      if (parrafos.length < min) return vacio(`${parrafos.length} párrafo(s) de ${min} mínimo`);
      if (regla.adaptado && !adaptado(vs, ctx)) return N('Es el texto genérico del documento rector: no menciona a la unidad ni a sus responsables.', donde);
      return C(`${parrafos.length} párrafos.`, { ...donde, ...firma });
    }
    case 'nota': {
      const t = mejor.ls.slice(0, 120).join('\n');
      if (!new RegExp(`\\b${ctx.anio}\\b`).test(t)) return N(`La nota no tiene fecha de ${ctx.anio}.`, donde);
      if (vs.length < 3) return vacio('nota casi vacía');
      return C('Nota adaptada a la unidad.', { ...donde, ...firma });
    }
    case 'plano': {
      if (vs.length < 2) return vacio('solo el título');
      return C('Plano con simbología o descripción.', { ...donde, nota: regla.nota || 'El plano es imagen: confirma a la vista.' });
    }
    case 'calendario': {
      const fila = vs.find(v => new RegExp(regla.buscar).test(v));
      if (!fila) return N(`El calendario no tiene la actividad de ${regla.buscar.toLowerCase()}.`, donde);
      if (!new RegExp(`\\b${ctx.anio}\\b`).test(mejor.ls.slice(0, 200).join(' '))) return N(`El calendario no es de ${ctx.anio}.`, donde);
      return C('Actividad en el calendario.', { ...donde, ...firma, nota: 'Confirma el seguimiento (programado / realizado).' });
    }
    case 'mantenimiento': {
      const re = new RegExp(regla.buscar);
      const filas = conValores.flatMap(c => c.vs).filter(v => re.test(v));
      if (!filas.length) return ind.opcional ? REV('No aparece en el programa de mantenimiento. Si no tiene ese equipo, márcalo «No aplica».', donde) : N('No aparece en el programa de mantenimiento.', donde);
      if (vs.length < 8) return vacio('programa casi vacío');
      return C('Aparece en el programa de mantenimiento.', { ...donde, nota: 'Confirma bitácoras y seguimiento.' });
    }
    case 'equipo': {
      const datos = vs.filter(v => !/^(SI|NO)$/.test(v));
      if (datos.some(v => NO_APLICA.test(v))) return { valor: ind.opcional ? 'NA' : 'N', motivo: 'Dice «No aplica / no cuenta con».', ...donde };
      if (!datos.length) return vacio('cantidad, ubicación y características vacías');
      return C(`${datos.length} dato(s) de cantidad, ubicación o características.`, donde);
    }
    case 'curso': {
      const re = new RegExp(regla.buscar), evid = /LISTA DE ASISTENCIA|REGISTRO DE PARTICIPANTES|CONSTANCIA|RECONOCIMIENTO/;
      const hay = docs.some(d => d.ls.some((l, i) => re.test(l) && d.ls.slice(Math.max(0, i - 15), i + 15).some(x => evid.test(x))
        && d.ls.slice(Math.max(0, i - 40), i + 40).some(x => /\b20(26|27)\b/.test(x))));
      return hay ? C('Hay lista de asistencia o constancia del curso.', { nota: 'Confirma vigencia (máximo 1 año).' })
                 : N('No encontré lista de asistencia ni constancia de este curso.');
    }
    default: return REV('Regla sin tipo.');
  }
}

// Texto adaptado: menciona la unidad, su número o a alguien de la UIPC (no solo el texto del documento rector)
function adaptado(ls, ctx) {
  const t = ls.slice(0, 400).join('\n');
  const num = ctx.unidad ? numeroUnidad(ctx.unidad) : null;
  if (/_{5,}/.test(t)) return false;
  return (num && new RegExp(`\\b(UMF|UMAA|HGZ|UNIDAD|N°|NO\\.)\\s*0*${num}\\b`).test(t)) || RE_PERSONA.test(t);
}

/* ---------- 5) Plan de continuidad (21.x a 24.x): 4 procesos críticos × 8 temas ---------- */
// Procesos críticos LLENADOS del Anexo P: «Función crítica 1: <nombre>» con nombre capturado
const RE_PROCESO = /^(?:FUNCION|PROCESO) CRITIC[OA]\s*(?:NO\.?|N°|#)?\s*(\d{1,2})\s*[:.-]?\s*(.*)$/;
export function procesosCriticos(docs) {
  const n = new Set();
  for (const d of docs) d.ls.forEach((l, i) => {
    const m = RE_PROCESO.exec(l); if (!m) return;
    const valor = m[2] || d.ls.slice(i + 1, i + 4).find(x => x) || '';
    if (valor.length >= 4 && !/:$/.test(valor) && !/^(ACTIVIDAD|SE REGISTRA|SE DESCRIBE)/.test(valor)) n.add(m[1]);
  });
  return n.size;
}

function evaluarPco(reglas, docs, ctx) {
  const out = {};
  const n = procesosCriticos(docs);
  for (const [k, re] of Object.entries(reglas.pco.subtemas)) {
    const r = evaluar({ titulo: re, anexos: ['P'], tipo: 'valores', min: 3 }, { opcional: false }, docs, ctx);
    for (let p = 1; p <= 4; p++) {
      const id = `${20 + p}.${k}`;
      if (n < p) out[id] = N(n ? `Solo hay ${n} proceso(s) crítico(s) llenado(s) en el Anexo P; se piden 4.`
                                 : 'No encontré procesos críticos llenados (Anexo P «Función crítica 1: …»).', r.donde ? { donde: r.donde } : {});
      else if (r.valor !== 'C') out[id] = { ...r };
      else out[id] = { ...r, motivo: `${r.motivo} ${n} proceso(s) crítico(s) llenados.`, firma: true };
    }
  }
  return out;
}

/* ---------- 6) Todo junto ---------- */
/**
 * @param archivos  resultados del lector: [{ nombre, texto, anexoId, anexosEnTexto, estado }]
 * @param reglas    data/reglas-auto-2027.json
 * @param cedula    data/cedula-2027.json
 * @param ctx       { unidad, anio, autorizacion }
 */
export function autocalificar(archivos, reglas, cedula, ctx = {}) {
  ctx = { anio: 2027, ...ctx };
  const todos = Object.values(reglas.grupos).flat().map(r => r.titulo).filter(Boolean)
    .concat(Object.values(reglas.pco?.subtemas || {}));
  const reTodos = new RegExp(todos.map(t => `(?:${t})`).join('|'));
  const docs = archivos.filter(a => a.texto && a.texto.length > 50).map(a => {
    const ls = lineas(a.texto);
    const cuenta = {}; for (const l of ls) if (l) cuenta[l] = (cuenta[l] || 0) + 1;
    // Una línea que se repite 4 o más veces es etiqueta de formato («Cantidad», «Funciona»…)
    const repetidas = new Set(Object.keys(cuenta).filter(l => cuenta[l] >= 4));
    const tit = titulos(ls);
    const cortes = ls.map((l, i) => (l && l.length <= 120 && reTodos.test(l)) || tit.some(t => t.i === i) ? i : -1).filter(i => i >= 0);
    return { nombre: a.nombre, ls, tit, cortes, repetidas, anexoId: a.anexoId, anexosEnTexto: a.anexosEnTexto };
  });
  const indicadores = Object.fromEntries(cedula.grupos.flatMap(g => g.indicadores.map(i => [i.id, i])));
  const detalle = {};
  for (const lista of Object.values(reglas.grupos)) {
    for (const regla of lista) {
      if (regla.tipo === 'pco') { if (docs.length) Object.assign(detalle, evaluarPco(reglas, docs, ctx)); continue; }
      const ind = indicadores[regla.id];
      if (!ind) continue;
      detalle[regla.id] = docs.length ? evaluar(regla, ind, docs, ctx) : REV('No hay archivos con texto.');
    }
  }
  for (const id of Object.keys(indicadores)) if (!detalle[id]) detalle[id] = REV('Sin regla automática.');
  const respuestas = Object.fromEntries(Object.entries(detalle).filter(([, d]) => d.valor).map(([id, d]) => [id, d.valor]));
  const porRevisar = Object.keys(detalle).filter(id => !detalle[id].valor);
  const aut = ctx.autorizacion || { aplica: false, cumple: null };
  const minimo = calificar(cedula, respuestas, aut);
  const maximo = calificar(cedula, { ...respuestas, ...Object.fromEntries(porRevisar.map(id => [id, 'C'])) }, aut);
  const conFirma = Object.keys(detalle).filter(id => detalle[id].firma && detalle[id].valor === 'C');
  return { respuestas, detalle, porRevisar, conFirma, minimo: minimo.porcentaje, maximo: maximo.porcentaje,
           estatus: minimo.estatus, resultado: minimo.resultado, version: reglas.version };
}

// Lo que se guarda en la base (calificacionAuto): números, respuestas y motivos cortos. NUNCA texto del PIPC.
export function paraGuardar(r, { uid, archivos }) {
  const detalle = Object.fromEntries(Object.entries(r.detalle).map(([id, d]) =>
    [id, { v: d.valor || '?', m: String(d.motivo || '').slice(0, 200), ...(d.donde ? { d: String(d.donde).slice(0, 120) } : {}),
           ...(d.firma ? { f: true } : {}), ...(d.nota ? { n: String(d.nota).slice(0, 160) } : {}) }]));
  return { porcentaje: r.minimo, minimo: r.minimo, maximo: r.maximo, estatus: r.estatus, resultado: r.resultado,
           respuestas: r.respuestas, detalle, porRevisar: r.porRevisar, conFirma: r.conFirma, archivos,
           version: r.version, fecha: new Date().toISOString(), uid };
}
