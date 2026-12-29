// Excel de cotejo que llena la clínica → GUÍA para el evaluador (v0.11.0).
// Decisión de Angel (20-dic-2026): «Importar como guía».
//   - Lo que la clínica dejó vacío = «No aplica» (regla del Dr: cada clínica elige sus puntos).
//   - Lo que la clínica marcó SÍ o NO es solo una SUGERENCIA: el evaluador confirma cada punto.
// No usa internet. El Excel se lee en el navegador con leerXlsx (lector.js) y nada se sube.
//
// Formato del Excel (plantilla «PIPC 2027 TABLA EXCEL»): una pestaña por anexo; cada bloque empieza
// con un renglón de encabezados (CONCEPTO · SI · NO · OBSERVACIONES) y sigue con renglones numerados.
// «Hoja1» es la lista maestra de 462 puntos; casi siempre viene vacía y la clínica llena las pestañas.

import { normalizar } from './lector.js';

const col = (ref) => /^[A-Z]+/.exec(ref)[0];
const colNum = (c) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const fila = (ref) => +/\d+$/.exec(ref)[0];
const clave = (t) => normalizar(t).replace(/[^A-Z0-9]+/g, ' ').trim();
// Una casilla de Excel sin palomita se guarda como FALSO: está vacía, no es una marca
const marcado = (v) => v != null && !/^\s*(FALSO|FALSE|☐|□)?\s*$/i.test(String(v));

/* 1) Bloques de una hoja: { filas: [{ texto, si, no, obs }] } */
export function bloquesDeHoja(celdas) {
  const porFila = {};
  for (const [ref, v] of Object.entries(celdas)) (porFila[fila(ref)] ||= {})[col(ref)] = v;
  const bloques = []; let cur = null;
  for (const n of Object.keys(porFila).map(Number).sort((a, b) => a - b)) {
    const r = porFila[n];
    const enc = Object.entries(r).map(([c, v]) => [c, clave(v)]);
    const cConcepto = enc.find(([, v]) => v === 'CONCEPTO')?.[0];
    if (cConcepto) {
      // SÍ y NO van a la derecha de CONCEPTO: una columna «No.» a la izquierda es el consecutivo, no la respuesta
      const buscar = (re) => enc.find(([c, v]) => colNum(c) > colNum(cConcepto) && re.test(v))?.[0];
      cur = { cConcepto, cSi: buscar(/^SI$/), cNo: buscar(/^NO$/), cObs: buscar(/^OBSERVACION/), filas: [] };
      if (cur.cSi && cur.cNo) bloques.push(cur); else cur = null;
      continue;
    }
    if (!cur) continue;
    const texto = r[cur.cConcepto];
    const numero = Object.entries(r).find(([c]) => colNum(c) < colNum(cur.cConcepto))?.[1];
    if (!marcado(texto) || !/^\d+$/.test(String(numero ?? '').trim())) continue;
    cur.filas.push({ texto: String(texto), si: marcado(r[cur.cSi]), no: marcado(r[cur.cNo]),
                     obs: cur.cObs && marcado(r[cur.cObs]) ? String(r[cur.cObs]).trim() : '' });
  }
  return bloques.filter(b => b.filas.length);
}

/* 2) A qué sección del catálogo corresponde un bloque: la que más textos comparte. */
// Mismo comienzo (25 letras): sirve para textos recortados, pero varios puntos empiezan igual
const parecido = (a, b) => a === b || (a.length >= 12 && b.length >= 12 && (a.startsWith(b.slice(0, 25)) || b.startsWith(a.slice(0, 25))));
function mejorSeccion(bloque, secciones, usadas) {
  let mejor = null;
  for (const sec of secciones) {
    if (usadas.has(sec.id)) continue;
    const textos = sec.items.map(i => clave(i.texto));
    const iguales = bloque.filas.filter(f => textos.some(t => parecido(clave(f.texto), t))).length;
    const puntaje = iguales / Math.max(bloque.filas.length, sec.items.length);
    // Empate (S39 y S41 casi dicen lo mismo): gana la que tiene más textos idénticos
    const identicos = bloque.filas.filter(f => textos.includes(clave(f.texto))).length;
    if (iguales && (!mejor || puntaje > mejor.puntaje || (puntaje === mejor.puntaje && identicos > mejor.identicos))) mejor = { sec, puntaje, identicos };
  }
  return mejor && mejor.puntaje >= 0.5 ? mejor.sec : null;
}

/**
 * 3) Guía a partir de las hojas leídas (leerXlsx(...).hojas) y del catálogo.
 * @returns { sugerencias: { [itemId]: 'SI' | 'NO' | 'AMBOS' | 'VACIO' },
 *            si, no, ambos, vacios, sinDato: [itemId], hojasSinUsar: [nombre] }
 * 'VACIO' = la clínica no marcó nada → se aplica «No aplica».
 * sinDato = puntos del catálogo que no vienen en el Excel (no se tocan).
 */
