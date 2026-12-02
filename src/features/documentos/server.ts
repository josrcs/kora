import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { withTenant, type Tx } from "@/db/client";
import { documentSettings, institutionFiles, users, type TipoArchivo } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { disenoDesde, type DisenoBoletin } from "./boletin";

export async function leerDisenoBoletin(tx: Tx, institutionId: string): Promise<DisenoBoletin> {
  const [r] = await tx
    .select({ config: documentSettings.config })
    .from(documentSettings)
    .where(and(eq(documentSettings.institutionId, institutionId), eq(documentSettings.tipo, "BOLETIN")));
  return disenoDesde(r?.config);
}

export type ArchivoColegio = { mime: "image/png" | "image/jpeg"; datos: Buffer; nombre: string; tamano: number; createdAt: Date };

export async function leerArchivo(tx: Tx, institutionId: string, tipo: TipoArchivo): Promise<ArchivoColegio | null> {
  const [a] = await tx
    .select({
      mime: institutionFiles.mime,
      datos: institutionFiles.datos,
      nombre: institutionFiles.nombre,
      tamano: institutionFiles.tamano,
      createdAt: institutionFiles.createdAt,
    })
    .from(institutionFiles)
    .where(and(eq(institutionFiles.institutionId, institutionId), eq(institutionFiles.tipo, tipo)));
  return a ? { ...a, mime: a.mime as ArchivoColegio["mime"] } : null;
}

/** Qué archivos tiene el colegio (sin traer los bytes). */
export async function archivosDelColegio(tx: Tx, institutionId: string) {
  const filas = await tx
    .select({ tipo: institutionFiles.tipo, nombre: institutionFiles.nombre, tamano: institutionFiles.tamano, createdAt: institutionFiles.createdAt })
    .from(institutionFiles)
    .where(eq(institutionFiles.institutionId, institutionId));
  return Object.fromEntries(filas.map((f) => [f.tipo, { nombre: f.nombre, tamano: f.tamano, subido: f.createdAt.toISOString() }])) as Partial<
    Record<TipoArchivo, { nombre: string; tamano: number; subido: string }>
  >;
}

/** Nombres de rectoría y coordinación activas (para las firmas). */
export async function nombresDirectivos(tx: Tx, institutionId: string) {
  const filas = await tx
    .select({ rol: users.rol, nombre: sql<string>`${users.nombres} || ' ' || ${users.apellidos}` })
    .from(users)
    .where(and(eq(users.institutionId, institutionId), eq(users.activo, true), sql`${users.rol} in ('RECTOR', 'COORDINATOR')`))
    .orderBy(users.createdAt);
  return {
    rector: filas.find((f) => f.rol === "RECTOR")?.nombre ?? null,
    coordinador: filas.find((f) => f.rol === "COORDINATOR")?.nombre ?? null,
  };
}

export async function getDisenoBoletin(session: Session) {
  return withTenant(session, async (tx) => ({
    diseno: await leerDisenoBoletin(tx, session.institutionId),
    archivos: await archivosDelColegio(tx, session.institutionId),
    directivos: await nombresDirectivos(tx, session.institutionId),
  }));
}

/** PNG o JPEG por su firma (no por la extensión ni el tipo que dice el navegador). */
export function tipoImagen(b: Uint8Array): "image/png" | "image/jpeg" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}
