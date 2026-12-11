/* =====================================================================
   Lector de archivos del PIPC · Fase 2 (B-1) · Evaluador PIPC v0.3.0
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
   También leemos encabezados y pies, porque ahí suele estar el año. */
export function textoDeWordXml(xml) {
  return decodificarXml(
    xml.replace(/<w:del(?:\s[^>]*)?>[\s\S]*?<\/w:del>/g, '') // texto borrado con control de cambios: no cuenta
       .replace(/<w:tab(?:\s[^>]*)?\/>/g, '\t')
       .replace(/<\/w:p>/g, '\n')             // fin de párrafo = salto de línea
       .replace(/<w:br(?:\s[^>]*)?\/>/g, '\n')     // incluye saltos de página
       .replace(/<\/w:tc>/g, '\t')            // fin de celda de tabla = tabulador
       .replace(/<(?!\/?w:t[ >])[^>]+>/g, '')  // quita todas las etiquetas menos <w:t>
       .replace(/<\/?w:t[^>]*>/g, '')
  ).replace(/\n{3,}/g, '\n\n').trim();
}

export async function leerDocx(buffer, { JSZip }) {
  const zip = await JSZip.loadAsync(buffer);
  if (!zip.file('word/document.xml')) throw new Error('No es un Word válido (falta word/document.xml).');
  const partes = Object.keys(zip.files)
    .filter(n => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))
    .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));
  const textos = [];
  for (const n of partes) textos.push(textoDeWordXml(await zip.file(n).async('string')));
  return { texto: textos.filter(Boolean).join('\n\n'), hojas: null, paginas: null };
}

/* ---------- 4) Excel (.xlsx) ----------
   Lector propio con JSZip (no usamos la versión de SheetJS de npm porque
   tiene vulnerabilidades conocidas). Devuelve cada hoja con sus celdas:
   { nombre, celdas: { A1: 'valor', ... }, texto }.
   Las fechas de Excel llegan como número de serie; se interpretarán en la Fase 3. */
function atributo(tag, nombre) {
  const m = new RegExp(`\\s${nombre}="([^"]*)"`).exec(tag);
  return m ? decodificarXml(m[1]) : null;
}

export async function leerXlsx(buffer, { JSZip }) {
  const zip = await JSZip.loadAsync(buffer);
  const wb = zip.file('xl/workbook.xml');
  if (!wb) throw new Error('No es un Excel válido (falta xl/workbook.xml).');

  // Textos compartidos: Excel guarda cada texto una sola vez y las celdas apuntan a su número.
  const compartidos = [];
  const ss = zip.file('xl/sharedStrings.xml');
  if (ss) {
    const xml = await ss.async('string');
    for (const si of xml.match(/<si>[\s\S]*?<\/si>/g) || []) {
      compartidos.push(decodificarXml((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || [])
        .map(t => t.replace(/<\/?t[^>]*>/g, '')).join('')));
    }
  }

  // Relación hoja → archivo
  const rels = {};
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string') || '';
  for (const r of relsXml.match(/<Relationship\b[^>]*>/g) || []) {
    rels[atributo(r, 'Id')] = atributo(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  }

  const hojas = [];
  for (const s of (await wb.async('string')).match(/<sheet\b[^>]*>/g) || []) {
    const nombre = atributo(s, 'name');
    const ruta = rels[atributo(s, 'r:id')];
    const archivo = ruta && zip.file(ruta);
    if (!archivo) continue;
    const xml = await archivo.async('string');
    const celdas = {};
    for (const c of xml.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
      const ref = atributo(c, 'r');
      const tipo = atributo(c, 't');
      const v = /<v>([\s\S]*?)<\/v>/.exec(c)?.[1];
      let valor = null;
      if (tipo === 's' && v != null) valor = compartidos[+v] ?? '';
      else if (tipo === 'inlineStr') valor = decodificarXml((c.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<\/?t[^>]*>/g, '')).join(''));
      else if (v != null) valor = decodificarXml(v);
      if (ref && valor !== null && valor !== '') celdas[ref] = valor;
    }
    const texto = Object.values(celdas).join('\n');
    hojas.push({ nombre, celdas, texto });
  }
  return { texto: hojas.map(h => `[${h.nombre}]\n${h.texto}`).join('\n\n'), hojas, paginas: null };
}

