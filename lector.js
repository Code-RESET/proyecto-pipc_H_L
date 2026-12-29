/* =====================================================================
   Lector de archivos del PIPC · Fase 2 (B-1) · Evaluador PIPC v0.13.1
   ---------------------------------------------------------------------
   Lee .docx, .xlsx y .pdf DENTRO DEL NAVEGADOR. Ningún archivo se envía
   a internet ni se guarda: el texto vive solo en la memoria de la pestaña.

   Las librerías (JSZip y pdf.js) se reciben como parámetro ("libs").
   Así este mismo archivo funciona en el navegador y en las pruebas de Node.
   ===================================================================== */

export const LIMITE_MB = 50;        // Word, Excel y PDF con texto
export const LIMITE_MB_PDF = 250;   // un PIPC escaneado completo puede pesar más de 100 MB

/* ---------- 1) Normalizar texto ----------
   Quita acentos, pasa a MAYÚSCULAS y junta espacios. Así "Carta de
   Corresponsabilidad" y "CARTA DE CORRESPONSABILIDAD" se comparan igual. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/\s+/g, ' ').trim();
}

// Para nombres de archivo: minúsculas, sin acentos, y . _ - como espacios.
export function normalizarNombre(nombre) {
  return String(nombre ?? '')
    .replace(/\.[a-z0-9]+$/i, '')               // quita la extensión
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[._\-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extension(nombre) {
  const m = /\.([a-z0-9]+)$/i.exec(nombre || '');
  return m ? m[1].toLowerCase() : '';
}

/* ---------- 2) Utilidades de XML ----------
   Word y Excel por dentro son un .zip con archivos XML. */
const ENTIDADES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' };
export const decodificarXml = (s) => s.replace(/&(lt|gt|quot|apos|amp);/g, m => ENTIDADES[m])
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

/* ---------- 3) Word (.docx) ----------
   El texto está en word/document.xml dentro de etiquetas <w:t>.
   También leemos encabezados y pies (ahí suele estar el año), notas al pie,
   notas finales y comentarios. Las imágenes (word/media) se cuentan: no se leen. */
export function textoDeWordXml(xml) {
  const limpio = xml
    .replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '')       // cuadros de texto: Word guarda 2 copias; se lee una
    // <w:del .../> sin contenido = solo se borró el salto de párrafo. Se quita primero: si se toma como
    // apertura, se pierde todo el texto vigente hasta el siguiente </w:del>.
    .replace(/<w:del(?:\s[^>]*)?\/>/g, '')
    .replace(/<w:del(?:\s[^>]*)?>[\s\S]*?<\/w:del>/g, '');        // texto borrado con control de cambios: no cuenta
  // Solo cuenta el texto dentro de <w:t>. Lo demás (posición de imágenes, «left», medidas) no es texto del documento.
  let out = '';
  for (const m of limpio.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/w:p>|<w:br(?:\s[^>]*)?\/>|<w:tab(?:\s[^>]*)?\/>|<\/w:tc>/g)) {
    if (m[1] !== undefined) out += m[1];
    else if (m[0] === '</w:tc>' || m[0].startsWith('<w:tab')) out += '\t';  // celda de tabla o tabulador
    else out += '\n';                                                       // fin de párrafo o salto (también de página)
  }
  return decodificarXml(out).replace(/\n{3,}/g, '\n\n').trim();
}

export async function leerDocx(buffer, { JSZip }) {
  const zip = await JSZip.loadAsync(buffer);
  if (!zip.file('word/document.xml')) throw new Error('No es un Word válido (falta word/document.xml).');
  const leer = async (n) => textoDeWordXml(await zip.file(n).async('string'));
  const nombres = Object.keys(zip.files);
  const de = (re) => nombres.filter(n => re.test(n)).sort();
  const cuerpo = await leer('word/document.xml');
  const notas = [];
  for (const n of de(/^word\/(footnotes|endnotes)\.xml$/)) notas.push(await leer(n));
  const encabezados = [];
  for (const n of de(/^word\/(header|footer)\d*\.xml$/)) encabezados.push(await leer(n));
  const comentarios = zip.file('word/comments.xml') ? await leer('word/comments.xml') : '';
  const imagenes = de(/^word\/media\/[^/]+$/).length;
  const texto = [cuerpo, ...notas, ...encabezados, comentarios && `[Comentarios del Word]\n${comentarios}`]
    .filter(Boolean).join('\n\n');
  return { texto, hojas: null, paginas: null, encabezados: encabezados.filter(Boolean).join('\n'),
           imagenes, cuerpoCaracteres: cuerpo.replace(/\s/g, '').length };
}

