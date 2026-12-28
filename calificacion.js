// Calificación del PIPC con la Cédula de Evaluación 2027 (hoja oficial «Acta de Evaluación»).
// Reproduce las fórmulas de la hoja de Excel. No usa internet ni librerías.
//
// Respuesta por indicador: 'C' = cumple, 'N' = no cumple, 'NA' = no aplica, vacío = sin contestar.
// Aporte de cada indicador (columna X de la hoja):
//   cumple → su peso
//   no aplica → su peso SOLO si el indicador es opcional (aire acondicionado, elevadores, rociadores...);
//               en los obligatorios «no aplica» vale 0
//   no cumple o sin contestar → 0
// Total = suma de aportes (máximo 99.99 en la hoja 2027).
// Bloqueo: si la autorización de la autoridad local de PC aplica (guarderías y prestaciones
// económicas y sociales) y no se cumple, el total es 0.

export const RANGOS_2027 = [[90, 'Cumple'], [70, 'Cumple parcialmente'], [0, 'No cumple']];

const red2 = (n) => Math.round(n * 100) / 100;

export function resultado2027(pct) {
  // La hoja usa «<= 69.99» y «<= 89.99»; con 2 decimales equivale a «< 70» y «< 90».
  return RANGOS_2027.find(([min]) => red2(pct) >= min)[1];
}

// Estatus que usa el concentrado regional de Coahuila (2026)
export function estatusRegional(pct) {
  // ≤ 50.99 Crítico · ≤ 70 Semicrítico · ≤ 90.99 Operable · ≥ 91 Avanzado
  const p = red2(pct);
  if (p <= 50.99) return 'Crítico';
  if (p <= 70) return 'Semicrítico';
  if (p <= 90.99) return 'Operable';
  return 'Avanzado';
}

export function aporte(ind, valor) {
  if (valor === 'C') return ind.peso;
  if (valor === 'NA' && ind.opcional) return ind.peso;
  return 0;
}

/**
 * @param cedula  contenido de data/cedula-2027.json
 * @param resp    { [idIndicador]: 'C' | 'N' | 'NA' }
 * @param autorizacion { aplica: boolean, cumple: boolean|null }
 */
export function calificar(cedula, resp = {}, autorizacion = { aplica: false, cumple: null }) {
  let suma = 0, contestados = 0, total = 0;
  const grupos = cedula.grupos.map(g => {
    let pct = 0, c = 0, na = 0, pend = 0;
    for (const ind of g.indicadores) {
      const v = resp[ind.id];
      total++;
      if (!v) pend++; else contestados++;
      if (v === 'C') c++;
      if (v === 'NA') na++;
      pct += aporte(ind, v);
    }
    const n = g.indicadores.length;
    // Nivel de cumplimiento del grupo (columna AD): cumplidos / (total − no aplica).
    // En 7.2 (equipo instalado) la hoja cuenta «no aplica» como cumplido: (cumplidos + NA) / total.
    const nivel = g.conNA ? (c + na) / n : (n - na ? c / (n - na) : 1);
    suma += pct;
    // «exacto» = aporte sin redondear: si se suman grupos ya redondeados, el total puede variar 0.01
    return { id: g.id, nombre: g.nombre, porcentaje: red2(pct), exacto: Math.round(pct * 1e8) / 1e8, nivel: Math.round(nivel * 1000) / 10,
             cumplidos: c, noAplica: na, indicadores: n,
             resultado: resultado2027(nivel * 100), pendientes: pend };
  });
  const bloqueado = !!autorizacion.aplica && autorizacion.cumple !== true;
  const pct = bloqueado ? 0 : red2(suma);
  return {
    porcentaje: pct,
    sinBloqueo: red2(suma),
    bloqueado,
    resultado: resultado2027(pct),
    estatus: estatusRegional(pct),
    contestados, total,
    completa: contestados === total && (!autorizacion.aplica || autorizacion.cumple !== null),
    grupos
  };
}

// Tipos de unidad donde la autorización local de PC aplica por defecto.
// Según la nota de la cédula: guarderías e inmuebles de prestaciones económicas y sociales.
// PROVISIONAL: confirmar con la Coordinación qué tipos son de prestaciones.
export const TIPOS_CON_AUTORIZACION = ['GUARDERIA', 'CSS', 'TIENDA', 'VELATORIO'];
