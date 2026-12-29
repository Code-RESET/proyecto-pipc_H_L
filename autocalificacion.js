// Calificación AUTOMÁTICA preliminar de la Cédula 2027 (v0.13.1). Sin IA y sin internet.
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
// Un número suelto al inicio también puede ser una cantidad o un consecutivo: «12 EXTINTORES DE 6 KG EN PASILLOS»,
// «1 AREA DE CAJAS 120 0 4 80». Con un solo nivel solo es título si es un capítulo conocido, o si lleva punto
// («3. DIRECTORIOS») y no trae cifras (el año sí se vale).
const RE_UNIDAD_MEDIDA = /^(KGS?|KILOS?|LITROS?|LTS?|METROS?|MTS?|M2|PIEZAS?|PZAS?|HORAS?|HRS?|MINUTOS?|MIN|PULGADAS?|PERSONAS?)\b/;
const RE_CAPITULO = /^(MARCO JURIDICO|ORGANIZACION\b|INTEGRACION DE LA|FORMALIZACION|CALENDARIO DE|DIRECTORIOS?( E INVENTARIOS?)?$|DIRECTORIOS E INVENTARIOS|IDENTIFICACION (Y|DE)|ANALISIS (DE|GENERAL)|SENALIZACION$|PROGRAMA (DE|ANUAL|INTERNO)|MEDIDAS (DE|Y)|EQUIPOS? (DE SEGURIDAD|DE IDENTIFICACION|PARA)|CAPACITACION$|DIFUSION (Y|$)|EJERCICIOS|SIMULACROS$|PLAN (DE|OPERATIVO)|SUBPROGRAMA|EVALUACION (INICIAL|DE DANOS)|VALORACION DEL RIESGO|VUELTA A LA NORMALIDAD|FUNDAMENTO LEGAL|PROPOSITO|PROCEDIMIENTOS DE EMERGENCIA)/;
function partesTitulo(l) {
  const m = l && l.length <= 160 ? RE_TITULO.exec(l) : null;
  if (!m || RE_UNIDAD_MEDIDA.test(m[2])) return null;
  if (!m[1].includes('.')) {
    const sinAnio = m[2].replace(/\b20\d\d\b/g, '');
    if (/\d/.test(sinAnio.replace(/NOM-?\d+\S*/g, ''))) return null;
    if (!RE_CAPITULO.test(m[2]) && !/^\d{1,2}\./.test(l)) return null;
  }
  return m;
}
const esTitulo = (l) => !!partesTitulo(l);
export function titulos(ls) {
  const out = [];
  ls.forEach((l, i) => {
    const m = partesTitulo(l);
    if (m) out.push({ i, num: m[1], nivel: m[1].split('.').length, texto: m[2] });
  });
  return out;
}

// Directorios numerados a mano: «1. JUAN PEREZ LOPEZ» no es un título, es una persona en una lista.
// Se le quita el número. Sin «LIC.», «DR.»…, solo si el renglón anterior o el siguiente de la lista
// (número ± 1, cerca) también es una persona: así no se confunde con un título de tres palabras.
const RE_NUMERADA = /^(\d{1,2})[.)-]*\s+(.+)$/;
export function quitarNumeroDeLista(ls, esTituloConocido = () => false) {
  const n = ls.map(l => {
    const m = RE_NUMERADA.exec(l);
    if (!m || esTituloConocido(m[2]) || !esPersona(m[2])) return null;
    return { num: +m[1], texto: m[2], seguro: RE_PERSONA.test(m[2].slice(0, 40)) };
  });
  return ls.map((l, i) => {
    if (!n[i]) return l;
    const vecina = n.slice(Math.max(0, i - 8), i + 9).some(x => x && Math.abs(x.num - n[i].num) === 1);
    return n[i].seguro || vecina ? n[i].texto : l;
  });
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
  'EXTINTOR', 'MEGAFONO', 'RADIO', 'TOTAL DE BRIGADISTAS', 'TIPO', '0', 'CALLE', 'NUMERO', 'NUMERO EXTERIOR', 'NUMERO INTERIOR',
  'COLONIA', 'MUNICIPIO', 'ESTADO', 'CIUDAD', 'LOCALIDAD', 'ENTIDAD', 'CODIGO POSTAL', 'SUPERFICIE', 'SUPERFICIE CONSTRUIDA', 'SUPERFICIE TOTAL',
  'NUMERO DE NIVELES', 'NIVELES', 'ANO DE CONSTRUCCION', 'DIRECCION', 'CLAVE PRESUPUESTAL', 'LATITUD', 'LONGITUD', 'ACTIVIDAD', 'HORARIO',
  'NOMBRE DEL INMUEBLE', 'TIPO DE INMUEBLE', 'FECHA', 'HORA']);