/* ---------- 4) Excel (.xlsx) ----------
   Lector propio con JSZip (no usamos la versión de SheetJS de npm porque
   tiene vulnerabilidades conocidas). Devuelve cada hoja con sus celdas:
   { nombre, celdas: { A1: 'valor', ... }, texto }.
   - Las fechas (número de serie con formato de fecha) se convierten a dd/mm/aaaa.
   - Las hojas ocultas no se leen (se avisa).
   - Fórmulas sin valor guardado y errores (#DIV/0!, #N/A…) se cuentan para avisar. */
function atributo(tag, nombre) {
  const m = new RegExp(`\\s${nombre}="([^"]*)"`).exec(tag);
  return m ? decodificarXml(m[1]) : null;
}
// Texto de un <si> o de una celda inlineStr; sin la guía fonética japonesa (<rPh>)
const textoDeT = (xml) => decodificarXml((xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  .match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<\/?t(?:\s[^>]*)?>/g, '')).join(''));

// Formatos de número que son fecha: 14–22 y 45–47 integrados, o personalizados con d, a/y, o m sin horas
export function esFormatoFecha(id, codigo) {
  if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47)) return true;
  if (!codigo) return false;
  const c = codigo.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
  return /[dy]/i.test(c) || (/m/i.test(c) && !/[hs]/i.test(c));
}
export function fechaDeSerie(serie, base1904 = false) {
  const ms = (base1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) + Math.round(serie * 86400) * 1000;
  const d = new Date(ms), dos = (n) => String(n).padStart(2, '0');
  const f = `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  return serie % 1 ? `${f} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}` : f;
}

export async function leerXlsx(buffer, { JSZip }) {
  const zip = await JSZip.loadAsync(buffer);
  const wb = zip.file('xl/workbook.xml');
  if (!wb) throw new Error('No es un Excel válido (falta xl/workbook.xml).');
  const wbXml = await wb.async('string');
  const base1904 = /<workbookPr\b[^>]*\sdate1904="(1|true)"/.test(wbXml);

  // Textos compartidos: Excel guarda cada texto una sola vez y las celdas apuntan a su número.
  // <si/> vacío también ocupa un lugar (si se salta, todos los textos siguientes se recorren).
  const compartidos = [];
  const ss = zip.file('xl/sharedStrings.xml');
  if (ss) {
    for (const si of (await ss.async('string')).match(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g) || []) {
      compartidos.push(si.endsWith('/>') ? '' : textoDeT(si));
    }
  }

  // Estilos: qué estilo de celda (s="N") es una fecha
  const estiloFecha = [];
  const st = zip.file('xl/styles.xml');
  if (st) {
    const xml = await st.async('string');
    const propios = {};
    for (const f of xml.match(/<numFmt\b[^>]*>/g) || []) propios[+atributo(f, 'numFmtId')] = atributo(f, 'formatCode');
    const xfs = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(xml)?.[0] || '';
    for (const xf of xfs.match(/<xf\b[^>]*>/g) || []) {
      const id = +(atributo(xf, 'numFmtId') || 0);
      estiloFecha.push(esFormatoFecha(id, propios[id]));
    }
  }

  // Relación hoja → archivo
  const rels = {};
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string') || '';
  for (const r of relsXml.match(/<Relationship\b[^>]*>/g) || []) {
    rels[atributo(r, 'Id')] = atributo(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  }

  const hojas = [], hojasOcultas = [], errores = [];
  let formulasSinValor = 0;
  for (const s of wbXml.match(/<sheet\b[^>]*>/g) || []) {
    const nombre = atributo(s, 'name');
    if (/hidden/i.test(atributo(s, 'state') || '')) { hojasOcultas.push(nombre); continue; }
    const ruta = rels[atributo(s, 'r:id')];
    const archivo = ruta && zip.file(ruta);
    if (!archivo) continue;
    const xml = await archivo.async('string');
    const celdas = {};
    for (const c of xml.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
      const ref = atributo(c, 'r');
      const tipo = atributo(c, 't');
      const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c)?.[1];
      let valor = null;
      if (v == null && /<f\b/.test(c) && tipo !== 'inlineStr') { formulasSinValor++; continue; }
      if (tipo === 's' && v != null) valor = compartidos[+v] ?? '';
      else if (tipo === 'inlineStr') valor = textoDeT(c);
      else if (tipo === 'b' && v != null) valor = v === '1' ? 'VERDADERO' : 'FALSO';
      else if (tipo === 'e' && v != null) { valor = decodificarXml(v); errores.push(`${nombre}!${ref}`); }
      else if (v != null) {
        valor = decodificarXml(v);
        const estilo = +(atributo(c, 's') || 0);
        if ((!tipo || tipo === 'n') && estiloFecha[estilo] && isFinite(+valor) && +valor > 0) valor = fechaDeSerie(+valor, base1904);
      }
      if (ref && valor !== null && valor !== '') celdas[ref] = valor;
    }
    const texto = Object.values(celdas).join('\n');
    hojas.push({ nombre, celdas, texto });
  }
  return { texto: hojas.map(h => `[${h.nombre}]\n${h.texto}`).join('\n\n'), hojas, paginas: null,
           excel: { hojasOcultas, formulasSinValor, errores } };
}

/* ---------- 5) PDF ----------
   pdf.js saca el texto de cada página. Se decide POR PÁGINA: una página con
   menos de 50 letras es un escaneo (foto del papel) aunque traiga un folio o sello.
   - todas así → 'escaneado' · algunas → 'Leído en parte' con OCR solo de esas páginas. */
export const MIN_LETRAS_PAGINA = 50;
// pdfOpciones: rutas locales de los decodificadores wasm (JPEG2000/JBIG2 de algunos escáneres) y de las fuentes estándar
export async function leerPdf(buffer, { pdfjs, pdfOpciones = {} }) {
  // verbosity 0: solo errores.
  const tarea = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0, ...pdfOpciones });
  const paginasTexto = [];
  let numPages = 0;
  try {
    const doc = await tarea.promise;
    numPages = doc.numPages;
    for (let i = 1; i <= numPages; i++) {
      const pagina = await doc.getPage(i);
      const contenido = await pagina.getTextContent();
      paginasTexto.push(contenido.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').trim());
    }
  } finally {
    await tarea.destroy(); // libera memoria aunque el PDF falle a la mitad (dañado o con contraseña)
  }
  const paginasSinTexto = [];
  paginasTexto.forEach((t, i) => { if (t.replace(/\s/g, '').length < MIN_LETRAS_PAGINA) paginasSinTexto.push(i + 1); });
  const escaneado = paginasSinTexto.length === numPages;
  return { texto: paginasTexto.join('\n\n').trim(), paginasTexto, hojas: null, paginas: numPages,
           escaneado, paginasSinTexto: escaneado ? [] : paginasSinTexto };
}

/* ---------- 6) Reconocer el anexo ----------
   Se revisan el NOMBRE del archivo y el TÍTULO dentro del texto, por separado.
   - Nombre: gana el patrón que aparece más a la izquierda del nombre
     («Evaluación de daños y mantenimiento» → daños, no mantenimiento).
   - Contenido: el título que aparece primero en el inicio del documento.
   - Si los dos dicen cosas distintas, se avisa: «Revisar: el nombre dice X, el contenido dice Y».
   Devuelve { anexoId, por, porNombre, porContenido }. */
export function anexoPorNombre(nombreArchivo, anexos) {
  const n = normalizarNombre(nombreArchivo);
  let mejor = null;
  for (const a of anexos) {
    const m = new RegExp(a.nombreArchivo, 'i').exec(n);
    if (m && (!mejor || m.index < mejor.pos)) mejor = { id: a.id, pos: m.index };
  }
  return mejor?.id || null;
}
export function anexoPorContenido(texto, anexos) {
  // Solo el inicio del documento, que es donde va el título. Gana el que aparece primero.
  const inicio = normalizar(texto).slice(0, 1500);
  let mejor = null;
  for (const a of anexos) {
    const m = new RegExp(a.titulo).exec(inicio);
    if (m && (!mejor || m.index < mejor.pos)) mejor = { id: a.id, pos: m.index };
  }
  return mejor?.id || null;
}
export function detectarAnexo(nombreArchivo, texto, anexos) {
  const porNombre = anexoPorNombre(nombreArchivo, anexos);
  const porContenido = texto ? anexoPorContenido(texto, anexos) : null;
  const anexoId = porNombre || porContenido;
  return { anexoId, por: porNombre ? 'nombre' : porContenido ? 'contenido' : null, porNombre, porContenido };
}

/* ---------- 6a) Listas de cotejo, formatos vacíos o de ejemplo, año y unidad ----------
   Son AVISOS para el evaluador: la app no rechaza nada por su cuenta. */
const RE_COTEJO = /LISTA DE COTEJO|\bNO ACEPTADO\b|METODO DE SUPERVISION|REVISION RAPIDA|CEDULA DE EVALUACION (DEL? )?(PIPC|PROGRAMA INTERNO)|MECANISMO DE REVISION|RECEPCION DE(L)? (PIPC|PROGRAMA INTERNO)/;
const RE_RENGLON_INDICE = /^(ANEXO|APENDICE)\b|^\d{1,2}(\.\d{1,2})*[.)]?\s+[A-Z]|\.{4,}|\D\s\d{1,3}$/;
export function esListaCotejo(texto, ext, anexos) {
  const t = normalizar(texto);
  // Las primeras hojas, sin los renglones de índice: un PIPC puede citar «Anexo Z. Lista de cotejo ... 45» y no por eso es una
  const inicio = normalizar(String(texto || '').split('\n').filter(l => !RE_RENGLON_INDICE.test(normalizar(l))).join('\n').slice(0, 2500)).slice(0, 1500);
  if (RE_COTEJO.test(inicio)) return true;
  // Un Excel que nombra muchos anexos y tiene columnas tipo CONCEPTO / SÍ / NO es una lista, no un anexo
  if (ext === 'xlsx' || ext === 'xlsm') {
    const distintos = anexos.filter(a => a.id !== 'PORTADA' && new RegExp(a.titulo).test(t)).length;
    if (distintos >= 6 && /\bCONCEPTO\b|\bCUMPLE\b|\bSI\b.{0,20}\bNO\b/.test(t)) return true;
  }
  return false;
}

const RE_EJEMPLO = [
  [/(?<!POR )(?<!COMO )\bEJEMPLO\b/, 'dice «EJEMPLO»'],
  [/X{4,}/, 'tiene «XXXX»'],
  [/NOMBRE DE LA UNIDAD/, 'dice «NOMBRE DE LA UNIDAD»'],
  [/\bLLENAR\b|\bA LLENAR\b|\bPOR LLENAR\b/, 'dice «LLENAR»']
];
export function avisosFormato(texto, anexoId, { minimo = 300 } = {}) {
  const avisos = [];
  const t = normalizar(texto);
  const letras = t.replace(/[\s\t]/g, '').length;
  const encontrado = RE_EJEMPLO.filter(([re]) => re.test(t)).map(([, d]) => d);
  if (encontrado.length) avisos.push(`Formato vacío o de ejemplo: ${encontrado.join(', ')}.`);
  else if (anexoId && letras < minimo) avisos.push(`Formato casi vacío (${letras} letras): revisa que esté lleno.`);
  return avisos;
}

// Número de la unidad a partir de su nombre («UMAA 90 Torreón» → 90)
export const numeroUnidad = (nombre) => (/\b(\d{1,4})\b/.exec(normalizar(nombre).replace(/\b20\d\d\b/g, '')) || [])[1] || null;
const RE_UNIDAD = /\b(UNIDAD (?:MEDICA DE ATENCION|DE ATENCION MEDICA) AMBULATORIA|UNIDAD DE MEDICINA FAMILIAR|UNIDAD MEDICA DE ALTA ESPECIALIDAD|HOSPITAL GENERAL (?:DE ZONA|DE SUBZONA|REGIONAL)(?: CON MEDICINA FAMILIAR)?|UMF|UMAA|HGZ|HGSZ|HGR|UMAE|CSS|GUARDERIA)\b\.?\s*(?:NO\.?|NUM\.?|NUMERO|N°|N\.°|#)?\s*(\d{1,4})\b/g;

/* Año y unidad: solo en lugares concretos (encabezado y pie, portada = primeros 3 000 caracteres,
   y la fecha de la carta). En el cuerpo puede haber menciones legítimas de 2026 (oficios de
   referencia) o de otras unidades (punto de reunión, apoyo). */
export function avisosAnioUnidad({ texto, encabezados, anexoId }, { anio = 2027, unidad } = {}) {
  const avisos = [];
  const zonas = [['el encabezado o pie', normalizar(encabezados)], ['la portada', normalizar(texto).slice(0, 3000)]];
  for (const [donde, t] of zonas) {
    if (!t) continue;
    const anios = [...new Set(t.match(/\b20[1-3]\d\b/g) || [])];
    if (anios.length && !anios.includes(String(anio))) avisos.push(`Revisar año: ${donde} dice ${anios.join(', ')}, no ${anio}.`);
  }
  if (anexoId === 'CARTA') {
    const t = normalizar(texto);
    const fechas = t.match(/\b\d{1,2} DE [A-Z]+ DE(L)? (20\d\d)\b/g) || [];
    if (fechas.length && !fechas.some(f => f.endsWith(String(anio)))) avisos.push(`La fecha de la carta no es de ${anio} (${fechas[0].toLowerCase()}).`);
  }
  const num = unidad ? numeroUnidad(unidad) : null;
  if (num) {
    const t = normalizar(encabezados) + '\n' + normalizar(texto).slice(0, 3000);
    const vistas = [...t.matchAll(RE_UNIDAD)].map(m => ({ txt: `${m[1]} ${m[2]}`, n: String(+m[2]) }));
    if (vistas.length && !vistas.some(v => v.n === String(+num))) {
      avisos.push(`Revisar unidad: el documento dice ${[...new Set(vistas.map(v => v.txt))].slice(0, 3).join(', ')}; la evaluación es de ${unidad}.`);
    }
  }
  return avisos;
}

/* ---------- 6b) Anexos DENTRO de un documento (un PIPC completo en un solo Word o PDF) ----------
   Se revisa párrafo por párrafo:
   - Un párrafo es «título» si es corto (≤ 120 caracteres) y el título del anexo aparece al inicio,
     después de la numeración («4.3.1», «ANEXO C», «III.»).
   - El índice («Contenido») se reconoce porque junta muchos títulos de anexos distintos en poco texto;
     esos títulos no cuentan.
   - Un anexo cuenta como presente solo si después de su título hay contenido (no solo otro título).
   - Un título sin texto después (tabla incrustada, imagen) se reporta aparte: «revisar a mano».
   - La portada se busca por «Misión… Visión» en la primera parte del documento.
   Devuelve { enTexto: { ID: [párrafos] }, soloTitulo: { ID: [párrafos] }, indice: { desde, hasta } | null }. */
const PREFIJO_TITULO = /^(?:(?:ANEXO\s+[A-Z](?:[ .]?\d+)*\.?|[IVX]+\.|\d+(?:\.\d+)*\.?|[A-Z]\))\s*)+/;

export function anexosEnTexto(texto, anexos, { minContenido = 200, hueco = 300, minIndice = 6 } = {}) {
  const regex = anexos.filter(a => a.id !== 'PORTADA').map(a => [a.id, new RegExp(a.titulo)]);
  const cand = []; let pos = 0;
  String(texto || '').split('\n').forEach((p, i) => {
    const n = normalizar(p);
    if (n && n.length <= 120) {
      const resto = n.replace(PREFIJO_TITULO, '');
      for (const [id, re] of regex) {
        const m = re.exec(resto);
        if (m && m.index <= 30) { cand.push({ i, pos, fin: pos + n.length, id }); break; }
      }
    }
    pos += n.length + 1;
  });
  // Índice: una racha de títulos seguidos, casi sin texto entre uno y otro, con muchos anexos distintos
  const enIndice = new Set();
  for (let k = 0; k < cand.length;) {
    let j = k;
    while (j + 1 < cand.length && cand[j + 1].pos - cand[j].fin <= hueco) j++;
    const ids = new Set(cand.slice(k, j + 1).map(c => c.id));
    if (ids.size >= minIndice) for (let x = k; x <= j; x++) enIndice.add(x);
    k = j + 1;
  }
  const validos = cand.filter((_, k) => !enIndice.has(k));
  const enTexto = {}, soloTitulo = {};
  validos.forEach((c, k) => {
    const siguiente = k + 1 < validos.length ? validos[k + 1].pos : pos;
    if (siguiente - c.fin >= minContenido) (enTexto[c.id] ||= []).push(c.i + 1);
    else (soloTitulo[c.id] ||= []).push(c.i + 1);
  });
  for (const id of Object.keys(soloTitulo)) if (enTexto[id]) delete soloTitulo[id];
  const portada = anexos.find(a => a.id === 'PORTADA');
  if (portada && new RegExp(portada.titulo).test(normalizar(texto).slice(0, 20000))) enTexto.PORTADA = [1];
  const idx = [...enIndice].map(k => cand[k].i + 1);
  return { enTexto, soloTitulo, indice: idx.length ? { desde: Math.min(...idx), hasta: Math.max(...idx) } : null };
}

/* ---------- 7) Leer un archivo cualquiera ----------
   Nunca lanza error: siempre devuelve un resultado con "estado".
   estado: 'leido' | 'parcial' | 'escaneado' | 'imagen' | 'no_soportado' | 'error'
   contexto (opcional): { anio, unidad } de la evaluación, para avisar año o unidad distintos.
   avisos: lista de textos para el evaluador (no cambian el estado). */
export async function analizarArchivo(nombre, tamano, obtenerBuffer, anexos, libs, contexto = {}) {
  const base = { nombre, tamano, ext: extension(nombre), texto: '', hojas: null, paginas: null };
  const nombreDe = (id) => anexos.find(a => a.id === id)?.nombre || id;
  const conAnexo = (r) => {
    const avisos = [...(r.avisos || [])];
    if (r.texto && esListaCotejo(r.texto, base.ext, anexos)) {
      return { ...r, anexoId: null, por: 'cotejo', porNombre: anexoPorNombre(nombre, anexos), porContenido: null,
               avisos: ['Es una lista de cotejo, concentrado u hoja de observaciones: no es un anexo del PIPC.', ...avisos] };
    }
    const d = detectarAnexo(nombre, r.texto, anexos);
    let extra = {};
    // Word y PDF con texto: además, buscar anexos dentro (un PIPC completo puede venir en un solo archivo).
    // Excel no: una lista de cotejo menciona todos los anexos y no es ninguno.
    if (r.texto && (base.ext === 'docx' || base.ext === 'pdf')) {
      const { enTexto, soloTitulo, indice } = anexosEnTexto(r.texto, anexos);
      if (Object.keys(enTexto).length || Object.keys(soloTitulo).length) extra = { anexosEnTexto: enTexto, anexosSoloTitulo: soloTitulo, indice };
    }
    const dentro = Object.keys(extra.anexosEnTexto || {});
    const completo = dentro.length >= 3; // un PIPC completo: no se compara nombre contra contenido
    if (!d.anexoId && dentro.length === 1) Object.assign(d, { anexoId: dentro[0], por: 'contenido', porContenido: dentro[0] });
    if (d.porNombre && d.porContenido && d.porNombre !== d.porContenido && !completo) {
      avisos.push(`Revisar: el nombre dice «${nombreDe(d.porNombre)}», el contenido dice «${nombreDe(d.porContenido)}».`);
    }
    if (r.texto && !completo && ['leido', 'parcial'].includes(r.estado)) avisos.push(...avisosFormato(r.texto, d.anexoId));
    if (r.texto) avisos.push(...avisosAnioUnidad({ texto: r.texto, encabezados: r.encabezados, anexoId: d.anexoId }, contexto));
    return { ...r, ...extra, ...d, avisos };
  };
  try {
    const limite = base.ext === 'pdf' ? LIMITE_MB_PDF : LIMITE_MB;
    if (tamano > limite * 1024 * 1024) return conAnexo({ ...base, estado: 'error', detalle: `Archivo de más de ${limite} MB.` });
    switch (base.ext) {
      case 'docx': {
        const r = await leerDocx(await obtenerBuffer(), libs);
        const img = r.imagenes ? `${r.imagenes} ${r.imagenes > 1 ? 'imágenes' : 'imagen'} sin leer (firmas, planos, fotos): revisar a mano.` : '';
        // Word que es solo una foto o un escaneo pegado: no hay texto que evaluar
        if (r.imagenes && r.cuerpoCaracteres < 200) {
          return conAnexo({ ...base, ...r, estado: 'imagen',
            detalle: `Word casi sin texto con ${img} Evaluación manual (o guárdalo como PDF y usa «Leer con OCR»).` });
        }
        return conAnexo({ ...base, ...r, estado: 'leido', detalle: img });
      }
      case 'xlsx': case 'xlsm': {
        const r = await leerXlsx(await obtenerBuffer(), libs);
        const { hojasOcultas, formulasSinValor, errores } = r.excel;
        const avisos = [];
        if (hojasOcultas.length) avisos.push(`${hojasOcultas.length} hoja(s) oculta(s) no se leyeron: ${hojasOcultas.join(', ')}.`);
        if (formulasSinValor) avisos.push(`${formulasSinValor} fórmula(s) sin resultado guardado: abre el archivo en Excel, guárdalo y vuelve a cargarlo.`);
        if (errores.length) avisos.push(`${errores.length} celda(s) con error de fórmula (#DIV/0!, #N/A…): ${errores.slice(0, 5).join(', ')}${errores.length > 5 ? '…' : ''}.`);
        return conAnexo({ ...base, ...r, estado: 'leido', avisos });
      }
      case 'pdf': {
        const r = await leerPdf(await obtenerBuffer(), libs);
        const estado = r.escaneado ? 'escaneado' : r.paginasSinTexto.length ? 'parcial' : 'leido';
        return conAnexo({ ...base, ...r, estado,
          detalle: estado === 'escaneado' ? 'PDF escaneado: sin texto. Usa «Leer con OCR» o evalúalo a mano.'
            : estado === 'parcial' ? `${r.paginasSinTexto.length} de ${r.paginas} págs. sin texto (${r.paginasSinTexto.length > 1 ? 'págs.' : 'pág.'} ${rangos(r.paginasSinTexto)}): usa el botón de OCR.` : '' });
      }
      case 'jpg': case 'jpeg': case 'png':
        return conAnexo({ ...base, estado: 'imagen', detalle: 'Imagen: evaluación manual (por ejemplo, croquis).' });
      case 'doc': case 'xls':
        return conAnexo({ ...base, estado: 'no_soportado', detalle: `Formato antiguo .${base.ext}: guárdalo como .${base.ext}x y vuelve a cargarlo.` });
      default:
        return conAnexo({ ...base, estado: 'no_soportado', detalle: 'Formato no soportado.' });
    }
  } catch (err) {
    // Mensaje claro para el evaluador; el detalle técnico queda en "tecnico" (consola y registro de errores).
    const tecnico = String(err?.message || err);
    const detalle = /zip|central directory/i.test(tecnico)
      ? `El archivo está dañado o no es un .${base.ext} real. Ábrelo en Office, guárdalo de nuevo y vuelve a cargarlo.`
      : /password|encrypt/i.test(tecnico) ? 'El archivo tiene contraseña. Quítala y vuelve a cargarlo.'
      : 'No se pudo leer el archivo.';
    return conAnexo({ ...base, estado: 'error', detalle, tecnico });
  }
}

