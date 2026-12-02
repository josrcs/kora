import { z } from "zod";
import { cambioSchema, type Cambio } from "./types";

/**
 * Borrador local de la planilla: las celdas digitadas que aún no llegan al
 * servidor (sin señal en el salón, pestaña cerrada antes de sincronizar…).
 *
 * - Una entrada por usuario, asignación y periodo en localStorage; solo los
 *   cambios pendientes, nunca la planilla completa.
 * - Se borra en cuanto el servidor confirma el guardado.
 * - Al leerlo se valida con el mismo esquema que usa el servidor y se descarta
 *   si es de hace más de 30 días.
 * - Si el navegador no deja usar localStorage (modo privado, bloqueado), Kora
 *   sigue funcionando como antes: solo no sobrevive a una recarga sin señal.
 * - Los borradores de otro usuario en el mismo equipo NO se borran: serían
 *   notas sin sincronizar. Solo los ve y los envía su dueño al volver a entrar.
 */
const VERSION = 1;
const VIGENCIA_MS = 30 * 24 * 3600 * 1000;
const PREFIJO = "kora:planilla:";

const borradorSchema = z.object({
  v: z.literal(VERSION),
  guardadoEn: z.number(),
  cambios: z.array(z.tuple([z.string().max(120), cambioSchema])).max(2000),
});

export type Borrador = { guardadoEn: number; cambios: Map<string, Cambio> };

export const claveBorrador = (usuarioId: string, assignmentId: string, periodId: string) => `${PREFIJO}${usuarioId}:${assignmentId}:${periodId}`;

export function leerBorrador(clave: string, ahora = Date.now()): Borrador | null {
  try {
    const crudo = localStorage.getItem(clave);
    if (!crudo) return null;
    const p = borradorSchema.safeParse(JSON.parse(crudo));
    if (!p.success || ahora - p.data.guardadoEn > VIGENCIA_MS || p.data.cambios.length === 0) {
      localStorage.removeItem(clave);
      return null;
    }
    return { guardadoEn: p.data.guardadoEn, cambios: new Map(p.data.cambios) };
  } catch {
    return null;
  }
}

/** Guarda (o borra, si no hay nada pendiente) el borrador. Devuelve false si el navegador no lo permitió. */
export function guardarBorrador(clave: string, cambios: Map<string, Cambio>, ahora = Date.now()): boolean {
  try {
    if (cambios.size === 0) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify({ v: VERSION, guardadoEn: ahora, cambios: [...cambios] }));
    return true;
  } catch {
    return false;
  }
}
