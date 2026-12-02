import "server-only";
import { withTenant } from "@/db/client";
import type { Session } from "@/lib/auth/session";
import { leerArchivo } from "./server";

/** Logo del colegio listo para react-pdf (null si no hay o no se usa). */
export async function logoPdf(session: Session, usar: boolean): Promise<{ data: Buffer; format: "png" | "jpg" } | null> {
  if (!usar) return null;
  const a = await withTenant(session, (tx) => leerArchivo(tx, session.institutionId, "LOGO"));
  return a ? { data: a.datos, format: a.mime === "image/png" ? "png" : "jpg" } : null;
}
