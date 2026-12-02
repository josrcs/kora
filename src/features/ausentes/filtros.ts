import { z } from "zod";
import { hoyISO } from "@/lib/fechas";

export type Alcance = "periodo" | "anio";
export const UMBRALES = [5, 10, 15, 25] as const;

/** Lee y valida los filtros de la URL (los usan la página y la descarga en Excel). */
export function filtrosAusentes(params: Record<string, string | string[] | undefined> | URLSearchParams) {
  const leer = (k: string) => {
    const v = params instanceof URLSearchParams ? params.get(k) : params[k];
    return (Array.isArray(v) ? v[0] : v) ?? undefined;
  };
  const fecha = z.iso.date().safeParse(leer("fecha"));
  const umbral = Number(leer("umbral"));
  return {
    fecha: fecha.success ? fecha.data : hoyISO(),
    alcance: (leer("alcance") === "anio" ? "anio" : "periodo") as Alcance,
    umbral: (UMBRALES as readonly number[]).includes(umbral) ? umbral : 15,
  };
}