const RE_INSTRUCCION = /^(INDICAR|LOCALIZACION|SENALAR|TRAZAR|EL PRESENTE|NOTA|CONSIDERAR|PARA EL CORRECTO|PARA LA|EN CASO DE QUE|SE DEBERA|DEBERA|ANEXO|CONSULTAR|AGREGAR|INTEGRAR|COLOCAR|LLENAR|UTILIZAR|ESTA INFORMACION DEBERA|SE REGISTRA EL|SE DESCRIBE[NS]? (EL|LA|LAS)|DESCRIBE LA RAZON|AQUI SE DESCRIBE|ES LA ESTIMACION DEL|\(EN CASO)/;
const RE_PLANTILLA = [
  [/(?<!POR )(?<!COMO )(?<!SIGUIENTES )\bEJEMPLO\b/, 'dice «EJEMPLO»'],
  // Solo el lugar y fecha del ejemplo («Ciudad de México a 4 de…»); citar un decreto o un domicilio es normal
  [/^.{0,30}CIUDAD DE MEXICO,? A (?!LOS\b)/m, 'dice «Ciudad de México»'],
  [/MARIO MARTINEZ GARCIA/, 'firma de ejemplo «Lic. Mario Martínez García»'],
  [/TITULO, NOMBRE Y CARGO/, 'dice «Título, Nombre y Cargo»'],
  [/X{4,}/, 'tiene «XXXX»'],
  // Con dos puntos es una etiqueta («Nombre de la unidad: UMF 23»), no un ejemplo
  [/NOMBRE DE LA UNIDAD\b(?!\s*[:.])/, 'dice «NOMBRE DE LA UNIDAD»'],
  [/\b(UMF|UMAA|HGZ|UNIDAD) 0{3,}\b/, 'dice «UMF 0000»'],
  [/\(ANEXO XX\)/, 'dice «Anexo XX»']
];
// «_____» es un dato sin llenar, salvo que sea la raya para firmar
const RE_FIRMA = /FIRMA|RUBRICA|SELLO|VO\.? ?BO|\b(ELABORO|REVISO|AUTORIZO|RECIBIO|ENTREGO|ATENTAMENTE|TESTIGO)\b/;
const soloRaya = (l) => /^[_\s.|-]+$/.test(l);
const conBlancos = (ls) => ls.some(l => /_{5,}/.test(l) && !soloRaya(l) && !RE_FIRMA.test(l));
const RE_UNIDAD = /\b(UMF|UMAA|HGZ|HGSZ|HGR|UMAE|UNIDAD DE MEDICINA FAMILIAR|UNIDAD MEDICA DE ATENCION AMBULATORIA|HOSPITAL GENERAL DE ZONA)\.?\s*(?:NO\.?|NUM\.?|N°|#)?\s*(\d{1,3})\b/g;

export function marcasPlantilla(ls, { unidad } = {}) {
  const t = ls.join('\n'), out = RE_PLANTILLA.filter(([re]) => re.test(t)).map(([, d]) => d);
  if (conBlancos(ls)) out.push('tiene espacios en blanco «_____»');
  const num = unidad ? numeroUnidad(unidad) : null;
  if (num) {
    const otras = [...new Set([...t.matchAll(RE_UNIDAD)].filter(m => String(+m[2]) !== String(+num)).map(m => `${m[1]} ${m[2]}`))];
    // Mencionar otra unidad es normal (punto de reunión, apoyo); solo cuenta junto con «EJEMPLO»
    if (otras.length && out.some(d => /EJEMPLO/.test(d))) out.push(`es de otra unidad (${otras.slice(0, 2).join(', ')})`);
  }
  return out;
}

// Líneas capturadas por la unidad: ni título, ni etiqueta, ni instrucción, ni renglón del formato oficial en blanco.
//   repetidas  lo que sale 4 o más veces suele ser etiqueta; pero un nombre, un teléfono o un lugar repetido sí es dato
//   digitos    cuentan los números de una cifra: «Cantidad: 4»
//   marcas     cuentan las «X» (tablas de riesgos)
//   plantilla  renglones de los formatos oficiales en blanco (data/reglas-auto-2027.json)
const RE_LUGAR = /\b(PASILLOS?|SALAS?|PISOS?|PLANTA (BAJA|ALTA)|ACCESOS?|ALMACEN|SITE|AZOTEA|SOTANO|ESTACIONAMIENTO|URGENCIAS|CONSULTORIOS?|OFICINAS?|FARMACIA|ARCHIVO|CUARTO DE|VESTIBULO|RECEPCION|COCINA|COMEDOR|LABORATORIO|CASA DE MAQUINAS|EDIFICIO|ENTRADA|SALIDA|TODAS LAS AREAS)\b/;
const esMarca = (l) => /^[X✓✔√☑☒■●]$/.test(l);
export function valores(ls, repetidas, { prosa = false, digitos = false, marcas = false, plantilla } = {}) {
  let previa = '';
  return ls.filter(l => {
    const tras = previa; if (l) previa = l;
    if (digitos && /^[1-9]\d{0,3}$/.test(l)) return true;
    if (marcas && esMarca(l)) return true;
    if (!l || l.length < 2 || /\bPAGINA \d+( DE \d+)?$/.test(l) || esTitulo(l) || /:$/.test(l) || ETIQUETAS.has(l) || ETIQUETAS.has(l.replace(/[.:]$/, ''))) return false;
    if (plantilla && (plantilla.has(l) || plantilla.has(l.replace(/[\s.:]+$/, '')))) return false;
    if (repetidas.has(l) && !esPersona(l) && !RE_TELEFONO.test(l) && !(digitos && (/^\d/.test(l) || RE_LUGAR.test(l) || /^(UBICACION|CARACTERISTICAS|TIPO)\b/.test(tras)))) return false;
    return !RE_INSTRUCCION.test(l) && (prosa || l.length <= 250) && !/_{5,}/.test(l) && !RE_PLANTILLA.some(([re]) => re.test(l));
  });
}
// Consecutivos de una tabla («No.» 1, 2, 3…): no son datos, también en un formato en blanco.
export function sinConsecutivos(ls) {
  const fuera = new Set();
  const quitar = (desde) => {
    const vistos = []; let espera = 1;
    for (let i = desde; i < ls.length; i++) if (ls[i] === String(espera)) { vistos.push(i); espera++; }
    if (vistos.length >= 3) vistos.forEach(i => fuera.add(i));
  };
  const no = ls.findIndex(l => /^(N[O°º]\.?|N\.[°º]|NUM\.?|#)$/.test(l));
  if (no >= 0) quitar(no + 1);
  // Sin encabezado: 4 o más números juntos que son una cuenta corrida, en el orden que sea (1, 2, 3, 4… u 8, 7, 5, 6…)
  const llenos = ls.map((l, i) => [l, i]).filter(([l]) => l), entero = (x) => x && /^\d{1,3}$/.test(x[0]);
  for (let k = 0; k < llenos.length; k++) {
    if (!entero(llenos[k])) continue;
    let f = k; while (entero(llenos[f])) f++;
    const n = llenos.slice(k, f).map(([l]) => +l);
    if (n.length >= 4 && new Set(n).size === n.length && Math.max(...n) - Math.min(...n) === n.length - 1) for (let x = k; x < f; x++) fuera.add(llenos[x][1]);
    k = f;
  }
  return ls.map((l, i) => fuera.has(i) ? '' : l);
}
const RE_PERSONA = /\b(DR|DRA|LIC|ING|ENF|QFB|MTRO|MTRA|ARQ|C\.P|T\.S|TEC|PSIC|NUT|PROF)\.?\s*[A-Z]{3,}\s+[A-Z]{2,}/;
// Palabras de cargos, áreas y títulos: si aparecen, el renglón (o esa parte) no es un nombre
const RE_NO_NOMBRE = /^(BRIGADAS?|UNIDAD|PROTECCION|COORDINADORA?|PRESIDENT[AE]|DIRECTORIO|SERVICIOS?|EMERGENCIAS?|INMUEBLES?|EQUIPOS?|SISTEMAS?|TURNOS?|INSTITUTO|SEGURO|SOCIAL|PROGRAMA|CIVIL|ATENCION|MEDIC[AO]S?|PLAN|AREAS?|CUARTO|JEF[AE]S?|JEFATURA|SALA|DIRECTORA?|SUBDIRECTORA?|ADMINISTRADORA?|ADMINISTRACION|ENFERMERIA|ENFERMER[AO]S?|SUPLENTE|SECRETARI[AO]|VOCAL|RESPONSABLE|ENCARGAD[AO]|DEPARTAMENTO|OFICINAS?|CONSULTORIOS?|CONSULTA|FARMACIA|LABORATORIO|ARCHIVO|CONSERVACION|TRABAJADORA?|TRABAJO|PERSONAL|BRIGADISTAS?|EVACUACION|INCENDIOS?|PRIMEROS|AUXILIOS|BUSQUEDA|RESCATE|COMUNICACION|NOMBRE|CARGO|FIRMA|TELEFONO|RIESGOS?|PASILLO|ACCESO|ESTACIONAMIENTO|URGENCIAS|LIMPIEZA|GOBIERNO|MANTENIMIENTO|SEGURIDAD|EXTINTOR(ES)?|MATUTINO|VESPERTINO|NOCTURNO|ANEXO|REGISTRO|CALENDARIO|EVALUACION|SENALIZACION|CAPACITACION|DIFUSION|PROCEDIMIENTOS?|NO|SIN|CON|PARA|QUE|POR|SE|EN|UN|UNA|SU|SUS|CADA|COMO|DEBE|DEBERA|ESTA|ESTE|TODOS?|TODAS?|TITULAR(ES)?|APOYO|TECNIC[AO]S?|OPERATIV[AO]S?|COMITE|GRUPO|EXTERN[AO]S?|INTERN[AO]S?|OPERACION(ES)?|LOGISTICA|REVISION|INSTALACION(ES)?|CONTROL|FLUIDOS|ENERGETICOS|PISOS?|EDIFICIO|HOSPITAL|CLINICA|MEXICANO|COORDINACION|DIVISION|GENERAL(ES)?|ESPECIAL(ES)?|PREVENCION|COMBATE|REPLIEGUE|ALMACEN|INTENDENCIA|VIGILANCIA|QUIMIC[AO]|ASISTENTE|AUXILIAR(ES)?|INTEGRANTES?|RECURSOS|HUMANOS|FINANZAS|JURIDICOS?|AFILIACION|COBRANZA|PRESTACIONES|ECONOMICAS|SOCIALES|VISITANTES|DERECHOHABIENTES|LUNES|VIERNES|CARRETERA|CALLE|COLONIA|AVENIDA|CARTA|LISTA|MEXICO|COAHUILA|ACTA|CURSO)$/;
// Deja solo el nombre: quita tratamientos («C.», «M.C.»), teléfonos, correos y el cargo, vaya antes o después.
//   «DIRECTOR: JUAN PEREZ LOPEZ», «PEREZ LOPEZ, JUAN», «JUAN PEREZ LOPEZ JEFE DE ENFERMERIA 871 729 0801»
const RE_TRATO = /^(?:(?:C|CC|M\.?\s?C|M\.?\s?E|E\.?\s?E|L\.?\s?E|C\.?\s?D|L\.?\s?T\.?\s?S|C\.?\s?P|SRA?|SRITA|DRA?|LIC|ING|ENF|MTR[OA]|ARQ|PROF|TEC|PSIC|NUT|QFB|T\.?\s?S)\.\s*)+/;
function soloNombre(l) {
  let x = l.replace(/^\d{1,3}[.)-]*\s+/, '').replace(/\S+@\S+/g, ' ').replace(/\bEXT\.?\s*\d+/g, ' ')
    .replace(/[(+]?\d[\d\s().-]{5,}/g, ' ').replace(/\bMA\.\s*/g, 'MARIA ').replace(/\bJ\.\s+/g, 'JOSE ');
  const dos = x.split(':'); if (dos.length === 2 && dos[1].trim()) x = dos[1];
  const p = x.trim().replace(RE_TRATO, '').replace(/[,;/|–—-]+/g, ' ').trim().split(/\s+/);
  // Cargo antes del nombre: se salta junto con sus «DE», «LA»…
  let a = 0;
  if (RE_NO_NOMBRE.test(p[0])) while (a < p.length && (RE_NO_NOMBRE.test(p[a]) || /^(DE|DEL|LA|LAS|LOS|EL|Y|E)$/.test(p[a]))) a++;
  const resto = p.slice(a).join(' ').replace(RE_TRATO, '').split(' ');
  const k = resto.findIndex(w => RE_NO_NOMBRE.test(w));
  return (k < 0 ? resto : resto.slice(0, k)).join(' ').trim();
}
function esPersona(l) {
  if (!l || l.length > 120) return false;
  const n = soloNombre(l);
  if (/^[A-Z]{3,}( [A-Z]{2,}){2,6}$/.test(n) && !/^(LOS|LAS|DEL) |\b(DE|LA|DEL|LOS|LAS|Y)$/.test(n)) return true;
  const m = RE_PERSONA.exec(l); // con «LIC.», «DR.»… bastan nombre y apellido
  return !!m && !m[0].split(/[.\s]+/).slice(1).some(w => RE_NO_NOMBRE.test(w));
}
export const personas = (vs) => new Set(vs.filter(esPersona).map(v => soloNombre(v) || v)).size;
// Teléfonos de la plantilla (SETIQ, toxicológico, 911) no cuentan
const PREFIJADOS = /800 ?00 ?21 ?400|55 ?55 ?59 ?15 ?88|800 ?009 ?28 ?00|\b911\b/;
// 10 dígitos agrupados como sea: 871 123 4567, (871) 729-0800, 871-729-08-00, 55 1234 5678
const RE_TELEFONO = /(?<!\d)(?:\(?\d{3}\)?[ .-]*\d{3}[ .-]*\d{2}[ .-]*\d{2}|\(?\d{2}\)?[ .-]*\d{4}[ .-]*\d{4}|\d{2}(?:[ .-]\d{2}){4})(?!\d)/;
export const telefonos = (vs) => vs.filter(v => !PREFIJADOS.test(v) && (RE_TELEFONO.test(v) || /\bEXT\.?\s*\d{3,5}\b/.test(v) || /@/.test(v))).length;
// Números capturados. Un renglón de tabla completo («AREA DE CAJAS 12 4 8», común en PDF) aporta cada uno
// de sus números, menos el consecutivo del inicio; las frases, fechas y teléfonos no cuentan.
const RE_NUMERO = /^\d{1,6}([.,]\d+)?(%|M2|M|KG|L|PZAS?)?$/;
const RE_MES = /\b(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\b/;
export const numeros = (vs, { sinCeros = false } = {}) => vs.reduce((total, v) => {
  const vale = (x) => RE_NUMERO.test(x) && !(sinCeros && /^0+([.,]0+)?$/.test(x));
  if (/^\d{1,6}([.,]\d+)?\s?(%|M2|M|KG|L|PZAS?)?$/.test(v)) return total + (vale(v.replace(/\s/g, '')) ? 1 : 0);
  if (v.length > 160 || RE_TELEFONO.test(v) || RE_MES.test(v)) return total;
  const partes = v.split(' '), nums = partes.filter(x => RE_NUMERO.test(x));
  if (nums.length < 2 || nums.length / partes.length < 0.3) return total;
  const utiles = /^\d{1,3}[.)]?$/.test(partes[0]) ? partes.slice(1) : partes;
  return total + utiles.filter(vale).length;
}, 0);
const NO_APLICA = /\bNO APLICA\b|\bN\/A\b|\bNO (SE )?CUENTA CON/;
// «No hay», «ninguno»…: el renglón dice que el equipo no existe
const NO_EXISTE = /\bNO APLICA\b|\bN\/A\b|\bNO (HAY|EXISTEN?|TIENE|TENEMOS|(SE )?CUENTA|CONTAMOS|SE TIENE)\b|\bNINGUN[OA]?\b|\bSIN (EQUIPO|EXISTENCIA|SERVICIO|DETECTOR(ES)?|EXTINTOR(ES)?)\b|\bCARECE|\bINEXISTENTE/;
const PENDIENTE = /\bPENDIENTE|\bPOR (COMPRAR|INSTALAR|ADQUIRIR|DEFINIR|ASIGNAR)\b|\bEN TRAMITE\b|\bNO (ESTA )?INSTALAD[OA]S?\b|\bSIN INSTALAR\b/;
// «No se ha impartido», «no se realizó»…: la actividad no se hizo
const NO_HECHO = /\bSE (INTEGRARA|ANEXARA|AGREGARA|ENTREGARA|IMPARTIRA|LLEVARA)N?\b|\bNO (SE )?(HA|HAN|HUBO|FUE|FUERON|REALIZ\w*|IMPART\w*|CUMPL\w*|CUENTA|HAY|APLICA|EXISTE)\b|\bNINGUN[OA]?\b|\bSIN (REALIZAR|EVIDENCIA|IMPARTIR)\b|\bCANCELAD[OA]/;

// ¿El renglón trae cantidad o lugar ANTES de la negación? «4 EN PASILLO PRINCIPAL, RECARGA PENDIENTE» sí tiene equipo
function traeEquipo(v) {
  const k = [PENDIENTE, NO_EXISTE].map(re => v.search(re)).filter(i => i >= 0);
  const antes = v.slice(0, Math.min(...k));
  return /[1-9]/.test(antes) || RE_LUGAR.test(antes);
}
// Fecha o marca capturada en un calendario o programa: «15/03/2027», «8 DE JUNIO», «MAR-27», «X», «100%», «REALIZADO»
const RE_DIA = new RegExp(`\\b0?[1-9]\\d?[/.-](?:0?[1-9]|1[0-2]|[A-Z]{3,10})[/.-]\\d{2,4}\\b|\\b20\\d\\d-\\d\\d-\\d\\d\\b|\\b[1-9]\\d? (?:DE )?(?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)[A-Z]*\\b|${RE_MES.source}\\s*(?:DE|DEL)?\\s*[-/]?20\\d\\d\\b|\\b(?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)[-/. ]\\d{2,4}\\b`);
const conFecha = (l) => RE_DIA.test(l) || esMarca(l) || /^(\d{1,3} ?%|REALIZADO|PROGRAMADO|CUMPLIDO|X( X)+)$/.test(l);
const MESES_SOLOS = /^(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)( (ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE))*$/;
/**
 * Renglones de una actividad en un calendario o programa. En Word cada celda es un renglón de texto, así que la
 * actividad abarca hasta la siguiente actividad conocida. Devuelve 'hecho' (fecha o marca), 'no' (dice que no se
 * hizo), 'solo' (aparece, pero sin fecha ni marca) o null (no aparece).
 */
function actividad(ls, re, reTodas) {
  const llenas = ls.filter(Boolean);
  let mejor = null;
  llenas.forEach((l, i) => {
    if (l.length > 250 || !re.test(l) || mejor === 'hecho') return;
    let fin = i + 1;
    while (fin < llenas.length && fin < i + 45 && !(reTodas.test(llenas[fin]) && llenas[fin].length <= 160)) fin++;
    const seg = llenas.slice(i, fin);
    const mes = seg.some((x, k) => (k === 0 && RE_MES.test(x)) || (MESES_SOLOS.test(x) && x.split(' ').length === 1
      && !MESES_SOLOS.test(seg[k + 1] || '') && !MESES_SOLOS.test(seg[k - 1] || '')));
    const antes = llenas[i - 1] || '';
    const r = seg.slice(0, 5).some(x => NO_HECHO.test(x)) ? 'no'
      : seg.some(conFecha) || mes || /\sX(\s|$)/.test(l) || RE_DIA.test(antes) ? 'hecho' : 'solo';
    if (r === 'hecho' || !mejor || (r === 'solo' && mejor === 'no')) mejor = r;
  });
  return mejor;
}

/* ---------- 3) Buscar el apartado de cada indicador ---------- */
// Cada documento: { ls, tit, cortes, repetidas, anexoId, anexosDentro }
// «donde» se guarda en la base: nunca lleva el nombre del archivo ni texto del renglón (pueden traer datos personales)
function apartados(docs, regla) {
  const out = [];
  if (regla.titulo) {
    const re = new RegExp(regla.titulo);
    for (const d of docs) {
      d.tit.forEach((t, k) => {
        if (!re.test(t.texto)) return;
        const fin = d.tit.slice(k + 1).find(x => x.nivel <= t.nivel)?.i ?? d.ls.length;
        out.push({ doc: d, ls: d.ls.slice(t.i + 1, Math.min(fin, t.i + 1500)), titulo: d.ls.slice(Math.max(0, t.i - 10), t.i + 1), donde: `apartado ${t.num}` });
      });
      // Títulos sin número (formatos sueltos, tablas): una línea corta que coincide
      d.ls.forEach((l, i) => {
        if (l.length > 120 || !re.test(l) || esTitulo(l) || /^\d/.test(l)) return;
        // Una hoja de inspección no es el plano; y un equipo mencionado en otra tabla no es su apartado
        if (regla.tipo === 'plano' && /INSPECCION|REVISION|MANTENIMIENTO/.test(l)) return;
        if (regla.tipo === 'equipo' && !d.ls.slice(i + 1, i + 25).filter(Boolean).slice(0, 3).some(x => /^(CANTIDAD|UBICACION|CARACTERISTICAS|FUNCIONA)\b|^[1-9]\d{0,3}\b/.test(x))) return;
        // Termina en el siguiente título (numerado o de otra regla)
        const fin = d.cortes.find(c => c > i) ?? d.ls.length;
        out.push({ doc: d, ls: d.ls.slice(i + 1, Math.min(fin, i + 400)), titulo: d.ls.slice(Math.max(0, i - 10), i + 1), donde: 'formato sin número de apartado' });
      });
    }
  }
  return out;
}
// Archivo suelto reconocido como ese anexo (por nombre, contenido o elegido a mano) aunque no traiga el título.
// Un PIPC completo (3 o más anexos dentro) no cuenta como un solo anexo.
const archivosDelAnexo = (docs, regla) => docs
  .filter(d => regla.anexos?.includes(d.anexoId) && Object.keys(d.anexosDentro || {}).length < 3)
  .map(d => ({ doc: d, ls: d.ls, titulo: [], donde: 'archivo reconocido como el anexo' }));

/* ---------- 4) Evaluar una regla ---------- */
const C = (motivo, extra) => ({ valor: 'C', motivo, ...extra });
const N = (motivo, extra) => ({ valor: 'N', motivo, ...extra });
const REV = (motivo, extra) => ({ valor: null, motivo, ...extra });

function evaluar(regla, ind, docs, ctx) {
  if (regla.tipo === 'revisar') return REV(regla.motivo || 'La app no lo puede comprobar en un archivo.');
  if (regla.tipo === 'portada') return evaluarPortada(regla, docs, ctx);
  const prosa = regla.tipo === 'prosa', equipo = regla.tipo === 'equipo', num = regla.tipo === 'numeros';
  // En los textos (prosa) no se descuenta el formato oficial: ahí lo oficial se copia tal cual y «adaptado» decide
  const op = { prosa, digitos: equipo || num, marcas: ['valores', 'anexo'].includes(regla.tipo),
               plantilla: prosa ? null : equipo ? ctx.plantillaEquipo : ctx.plantilla };
  const conDatos = (cs) => cs.map(c => ({ ...c, vs: valores(num || op.marcas ? sinConsecutivos(c.ls) : c.ls, c.doc.repetidas, op) }));
  let cands = conDatos(apartados(docs, regla));
  if (!cands.some(c => c.vs.length)) {
    const todos = conDatos(archivosDelAnexo(docs, regla)), sueltos = todos.filter(c => c.vs.length);
    // El mismo anexo sirve a varios indicadores (p. ej. los croquis): sin el título no se sabe cuál es
    if (sueltos.length && regla.compartido) return REV('Reconocí el archivo del anexo, pero no el título de este apartado: revísalo a la vista.', { donde: sueltos[0].donde });
    if (sueltos.length) cands = sueltos;
    else if (!cands.length && !regla.compartido) cands = todos; // está el archivo, pero en blanco
  }
  const firma = regla.firma ? { firma: true } : {};
  const nota = regla.nota ? { nota: regla.nota } : {};
  if (!cands.length) {
    if (ind.opcional) return REV('No encontré el apartado. Si la unidad no lo tiene, márcalo «No aplica».');
    return N('No encontré el apartado en los archivos.');
  }
  // De todos los lugares donde aparece el título, se califica el que tiene más datos (el índice no tiene)
  const conValores = cands.sort((a, b) => b.vs.length - a.vs.length);
  const mejor = conValores[0], donde = { donde: mejor.donde };
  let vs = mejor.vs;
  // «tras»: solo cuentan los datos que vienen después del encabezado de la tabla
  if (regla.tras) { const k = vs.findIndex(v => new RegExp(regla.tras).test(v)); vs = k < 0 ? [] : vs.slice(k + 1); }
  if (regla.noAplica && vs.some(v => NO_APLICA.test(v)) && vs.length < 6) return { valor: ind.opcional ? 'NA' : 'N', motivo: 'El documento dice «No aplica».', ...donde };
  const plantilla = marcasPlantilla(vs.length ? mejor.ls.slice(0, 600) : [], ctx);
  if (plantilla.length && (!['equipo', 'numeros'].includes(regla.tipo) || plantilla.some(p => /0000/.test(p)))) return N(`Texto de ejemplo sin adaptar: ${plantilla.join('; ')}.`, donde);
  // El mismo título puede estar en otra sección («Brigadistas» en 3.2.4 y 8.2): se pide una palabra propia del apartado
  const reReq = regla.requiere && new RegExp(regla.requiere);
  const propio = reReq ? conValores.find(c => c.ls.some(l => reReq.test(l))) : null;
  if (propio) vs = propio.vs;
  const vacio = (que) => ind.opcional && !vs.length
    ? REV(`Formato en blanco. Si la unidad no lo tiene, márcalo «No aplica».`, donde)
    : N(`Formato en blanco o incompleto: ${que}.`, donde);
  const min = regla.min || 1;
  switch (regla.tipo) {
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
      if (reReq && !propio) return REV(`Hay ${n} números, pero no reconozco la tabla de este apartado: revísalo.`, donde);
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
      const t = [...mejor.titulo, ...mejor.ls.slice(0, 120)].join('\n');
      if (!new RegExp(`\\b${ctx.anio}\\b`).test(t)) return N(`La nota no tiene fecha de ${ctx.anio}.`, donde);
      if (vs.length < 3) return vacio('nota casi vacía');
      return C('Nota adaptada a la unidad.', { ...donde, ...firma });
    }
    case 'plano': {
      if (vs.length < 2) return vacio('solo el título');
      return C('Plano con simbología o descripción.', { ...donde, nota: regla.nota || 'El plano es imagen: confirma a la vista.' });
    }
    case 'calendario': {
      const como = conValores.map(c => ({ c, r: actividad(c.ls, new RegExp(regla.buscar), /SESION|DIFUSION|SIMULACRO|CAPACITACION/) }));
      const buena = como.find(x => x.r === 'hecho') || como.find(x => x.r === 'solo') || como.find(x => x.r);
      if (!buena) return N(`El calendario no tiene la actividad de ${regla.buscar.toLowerCase()}.`, donde);
      if (buena.r === 'no') return N(`El calendario dice que la actividad de ${regla.buscar.toLowerCase()} no se hizo o no aplica.`, donde);
      // El año puede estar solo en el título («CALENDARIO DE ACTIVIDADES 2027»)
      if (!new RegExp(`\\b${ctx.anio}\\b`).test([...buena.c.titulo, ...buena.c.ls.slice(0, 200)].join(' '))) return N(`El calendario no es de ${ctx.anio}.`, donde);
      if (buena.r === 'solo') return REV('La actividad aparece sin fecha ni marca. Si está señalada con color, confírmala a la vista; si está en blanco, no cumple.', donde);
      return C('Actividad en el calendario.', { ...donde, ...firma, nota: 'Confirma el seguimiento (programado / realizado).' });
    }
    case 'mantenimiento': {
      const como = conValores.map(c => actividad(c.ls, new RegExp(regla.buscar), ctx.mantenimientos));
      if (!como.some(Boolean)) return ind.opcional ? REV('No aparece en el programa de mantenimiento. Si no tiene ese equipo, márcalo «No aplica».', donde) : N('No aparece en el programa de mantenimiento.', donde);
      if (como.includes('hecho')) return C('Aparece en el programa de mantenimiento.', { ...donde, nota: 'Confirma bitácoras y seguimiento.' });
      if (como.includes('solo')) return REV('Aparece en el programa, pero sin fechas ni marcas. Si están señaladas con color, confírmalo a la vista; si está en blanco, no cumple.', donde);
      return ind.opcional ? REV('El programa dice que no se hace o no aplica. Si no tiene ese equipo, márcalo «No aplica».', donde) : N('El programa dice que no se realizó o no aplica.', donde);
    }
    case 'equipo': {
      const llenos = vs.map(v => v.replace(/[,;.]?\s*\b(NO TIENE|NO HAY|SIN) (OBSERVACIONES|NOVEDAD(ES)?)\b/g, '')
        .replace(/\b(CANTIDAD|UBICACION|CARACTERISTICAS|FUNCIONA|OBSERVACIONES|FECHA DE MANTENIMIENTO) ?:|\bSI ?\/? ?NO\b|\bFUNCIONA: ?(SI|NO)\b/g, ' ').replace(/\s+/g, ' ').trim()).filter(v => v && !/^(SI|NO)$/.test(v) && !/^[0\s.,/–—-]+$/.test(v)); // «0», «00» y «--» no son equipo
      const pend = llenos.some(v => PENDIENTE.test(v)), noHay = llenos.some(v => NO_EXISTE.test(v));
      const datos = llenos.filter(v => !PENDIENTE.test(v) && !NO_EXISTE.test(v));
      // «4 en pasillo principal, recarga pendiente»: sí hay equipo, con un pendiente. Lo decide una persona
      if (!datos.length && llenos.some(traeEquipo)) return REV('Tiene cantidad o ubicación, pero también dice «pendiente» o «no hay»: revísalo.', donde);
      if (!datos.length && pend) return N('Dice que el equipo está pendiente o sin instalar.', donde);
      if (!datos.length && noHay) return { valor: ind.opcional ? 'NA' : 'N', motivo: 'Dice que no hay o no aplica.', ...donde };
      if (!datos.length) return vacio('cantidad, ubicación y características vacías');
      // Sin cantidad y con un «no hay» o «pendiente» al lado, el texto se contradice: lo decide una persona
      if ((pend || noHay) && !datos.some(v => /^\d/.test(v))) return REV('Tiene datos, pero también dice «no hay» o «pendiente»: revísalo.', donde);
      if (datos.every(v => /^[\d.,]+$/.test(v))) return REV('Solo trae números sueltos, sin ubicación ni características: revísalo.', donde);
      return C(`${datos.length} dato(s) de cantidad, ubicación o características.`, donde);
    }
    case 'curso': {
      const re = new RegExp(regla.buscar), evid = /LISTA DE ASISTENCIA|REGISTRO DE PARTICIPANTES|CONSTANCIA|RECONOCIMIENTO/;
      const firme = (x) => !NO_HECHO.test(x) && !PENDIENTE.test(x);
      let sinNombres = false;
      for (const d of docs) for (let i = 0; i < d.ls.length; i++) {
        if (!re.test(d.ls[i]) || !firme(d.ls[i])) continue;
        const cerca = d.ls.slice(Math.max(0, i - 15), i + 15);
        const prueba = cerca.find(x => evid.test(x) && firme(x));
        if (!prueba || !d.ls.slice(Math.max(0, i - 40), i + 40).some(x => /\b20(26|27)\b/.test(x))) continue;
        // Una lista sin nombres es un formato en blanco; la constancia lleva al menos uno
        const n = personas(d.ls.slice(Math.max(0, i - 15), i + 60).filter(x => x && !ctx.plantilla.has(x)));
        if (n >= (/CONSTANCIA|RECONOCIMIENTO/.test(prueba) ? 1 : 3)) return C('Hay lista de asistencia o constancia del curso.', { nota: 'Confirma vigencia (máximo 1 año).' });
        sinNombres = true;
      }
      return sinNombres ? REV('Encontré la lista de asistencia o constancia, pero sin nombres que se puedan leer. Si está en blanco, no cumple.')
                        : N('No encontré lista de asistencia ni constancia de este curso.');
    }
    default: return REV('Regla sin tipo.');
  }
}

// Portada: el título al inicio de un renglón (puede venir partido en varios) y el año cerca, en las primeras hojas
function evaluarPortada(regla, docs, ctx) {
  const num = ctx.unidad ? numeroUnidad(ctx.unidad) : null;
  const portadas = [];
  let enOtroAnexo = false;
  for (const d of docs) {
    const ls = d.ls.slice(0, 80).filter(Boolean);
    const i = ls.findIndex((l, k) => l.length <= 120 && /^PROGRAMA\b/.test(l) && /^PROGRAMA INTERNO DE PROTECCION CIVIL\b/.test(ls.slice(k, k + 4).join(' ')));
    if (i < 0) continue;
    // Un archivo que es otro anexo suele traer el mismo encabezado: no basta para dar por buena la portada
    if (d.anexoId && d.anexoId !== 'PORTADA' && Object.keys(d.anexosDentro || {}).length < 3) enOtroAnexo = true;
    else portadas.push(ls.slice(Math.max(0, i - 6), i + 14).join('\n'));
  }
  if (!portadas.length && enOtroAnexo) return REV('El encabezado del programa aparece en un archivo reconocido como otro anexo: confirma que exista la portada.');
  if (!portadas.length) return N('No encontré la portada.');
  const conAnio = portadas.filter(t => new RegExp(`\\b${ctx.anio}\\b`).test(t));
  if (!conAnio.length) return N(`La portada no dice ${ctx.anio}.`);
  if (num && !conAnio.some(t => new RegExp(`\\b0*${num}\\b`).test(t))) return N('La portada no dice el número de la unidad.');
  return C('Portada con año y unidad.', regla.firma ? { firma: true } : {});
}

// Texto adaptado: menciona la unidad, su número o a alguien de la UIPC (no solo el texto del documento rector)
function adaptado(ls, ctx) {
  const t = ls.slice(0, 400).join('\n');
  if (conBlancos(ls.slice(0, 400))) return false;
  if (RE_PERSONA.test(t)) return true;
  const num = ctx.unidad ? numeroUnidad(ctx.unidad) : null;
  // «UMF 23», «HGZ/MF No. 2», «Unidad de Medicina Familiar 23», «Tienda 5», «Guardería No. 12»…
  if (num) return new RegExp(`\\b(UMF|UMAA|HGZ|HGSZ|HGR|UMAE|UNIDAD|HOSPITAL|CLINICA|TIENDA|GUARDERIA|VELATORIO|CENTRO|CSS|SUBDELEGACION|DELEGACION|DEPORTIVA|TEATRO|ALMACEN|N[°º]|NO\\.|NUM\\.)(/[A-Z]+)?( [A-Z.]+){0,6}\\s*[#°º]?\\s*0*${num}\\b`).test(t);
  // Sin número («Subdelegación Torreón»): el nombre completo en un mismo renglón
  const partes = normalizar(ctx.unidad || '').split(/[^A-Z]+/).filter(x => x.length >= 4);
  return partes.length > 0 && ls.slice(0, 400).some(l => partes.every(x => l.includes(x)));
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
    const r = evaluar({ titulo: re, anexos: ['P'], tipo: 'valores', min: 3, compartido: true }, { opcional: false }, docs, ctx);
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
  const { general = [], areas = [] } = reglas.plantilla || {};
  ctx = { anio: 2027, ...ctx, plantilla: new Set([...general, ...areas]), plantillaEquipo: new Set(general),
          mantenimientos: new RegExp(Object.values(reglas.grupos).flat().filter(r => r.tipo === 'mantenimiento').map(r => r.buscar).join('|') || '$^') };
  const todos = Object.values(reglas.grupos).flat().map(r => r.titulo).filter(Boolean);
  // Los temas del plan de continuidad («RECURSOS HUMANOS»…) solo cortan dentro de ese plan: en un acta son un cargo
  const rePco = new RegExp(`^(?:${Object.values(reglas.pco?.subtemas || {}).join('|') || '$^'})`);
  const reTodos = new RegExp(todos.map(t => `(?:${t})`).join('|'));
  const docs = archivos.filter(a => a.texto && a.texto.length > 50).map(a => {
    const ls = quitarNumeroDeLista(lineas(a.texto), (t) => reTodos.test(t));
    const cuenta = {}; for (const l of ls) if (l) cuenta[l] = (cuenta[l] || 0) + 1;
    // Una línea que se repite 4 o más veces es etiqueta de formato («Cantidad», «Funciona»…)
    const repetidas = new Set(Object.keys(cuenta).filter(l => cuenta[l] >= 4));
    const tit = titulos(ls);
    const donde = a.anexoId === 'P' ? 0 : ls.findIndex(l => /PLAN DE CONTINUIDAD/.test(l)), pco = donde < 0 ? Infinity : donde;
    const cortes = ls.map((l, i) => (l && l.length <= 120 && !/^\d+ /.test(l) && (reTodos.test(l) || (i > pco && rePco.test(l)))) || tit.some(t => t.i === i) ? i : -1).filter(i => i >= 0);
    return { ls, tit, cortes, repetidas, anexoId: a.anexoId, anexosDentro: { ...a.anexosEnTexto, ...a.anexosEnPaginas } };
  });
  const indicadores = Object.fromEntries(cedula.grupos.flatMap(g => g.indicadores.map(i => [i.id, i])));
  const detalle = {};
  // Anexos que sirven a varios indicadores distintos. En calendario y mantenimiento es el mismo formato
  // con varias actividades, así que ahí el archivo completo sí alcanza para decidir.
  const usos = {};
  for (const r of Object.values(reglas.grupos).flat()) if (!['calendario', 'mantenimiento'].includes(r.tipo)) for (const x of r.anexos || []) usos[x] = (usos[x] || 0) + 1;
  for (const lista of Object.values(reglas.grupos)) {
    for (const regla of lista) {
      if (regla.tipo === 'pco') { if (docs.length) Object.assign(detalle, evaluarPco(reglas, docs, ctx)); continue; }
      const ind = indicadores[regla.id];
      if (!ind) continue;
      detalle[regla.id] = docs.length ? evaluar({ ...regla, compartido: (regla.anexos || []).some(x => usos[x] > 1) }, ind, docs, ctx) : REV('No hay archivos con texto.');
    }
  }
  for (const id of Object.keys(indicadores)) if (!detalle[id]) detalle[id] = REV('Sin regla automática.');
  const respuestas = Object.fromEntries(Object.entries(detalle).filter(([, d]) => d.valor).map(([id, d]) => [id, d.valor]));
  const porRevisar = Object.keys(detalle).filter(id => !detalle[id].valor);
  const aut = ctx.autorizacion || { aplica: false, cumple: null };
  const t = totales(cedula, respuestas, aut);
  const conFirma = Object.keys(detalle).filter(id => detalle[id].firma && detalle[id].valor === 'C');
  return { respuestas, detalle, porRevisar, conFirma, minimo: t.minimo, maximo: t.maximo,
           estatus: t.estatus, resultado: t.resultado, version: reglas.version };
}

/**
 * Mínimo (lo por revisar cuenta 0) y máximo (todo lo por revisar cumple) a partir de las respuestas.
 * Con la autorización local sin contestar, el mínimo es 0 (regla oficial) y el máximo supone que sí la tiene.
 */
export function totales(cedula, respuestas, aut = { aplica: false, cumple: null }) {
  const todo = { ...respuestas };
  for (const g of cedula.grupos) for (const i of g.indicadores) todo[i.id] ||= 'C';
  const min = calificar(cedula, respuestas, aut);
  const max = calificar(cedula, todo, { ...aut, cumple: aut.cumple ?? true });
  return { minimo: min.porcentaje, maximo: max.porcentaje, sinBloqueo: min.sinBloqueo, bloqueado: min.bloqueado,
           faltaAutorizacion: !!aut.aplica && aut.cumple == null, estatus: min.estatus, resultado: min.resultado };
}

/**
 * Lo guardado en la base, listo para mostrar: los totales se vuelven a calcular con las respuestas (no se
 * confía en los números guardados) y se descarta lo que no tenga la forma esperada.
 */
export function leerGuardada(a, cedula, aut) {
  if (!a || typeof a !== 'object') return null;
  const ids = cedula.grupos.flatMap(g => g.indicadores.map(i => i.id));
  const respuestas = {}, detalle = {};
  for (const id of ids) {
    const v = a.respuestas?.[id], d = a.detalle?.[id];
    if (['C', 'N', 'NA'].includes(v)) respuestas[id] = v;
    const o = d && typeof d === 'object' ? d : {};
    detalle[id] = { ...o, v: respuestas[id] || '?', m: String(o.m || 'Sin motivo guardado.').slice(0, 200) };
  }
  const { porcentaje, ...resto } = a;
  return { ...resto, ...totales(cedula, respuestas, aut), respuestas, detalle,
           conFirma: ids.filter(id => detalle[id].f && respuestas[id] === 'C'), porRevisar: ids.filter(id => !respuestas[id]) };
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