/* ---------- 8) OCR de PDF escaneados (Fase 2.1) ----------
   Convierte cada página en imagen con pdf.js y la "lee" con Tesseract
   (modelo en español incluido en vendor/). Todo corre en esta computadora.
   - libs: { pdfjs, Tesseract }
   - crearCanvas(ancho, alto): lo pone el navegador
   - rutas: dónde están worker, core y modelo de idioma (dentro de la app)
   - paginas: lista de páginas a leer (por omisión, todas). Sirve para continuar
     un OCR cancelado o para leer solo las páginas escaneadas de un PDF mixto.
   - maxPixeles: tope por imagen (~25 MP). Un plano A0 a 300 dpi serían 139 MP
     y puede tumbar la pestaña: se baja la resolución y se avisa «plano».
   Si una página falla, se anota y se sigue con las demás.
   Devuelve { porPagina: [{ n, texto, confianza, anexoId }], paginasFallidas, paginasPlano, total, cancelado, segundos }.
   Para el texto y las estadísticas, usa resumirOcr(). */
export const MAX_PIXELES_OCR = 25e6;
export function escalaOcr(ancho, alto, dpi = 300, maxPixeles = MAX_PIXELES_OCR) {
  const escala = dpi / 72;
  const px = ancho * alto * escala * escala;
  return px <= maxPixeles ? { escala, reducida: false } : { escala: Math.sqrt(maxPixeles / (ancho * alto)), reducida: true };
}