/* ---------- 5) PDF ----------
   pdf.js saca el texto de cada página. Si casi no hay texto, es un
   escaneo (una foto del papel): NO se puede leer sin OCR y se marca así. */
export async function leerPdf(buffer, { pdfjs }) {
  // verbosity 0: solo errores. Las fuentes no hacen falta para sacar el texto.
  const tarea = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0 });
  const doc = await tarea.promise;
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pagina = await doc.getPage(i);
    const contenido = await pagina.getTextContent();
    paginas.push(contenido.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join(''));
  }
  await tarea.destroy(); // libera memoria
  const texto = paginas.join('\n\n').trim();
  const escaneado = texto.replace(/\s/g, '').length < 20 * doc.numPages;
  return { texto, hojas: null, paginas: doc.numPages, escaneado };
}

/* ---------- 6) Reconocer el anexo ----------
   1° por el nombre del archivo, 2° por el título dentro del texto.
   Devuelve { anexoId, por: 'nombre' | 'contenido' | null }. */
export function detectarAnexo(nombreArchivo, texto, anexos) {
  const n = normalizarNombre(nombreArchivo);
  for (const a of anexos) {
    if (new RegExp(a.nombreArchivo, 'i').test(n)) return { anexoId: a.id, por: 'nombre' };
  }
  // Por contenido: solo el inicio del documento, que es donde va el título.
  // Gana el título que aparece primero (otros anexos pueden mencionarse más abajo).
  const inicio = normalizar(texto).slice(0, 1500);
  let mejor = null;
  for (const a of anexos) {
    const m = new RegExp(a.titulo).exec(inicio);
    if (m && (!mejor || m.index < mejor.pos)) mejor = { anexoId: a.id, pos: m.index };
  }
  return mejor ? { anexoId: mejor.anexoId, por: 'contenido' } : { anexoId: null, por: null };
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
   estado: 'leido' | 'escaneado' | 'imagen' | 'no_soportado' | 'error' */
export async function analizarArchivo(nombre, tamano, obtenerBuffer, anexos, libs) {
  const base = { nombre, tamano, ext: extension(nombre), texto: '', hojas: null, paginas: null };
  const conAnexo = (r) => {
    const d = detectarAnexo(nombre, r.texto, anexos);
    // Word y PDF con texto: además, buscar anexos dentro (un PIPC completo puede venir en un solo archivo).
    // Excel no: una lista de cotejo menciona todos los anexos y no es ninguno.
    if (r.texto && (base.ext === 'docx' || base.ext === 'pdf')) {
      const { enTexto, soloTitulo, indice } = anexosEnTexto(r.texto, anexos);
      const ids = Object.keys(enTexto);
      if (ids.length || Object.keys(soloTitulo).length) {
        r = { ...r, anexosEnTexto: enTexto, anexosSoloTitulo: soloTitulo, indice };
        if (!d.anexoId && ids.length === 1) return { ...r, anexoId: ids[0], por: 'contenido' };
      }
    }
    return { ...r, ...d };
  };
  try {
    const limite = base.ext === 'pdf' ? LIMITE_MB_PDF : LIMITE_MB;
    if (tamano > limite * 1024 * 1024) return conAnexo({ ...base, estado: 'error', detalle: `Archivo de más de ${limite} MB.` });
    switch (base.ext) {
      case 'docx': return conAnexo({ ...base, ...(await leerDocx(await obtenerBuffer(), libs)), estado: 'leido' });
      case 'xlsx': case 'xlsm': return conAnexo({ ...base, ...(await leerXlsx(await obtenerBuffer(), libs)), estado: 'leido' });
      case 'pdf': {
        const r = await leerPdf(await obtenerBuffer(), libs);
        return conAnexo({ ...base, ...r, estado: r.escaneado ? 'escaneado' : 'leido',
          detalle: r.escaneado ? 'PDF escaneado: sin texto. Usa «Leer con OCR» o evalúalo a mano.' : '' });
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
   El resultado trae, por página, la confianza y el anexo cuyo título aparece. */
export async function ocrPdf(buffer, libs, { anexos, rutas, crearCanvas, dpi = 300, hilos = 2,
                                             onProgreso = () => {}, cancelado = () => false }) {
  const { pdfjs, Tesseract } = libs;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0 });
  const doc = await tarea.promise;
  const total = doc.numPages;
  const scheduler = Tesseract.createScheduler();
  try {
    for (let i = 0; i < hilos; i++) {
      // oem 1 = solo LSTM (la red neuronal; es el modo más preciso)
      scheduler.addWorker(await Tesseract.createWorker('spa', 1, { ...rutas, gzip: true, cacheMethod: 'none' }));
    }
    const porPagina = new Array(total);
    const enCurso = new Set();
    let hechas = 0;
    const inicio = Date.now();
    for (let n = 1; n <= total; n++) {
      if (cancelado()) break;
      // Imagen de la página a la resolución pedida (72 puntos = 1 pulgada en PDF)
      const pagina = await doc.getPage(n);
      const vista = pagina.getViewport({ scale: dpi / 72 });
      const canvas = crearCanvas(Math.round(vista.width), Math.round(vista.height));
      await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vista, canvas }).promise;
      const imagen = await (canvas.convertToBlob ? canvas.convertToBlob({ type: 'image/png' })
        : new Promise(ok => canvas.toBlob(ok, 'image/png')));
      canvas.width = canvas.height = 0; // libera memoria
      pagina.cleanup();
      const trabajo = scheduler.addJob('recognize', imagen).then(({ data }) => {
        porPagina[n - 1] = { n, texto: data.text, confianza: Math.round(data.confidence),
                             anexoId: detectarAnexo('', data.text, anexos).anexoId };
        hechas++;
        const seg = (Date.now() - inicio) / 1000;
        onProgreso({ hechas, total, restanteSeg: Math.round(seg / hechas * (total - hechas)) });
      });
      enCurso.add(trabajo); trabajo.finally(() => enCurso.delete(trabajo));
      if (enCurso.size >= hilos * 2) await Promise.race(enCurso); // no acumular cientos de imágenes en memoria
    }
    await Promise.all(enCurso);
    const leidas = porPagina.filter(Boolean);
    const confs = leidas.map(p => p.confianza).sort((a, b) => a - b);
    const anexosEnPaginas = {};
    for (const p of leidas) if (p.anexoId) (anexosEnPaginas[p.anexoId] ||= []).push(p.n);
    return {
      texto: leidas.map(p => `[Página ${p.n} · confianza ${p.confianza} %]\n${p.texto}`).join('\n\n'),
      paginas: total, paginasLeidas: leidas.length, cancelado: leidas.length < total,
      confianzaMediana: confs.length ? confs[Math.floor(confs.length / 2)] : 0,
      paginasBajaConfianza: leidas.filter(p => p.confianza < 60).map(p => p.n),
      anexosEnPaginas, segundos: Math.round((Date.now() - inicio) / 1000)
    };
  } finally {
    await scheduler.terminate();
    await tarea.destroy();
  }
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
const ESTADOS_VALIDOS = ['leido', 'ocr', 'escaneado', 'imagen'];
export function anexosFaltantes(resultados, anexos) {
  const presentes = new Set(resultados.filter(r => ESTADOS_VALIDOS.includes(r.estado))
    .flatMap(r => [r.anexoId, ...Object.keys(r.anexosEnPaginas || {}), ...Object.keys(r.anexosEnTexto || {})]).filter(Boolean));
  return anexos.filter(a => !presentes.has(a.id));
}