export function guiaDesdeHojas(hojas, catalogo) {
  const sugerencias = {}, usadas = new Set(), hojasSinUsar = [];
  // Primero las pestañas por anexo; la Hoja1 (lista maestra) solo si trae marcas.
  const orden = [...hojas].sort((a, b) => (/^HOJA\s*1$/i.test(a.nombre) ? 1 : 0) - (/^HOJA\s*1$/i.test(b.nombre) ? 1 : 0));
  for (const h of orden) {
    let usada = false;
    for (const b of bloquesDeHoja(h.celdas)) {
      if (!b.filas.some(f => f.si || f.no) && /^HOJA\s*\d$/i.test(h.nombre)) continue; // maestra vacía
      // La maestra trae TODAS las secciones en un bloque: se reparte por texto, punto por punto.
      const secs = b.filas.length > 60 ? catalogo.secciones : [mejorSeccion(b, catalogo.secciones, usadas)].filter(Boolean);
      if (!secs.length) continue;
      const libres = secs.flatMap(s => s.items).filter(i => !(i.id in sugerencias));
      const asignar = (f, it) => {
        libres.splice(libres.indexOf(it), 1);
        sugerencias[it.id] = f.si && f.no ? 'AMBOS' : f.si ? 'SI' : f.no ? 'NO' : 'VACIO';
        usada = true;
      };
      const orden = new Map(secs.flatMap(s => s.items).map((i, n) => [i.id, n]));
      const textoDe = new Map(libres.map(i => [i.id, clave(i.texto)]));
      // 1.ª vuelta: texto idéntico. Si se repite (p. ej. los turnos), el que sigue al último encontrado.
      let ultimo = -1;
      const resto = [];
      b.filas.forEach((f, k) => {
        const t = clave(f.texto);
        const iguales = libres.filter(i => textoDe.get(i.id) === t);
        const it = iguales.find(i => orden.get(i.id) > ultimo) || iguales[0];
        if (!it) return resto.push([f, k]);
        ultimo = orden.get(it.id);
        asignar(f, it);
      });
      // 2.ª vuelta: textos recortados o cambiados. Solo si hay UN candidato; ante la duda no se asigna
      // (el punto queda «sin dato» y lo contesta el evaluador).
      const completo = secs.length === 1 && b.filas.length === secs[0].items.length;
      for (const [f, k] of resto) {
        const t = clave(f.texto);
        const mismos = libres.filter(i => parecido(textoDe.get(i.id), t));
        const it = completo ? secs[0].items[k] : mismos.length === 1 ? mismos[0] : null;
        if (it && !(it.id in sugerencias)) asignar(f, it);
      }
      if (secs.length === 1) usadas.add(secs[0].id);
    }
    if (!usada && !/^HOJA\s*\d+$/i.test(h.nombre.trim())) hojasSinUsar.push(h.nombre);
  }
  const v = Object.values(sugerencias), cuenta = (x) => v.filter(y => y === x).length;
  const sinDato = catalogo.secciones.flatMap(s => s.items).map(i => i.id).filter(id => !(id in sugerencias));
  return { sugerencias, si: cuenta('SI'), no: cuenta('NO'), ambos: cuenta('AMBOS'), vacios: cuenta('VACIO'), sinDato, hojasSinUsar };
}

/* 4) ¿Se puede usar? Un Excel sin marcas convertiría todo en «No aplica». */
export const MIN_MARCADOS = 0.1;
export function problemaGuia(g) {
  const encontrados = g.si + g.no + g.ambos + g.vacios;
  if (!encontrados) return 'No encontré la lista de cotejo en este Excel (faltan los encabezados CONCEPTO, SI y NO).';
  if ((g.si + g.no + g.ambos) / encontrados < MIN_MARCADOS)
    return `El Excel casi no tiene marcas (${g.si + g.no + g.ambos} de ${encontrados}). Si se usa, casi todo quedaría como «No aplica». Pide a la clínica el Excel lleno.`;
  return null;
}

/* 5) Qué puntos pasan a «No aplica»: vacíos en el Excel y aún sin contestar por el evaluador. */
export function puntosNoAplica(g, puntos) {
  return Object.entries(g.sugerencias).filter(([id, s]) => s === 'VACIO' && !puntos[id]?.humano?.valor).map(([id]) => id);
}

export const TEXTO_SUGERENCIA = { SI: 'Clínica: SÍ', NO: 'Clínica: NO', AMBOS: 'Clínica: marcó SÍ y NO', VACIO: 'Clínica: vacío (No aplica)' };