export async function ocrPdf(buffer, libs, { anexos, rutas, crearCanvas, dpi = 300, hilos = 2, paginas = null,
                                             maxPixeles = MAX_PIXELES_OCR, onProgreso = () => {}, cancelado = () => false }) {
  const { pdfjs, Tesseract, pdfOpciones = {} } = libs;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0, ...pdfOpciones });
  let doc;
  try { doc = await tarea.promise; } catch (err) { await tarea.destroy(); throw err; }
  const total = doc.numPages;
  const pendientes = (paginas || Array.from({ length: total }, (_, i) => i + 1)).filter(n => n >= 1 && n <= total);
  const scheduler = Tesseract.createScheduler();
  try {
    for (let i = 0; i < hilos; i++) {
      // oem 1 = solo LSTM (la red neuronal; es el modo más preciso)
      scheduler.addWorker(await Tesseract.createWorker('spa', 1, { ...rutas, gzip: true, cacheMethod: 'none' }));
    }
    const porPagina = [], paginasFallidas = [], paginasPlano = [], motivosFallo = [];
    const enCurso = new Set();
    let hechas = 0;
    const inicio = Date.now();
    const avance = () => {
      hechas++;
      const seg = (Date.now() - inicio) / 1000;
      onProgreso({ hechas, total: pendientes.length, restanteSeg: Math.round(seg / hechas * (pendientes.length - hechas)) });
    };
    for (const n of pendientes) {
      if (cancelado()) break;
      let imagen;
      try {
        // Imagen de la página (72 puntos = 1 pulgada en PDF), con tope de pixeles
        const pagina = await doc.getPage(n);
        const v1 = pagina.getViewport({ scale: 1 });
        const { escala, reducida } = escalaOcr(v1.width, v1.height, dpi, maxPixeles);
        if (reducida) paginasPlano.push(n);
        const vista = pagina.getViewport({ scale: escala });
        const canvas = crearCanvas(Math.round(vista.width), Math.round(vista.height));
        await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vista, canvas }).promise;
        imagen = await (canvas.convertToBlob ? canvas.convertToBlob({ type: 'image/png' })
          : new Promise(ok => canvas.toBlob(ok, 'image/png')));
        canvas.width = canvas.height = 0; // libera memoria
        pagina.cleanup();
      } catch (err) { paginasFallidas.push(n); motivosFallo.push({ n, motivo: String(err?.message || err) }); avance(); continue; }
      const trabajo = scheduler.addJob('recognize', imagen).then(({ data }) => {
        porPagina.push({ n, texto: data.text, confianza: Math.round(data.confidence),
                         anexoId: anexoPorContenido(data.text, anexos) });
      }, (err) => { paginasFallidas.push(n); motivosFallo.push({ n, motivo: String(err?.message || err) }); }).finally(avance);
      enCurso.add(trabajo); trabajo.finally(() => enCurso.delete(trabajo));
      if (enCurso.size >= hilos * 2) await Promise.race(enCurso); // no acumular cientos de imágenes en memoria
    }
    await Promise.all(enCurso);
    porPagina.sort((x, y) => x.n - y.n);
    return { porPagina, paginasFallidas: paginasFallidas.sort((x, y) => x - y), motivosFallo, paginasPlano, total,
             cancelado: porPagina.length + paginasFallidas.length < pendientes.length,
             segundos: Math.round((Date.now() - inicio) / 1000) };
  } finally {
    await scheduler.terminate();
    await tarea.destroy();
  }
}

