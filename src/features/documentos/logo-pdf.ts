import "server-only";
import { withTenant } from "@/db/client";
import type { TipoArchivo } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { leerArchivo } from "./server";

export type ImagenPdf = { data: Buffer; format: "png" | "jpg" };

/** Imagen del colegio (logo o membrete) lista para react-pdf; null si no hay o no se usa. */
export async function imagenPdf(session: Session, tipo: TipoArchivo, usar = true): Promise<ImagenPdf | null> {
  if (!usar) return null;
  const a = await withTenant(session, (tx) => leerArchivo(tx, session.institutionId, tipo));
  return a ? { data: a.datos, format: a.mime === "image/png" ? "png" : "jpg" } : null;
}

/** Logo del colegio para el boletín. */
export const logoPdf = (session: Session, usar: boolean) => imagenPdf(session, "LOGO", usar);
