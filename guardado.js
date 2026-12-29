// Guardado seguro (v0.13.1): que ninguna respuesta se pierda sin avisar.
// No sabe nada de Firebase ni de pantallas: recibe funciones, y por eso se puede probar en Node.
//
//   crearRastreador  → sabe qué guardados siguen en camino (para avisar «sin guardar» y no cerrar antes).
//   crearColaCedula  → guarda la cédula en orden, SOLO los indicadores que cambiaron, y recuerda los que fallaron.

/**
 * Lleva la cuenta de las escrituras que aún no confirma la base.
 * Sin internet, Firestore no da error: la promesa se queda esperando. Por eso se mide el tiempo.
 */
export function crearRastreador(alCambiar = () => {}) {
  const enCamino = new Map(); // promesa -> { id, desde }
  const deId = (id) => [...enCamino].filter(([, x]) => id === undefined || x.id === id);
  return {
    seguir(id, promesa) {
      enCamino.set(promesa, { id, desde: Date.now() });
      const quitar = () => { enCamino.delete(promesa); alCambiar(); };
      promesa.then(quitar, quitar); // el error lo atiende quien pidió guardar
      alCambiar();
      return promesa;
    },
    cuantos: (id) => deId(id).length,
    // Milisegundos que lleva esperando el guardado más viejo (0 = nada pendiente)
    espera: () => Math.max(0, ...deId().map(([, x]) => Date.now() - x.desde)),
    // Espera a que terminen los de una evaluación (también los que se agreguen mientras). false = se acabó el tiempo
    async esperar(id, ms = 15000) {
      const limite = Date.now() + ms;
      while (deId(id).length) {
        const queda = limite - Date.now();
        if (queda <= 0) return false;
        let reloj;
        await Promise.race([Promise.allSettled(deId(id).map(([p]) => p)), new Promise(ok => { reloj = setTimeout(ok, queda); })]);
        clearTimeout(reloj);
      }
      return true;
    }
  };
}

/** Diferencias entre dos cédulas: { indicador: 'C'|'N'|'NA'|null }. null = quitar la respuesta. */
export function diferencias(antes = {}, despues = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})]))
    if ((antes?.[k] ?? null) !== (despues?.[k] ?? null)) out[k] = despues?.[k] ?? null;
  return out;
}
/** Aplica los cambios sobre una copia de la cédula. */
export function aplicar(cedula, cambios) {
  const out = { ...(cedula || {}) };
  for (const [k, v] of Object.entries(cambios)) if (v === null) delete out[k]; else out[k] = v;
  return out;
}

/**
 * @param enviar(id, datos, cambios)  escribe en la base; «cambios» son solo los indicadores tocados
 * @param alFallar(err, { id, descartados })  avisa al usuario; «descartados» = indicadores que la base rechazó para siempre
 *
 * Hay dos clases de falla. Si se cayó la red, el cambio se conserva y se reintenta. Si la base lo RECHAZÓ
 * (evaluación cerrada, sin permiso, borrada), reintentar no sirve: se descarta y se avisa. Conservarlo haría
 * que la pantalla mostrara una respuesta que no está en la base.
 */
export const esRechazo = (err) => /permission-denied|not-found|invalid-argument/.test(err?.code || '') || /est[aá] cerrada/i.test(err?.message || '');
export function crearColaCedula({ enviar, alFallar }) {
  const porId = new Map();
  const de = (id) => {
    if (!porId.has(id)) porId.set(id, { cambios: {}, datos: {}, enviando: null, turno: Promise.resolve(true), perdido: false });
    return porId.get(id);
  };
  const vacio = (o) => !Object.keys(o).length;
  async function mandar(id, e) {
    if (vacio(e.cambios) && vacio(e.datos)) return true; // ya se fueron con el envío anterior
    const envio = e.enviando = { cambios: e.cambios, datos: e.datos };
    e.cambios = {}; e.datos = {};
    try { await enviar(id, envio.datos, envio.cambios); return true; }
    catch (err) {
      if (esRechazo(err)) {
        const descartados = Object.keys({ ...envio.cambios, ...e.cambios });
        e.cambios = {}; e.datos = {}; e.perdido = true;
        alFallar(err, { id, descartados });
        return false;
      }
      // No se olvidan: regresan a la lista (sin pisar lo más nuevo) y se mandan con el siguiente cambio o al cerrar
      e.cambios = { ...envio.cambios, ...e.cambios }; e.datos = { ...envio.datos, ...e.datos };
      alFallar(err, { id, descartados: null });
      return false;
    } finally { e.enviando = null; }
  }
  // Lo que la base aún no confirma, de lo más viejo a lo más nuevo
  const pendiente = (id) => {
    const e = porId.get(id);
    return e ? { cambios: { ...e.enviando?.cambios, ...e.cambios }, datos: { ...e.enviando?.datos, ...e.datos } } : { cambios: {}, datos: {} };
  };
  return {
    guardar(id, datos, cambios = {}) {
      const e = de(id);
      Object.assign(e.cambios, cambios); Object.assign(e.datos, datos);
      return (e.turno = e.turno.then(() => mandar(id, e)));
    },
    /** Espera lo que está en camino y reintenta una vez lo que falló. true = todo quedó guardado. */
    async asentar(id) {
      const e = porId.get(id);
      if (!e) return true;
      await e.turno;
      if (e.perdido) { e.perdido = false; return false; } // algo se descartó: que no se cierre como si nada
      if (vacio(e.cambios) && vacio(e.datos)) return true;
      return (e.turno = e.turno.then(() => mandar(id, e)));
    },
    /** Lee la evaluación y le pone encima lo que aún no confirma la base, para no mostrar ni usar datos viejos. */
    async leer(id, obtener) {
      const antes = pendiente(id), ev = await obtener(), ahora = pendiente(id);
      // Cerrada: vale lo que está en la base; lo pendiente ya no puede entrar
      if (!ev || ev.estado === 'cerrada') return ev;
      const cambios = { ...antes.cambios, ...ahora.cambios };
      return { ...ev, ...antes.datos, ...ahora.datos, ...(ev.cedula || !vacio(cambios) ? { cedula: aplicar(ev.cedula, cambios) } : {}) };
    },
    cambiosPendientes: (id) => Object.keys(pendiente(id).cambios).length,
    hayPendientes: () => [...porId.keys()].some(id => { const p = pendiente(id); return !vacio(p.cambios) || !vacio(p.datos); }),
    olvidar(id) { if (id === undefined) porId.clear(); else porId.delete(id); }
  };
}
