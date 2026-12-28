// Formato evaluador: «Seguimiento de asesoría y evaluación del Programa Interno de Protección Civil».
// Reproduce la hoja data/formato-evaluacion-2027.xlsx (en blanco, entregada por Angel el 12-dic-2026)
// y la llena con la calificación de la Cédula 2027 que calcula calificacion.js.
// No usa internet. Funciona igual en el navegador y en Node (pruebas).

import { estatusRegional } from './calificacion.js';

// Filas de la hoja (columnas A y B). «grupo» = id del grupo en data/cedula-2027.json.
// Las filas sin grupo son títulos (fondo oscuro, sin datos).
export const FILAS = [
  { fila: 7, num: '', texto: 'Portada del Programa Interno de Protección Civil', grupo: 'P' },
  { fila: 8, num: '', texto: 'Carta de Corresponsabilidad', grupo: 'CC' },
  { fila: 9, num: 'I', texto: 'Plan operativo para la implementación de la Unidad Interna de Protección Civil' },
  { fila: 10, num: '1', texto: 'Organización' },
  { fila: 11, num: '1.1', texto: 'Marco jurídico', grupo: '1.1' },
  { fila: 12, num: '1.2.1', texto: 'Acta Constitutiva de la Unidad Interna de Protección Civil', grupo: '1.2.1' },
  { fila: 13, num: '1.2.2', texto: 'Organigrama Estructural de la UIPC', grupo: '1.2.2' },
  { fila: 14, num: '1.2.3', texto: 'Reglamento de la UIPC', grupo: '1.2.3' },
  { fila: 15, num: '2', texto: 'Calendario de actividades', grupo: '2', principal: true },
  { fila: 16, num: '3', texto: 'Directorios e inventarios' },
  { fila: 17, num: '3.1', texto: 'Directorios', grupo: '3.1' },
  { fila: 18, num: '3.2', texto: 'Características e inventarios del inmueble', grupo: '3.2' },
  { fila: 19, num: '4', texto: 'Identificación y evaluación de riesgos' },
  { fila: 20, num: '4.1', texto: 'Planos o croquis', grupo: '4.1' },
  { fila: 21, num: '4.2', texto: 'Evaluación de peligros', grupo: '4.2' },
  { fila: 22, num: '4.3', texto: 'Identificación de riesgos y su evaluación', grupo: '4.3' },
  { fila: 23, num: '5', texto: 'Señalización', grupo: '5', principal: true },
  { fila: 24, num: '6', texto: 'Mantenimiento preventivo y correctivo', grupo: '6', principal: true },
  { fila: 25, num: '7', texto: 'Medidas y equipo de seguridad' },
  { fila: 26, num: '7.1', texto: 'Disposiciones y normas de seguridad' },
  { fila: 27, num: '7.1.1', texto: 'Consignas del personal de vigilancia', grupo: '7.1.1' },
  { fila: 28, num: '7.1.2', texto: 'Personas con discapacidad', grupo: '7.1.2' },
  { fila: 29, num: '7.1.3', texto: 'Hojas técnicas de seguridad de productos químicos', grupo: '7.1.3' },
  { fila: 30, num: '7.1.4', texto: 'Hoja amarilla (amenaza de bomba)', grupo: '7.1.4' },
  { fila: 31, num: '7.1.5', texto: 'Reglamento para cocinas y comedores', grupo: '7.1.5' },
  { fila: 32, num: '7.1.6', texto: 'Reglamento para el uso de estacionamientos', grupo: '7.1.6' },
  { fila: 33, num: '7.1.7', texto: 'Protocolo de elevadores', grupo: '7.1.7' },
  { fila: 34, num: '7.1.8', texto: 'Minutas de recepción de medidas de seguridad', grupo: '7.1.8' },
  { fila: 35, num: '7.1.9', texto: 'Control de aparatos eléctricos y electrónicos', grupo: '7.1.9' },
  { fila: 36, num: '7.1.10', texto: 'Control y uso de gafetes del personal', grupo: '7.1.10' },
  { fila: 37, num: '7.1.11', texto: 'Control de acceso a áreas de alto riesgo', grupo: '7.1.11' },
  { fila: 38, num: '7.2', texto: 'Equipo de seguridad instalado', grupo: '7.2', principal: true },
  { fila: 39, num: '8', texto: 'Equipo de seguridad e identificación', grupo: '8', principal: true },
  { fila: 40, num: '9', texto: 'Capacitación', grupo: '9', principal: true },
  { fila: 41, num: '10', texto: 'Difusión y concientización', grupo: '10', principal: true },
  { fila: 42, num: '11', texto: 'Ejercicios y simulacros', grupo: '11', principal: true },
  { fila: 43, num: '12, 13, 14', texto: 'Procedimientos de emergencia / Evaluación de daños / Vuelta a la normalidad', grupo: '12-14', principal: true },
  { fila: 44, num: 'II', texto: 'Plan de contingencias', grupo: 'II', principal: true },
  { fila: 45, num: 'III', texto: 'Plan de continuidad de operaciones', grupo: 'III', principal: true }
];

/**
 * Datos del formato a partir del resultado de calificar().
 * Columnas: C puntos cumplidos (indicadores de la cédula con «Cumple»), D nivel de cumplimiento del grupo,
 * E porcentaje general (lo que aporta el grupo a la calificación), F resultado (estatus regional del nivel).
 */