/* Avisos sobre el texto que dio el OCR: los mismos que a un archivo con texto
   (año, otra unidad y, si no es un PIPC completo, formato vacío o de ejemplo). */
export function avisosOcr(texto, anexoId, contexto = {}, { completo = false } = {}) {
  if (!texto) return [];
  const limpio = texto.replace(/\[Página \d+[^\]]*\]/g, ' ');
  return [...(completo ? [] : avisosFormato(limpio, anexoId)), ...avisosAnioUnidad({ texto: limpio, anexoId }, contexto)];
}

/* Junta lo leído por OCR (de una o varias corridas) con el texto que el PDF ya traía.
   ocr: { [n]: { n, texto, confianza, anexoId } } · paginasTexto: texto de pdf.js por página (o null). */
export function resumirOcr(ocr, total, paginasTexto = null, faltantes = null) {
  const leidas = Object.values(ocr).sort((a, b) => a.n - b.n);
  const confs = leidas.map(p => p.confianza).sort((a, b) => a - b);
  const anexosEnPaginas = {};
  for (const p of leidas) if (p.anexoId) (anexosEnPaginas[p.anexoId] ||= []).push(p.n);
  const partes = [];
  for (let n = 1; n <= total; n++) {
    if (ocr[n]) partes.push(`[Página ${n} · OCR · confianza ${ocr[n].confianza} %]\n${ocr[n].texto}`);
    else if (paginasTexto?.[n - 1]) partes.push(`[Página ${n}]\n${paginasTexto[n - 1]}`);
  }
  const pendientes = (faltantes || Array.from({ length: total }, (_, i) => i + 1)).filter(n => !ocr[n]);
  return {
    texto: partes.join('\n\n'), paginas: total, paginasLeidas: leidas.length, paginasPendientes: pendientes,
    cancelado: pendientes.length > 0,
    confianzaMediana: confs.length ? confs[Math.floor(confs.length / 2)] : 0,
    paginasBajaConfianza: leidas.filter(p => p.confianza < 60).map(p => p.n), anexosEnPaginas
  };
}

// [1,2,3,7,8] -> "1-3, 7-8"
export function rangos(nums) {
  const out = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(i === j ? `${nums[i]}` : `${nums[i]}-${nums[j]}`); i = j;
  }
  return out.join(', ');
}

/* ---------- 9) Anexos que faltan ----------
   Cuenta el anexo de cada archivo y también los que el OCR encontró dentro de un PDF grande. */
// Solo cuentan los archivos que sí se pudieron abrir: uno dañado, con contraseña o .doc antiguo no prueba nada.
const ESTADOS_VALIDOS = ['leido', 'parcial', 'ocr', 'escaneado', 'imagen'];
export function anexosFaltantes(resultados, anexos) {
  const presentes = new Set(resultados.filter(r => ESTADOS_VALIDOS.includes(r.estado))
    .flatMap(r => [r.anexoId, ...Object.keys(r.anexosEnPaginas || {}), ...Object.keys(r.anexosEnTexto || {})]).filter(Boolean));
  return anexos.filter(a => !presentes.has(a.id));
}