export function datosFormato(k) {
  const porId = Object.fromEntries((k?.grupos || []).map(g => [g.id, g]));
  const filas = FILAS.map(f => {
    if (!f.grupo) return { ...f, titulo: true };
    const g = porId[f.grupo];
    if (!g) return { ...f, vacio: true };
    return { ...f, cumplidos: g.cumplidos, indicadores: g.indicadores, nivel: g.nivel, porcentaje: g.porcentaje, exacto: g.exacto,
             resultado: estatusRegional(g.nivel), pendientes: g.pendientes };
  });
  const conDatos = filas.filter(f => !f.titulo && !f.vacio);
  return {
    filas,
    totalCumplidos: conDatos.reduce((s, f) => s + f.cumplidos, 0),
    // La hoja suma la columna E; si la autorización local bloquea, el total oficial es 0.
    porcentaje: k ? k.porcentaje : null,
    estado: k ? k.estatus : '',
    bloqueado: !!k?.bloqueado,
    completa: !!k?.completa
  };
}

/* ---------- Llenado del Excel (plantilla) ----------
   Un .xlsx es un ZIP con archivos XML. Se cambia solo el contenido de celdas en
   xl/worksheets/sheet1.xml; el formato (bordes, colores, anchos, firmas) queda igual. */

const escXml = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Reemplaza la celda «ref» conservando su estilo (atributo s). Si no existe en la hoja, no hace nada.
export function ponerCelda(xml, ref, valor, formula) {
  const re = new RegExp(`<c r="${ref}"(?: s="(\\d+)")?(?: t="\\w+")?\\s*(?:/>|>[\\s\\S]*?</c>)`);
  const m = xml.match(re);
  if (!m) throw new Error(`La plantilla no tiene la celda ${ref}`);
  const s = m[1] ? ` s="${m[1]}"` : '';
  let nueva;
  if (valor === null || valor === undefined || valor === '') nueva = formula ? `<c r="${ref}"${s}><f>${escXml(formula)}</f></c>` : `<c r="${ref}"${s}/>`;
  else if (typeof valor === 'number') nueva = `<c r="${ref}"${s}>${formula ? `<f>${escXml(formula)}</f>` : ''}<v>${valor}</v></c>`;
  else nueva = `<c r="${ref}"${s} t="${formula ? 'str' : 'inlineStr'}">${formula ? `<f>${escXml(formula)}</f><v>${escXml(valor)}</v>` : `<is><t xml:space="preserve">${escXml(valor)}</t></is>`}</c>`;
  return xml.replace(re, () => nueva); // función: así un «$&» en el nombre no se toma como comando de reemplazo
}

const dosDig = (n) => String(n).padStart(2, '0');

/**
 * Llena la plantilla. Devuelve el ZIP (objeto JSZip) listo para generateAsync.
 * @param JSZip    librería (window.JSZip o import de Node)
 * @param plantilla ArrayBuffer/Buffer del .xlsx en blanco
 * @param d        resultado de datosFormato()
 * @param info     { unidad, fecha: Date }
 */
export async function llenarExcel(JSZip, plantilla, d, info) {
  const zip = await JSZip.loadAsync(plantilla);
  const ruta = 'xl/worksheets/sheet1.xml';
  let xml = await zip.file(ruta).async('string');
  const f = info.fecha instanceof Date && !isNaN(info.fecha) ? info.fecha : null;
  xml = ponerCelda(xml, 'A2', `Unidad / Inmueble: ${info.unidad || '______________________________________'}`);
  xml = ponerCelda(xml, 'A3', f ? `Fecha de evaluación: ${dosDig(f.getDate())} / ${dosDig(f.getMonth() + 1)} / ${f.getFullYear()}` : 'Fecha de evaluación: ____ / ____ / ________');
  for (const r of d.filas) {
    if (r.titulo || r.vacio) continue;
    xml = ponerCelda(xml, 'C' + r.fila, r.cumplidos);
    xml = ponerCelda(xml, 'D' + r.fila, Math.round(r.nivel * 10) / 1000);   // la celda tiene formato 0 %
    xml = ponerCelda(xml, 'E' + r.fila, Math.round(r.exacto * 1e8) / 1e10); // valor exacto; la celda muestra 0.00 %
    xml = ponerCelda(xml, 'F' + r.fila, r.resultado);
  }
  xml = ponerCelda(xml, 'C46', d.totalCumplidos, 'SUM(C7:C45)');
  if (d.bloqueado) {
    // Sin autorización de la autoridad local, el total oficial es 0: se escribe el valor (sin fórmula) y se explica.
    xml = ponerCelda(xml, 'E46', 0);
    xml = ponerCelda(xml, 'E48', 0);
    xml = ponerCelda(xml, 'A49', 'Encontrándose en estado (total en 0: falta la autorización de la autoridad local de PC):');
  } else {
    xml = ponerCelda(xml, 'E46', Math.round(d.porcentaje * 100) / 10000, 'SUM(E7:E45)');
    xml = ponerCelda(xml, 'E48', Math.round(d.porcentaje * 100) / 10000, 'E46');
  }
  xml = ponerCelda(xml, 'C49', d.estado || '');
  zip.file(ruta, xml);

  // Excel recalcula todo al abrir; calcChain se quita porque cambió qué celdas tienen fórmula (Excel lo rehace).
  let wb = await zip.file('xl/workbook.xml').async('string');
  wb = /<calcPr[^>]*fullCalcOnLoad/.test(wb) ? wb : wb.replace(/<calcPr([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>');
  zip.file('xl/workbook.xml', wb);
  if (zip.file('xl/calcChain.xml')) {
    zip.remove('xl/calcChain.xml');
    const ct = (await zip.file('[Content_Types].xml').async('string')).replace(/<Override[^>]*calcChain[^>]*\/>/, '');
    zip.file('[Content_Types].xml', ct);
    const rels = (await zip.file('xl/_rels/workbook.xml.rels').async('string')).replace(/<Relationship[^>]*calcChain[^>]*\/>/, '');
    zip.file('xl/_rels/workbook.xml.rels', rels);
  }
  return zip;
}
