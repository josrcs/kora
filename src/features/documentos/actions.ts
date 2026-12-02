"use server";

import { refresh } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { documentSettings, institutionFiles } from "@/db/schema";
import { ROLES_ADMINISTRACION, ROLES_COORDINACION, sessionParaAccion } from "@/lib/auth/session";
import { disenoBoletinSchema } from "./boletin";
import { tipoImagen } from "./server";

export type EstadoDocumento = { ok: boolean; error: string | null; mensaje?: string };

const MAX_BYTES = 2 * 1024 * 1024;

function fallo(err: unknown, que: string): EstadoDocumento {
  const pg = errorPostgres(err);
  if (pg?.code === "23514") return { ok: false, error: pg.message };
  console.error(`[documentos] ${que}`, err);
  return { ok: false, error: "No se pudo guardar. Intente de nuevo." };
}

/** Diseño del boletín (solo coordinación, con el módulo «documentos» del plan). */
export async function guardarDisenoBoletin(input: unknown): Promise<EstadoDocumento> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "documentos");
  if (!session) return { ok: false, error: "Solo coordinación puede cambiar el diseño del boletín." };
  const p = disenoBoletinSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  try {
    await withTenant(session, (tx) =>
      tx
        .insert(documentSettings)
        .values({ institutionId: session.institutionId, tipo: "BOLETIN", config: p.data, updatedBy: session.userId })
        .onConflictDoUpdate({ target: [documentSettings.institutionId, documentSettings.tipo], set: { config: p.data, updatedBy: session.userId } }),
    );
    refresh();
    return { ok: true, error: null, mensaje: "Diseño guardado. Los boletines (pantalla y PDF) ya lo usan." };
  } catch (err) {
    return fallo(err, "diseño del boletín");
  }
}

/** Vuelve a la plantilla original de Kora. */
export async function restaurarDisenoBoletin(): Promise<EstadoDocumento> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "documentos");
  if (!session) return { ok: false, error: "Solo coordinación puede cambiar el diseño del boletín." };
  await withTenant(session, (tx) =>
    tx.delete(documentSettings).where(and(eq(documentSettings.institutionId, session.institutionId), eq(documentSettings.tipo, "BOLETIN"))),
  );
  refresh();
  return { ok: true, error: null, mensaje: "Se restauró la plantilla original de Kora." };
}

const tipoSchema = z.enum(["LOGO", "MEMBRETE"]);

/** Sube (o reemplaza) el logo o la hoja membreteada del colegio: PNG o JPG de hasta 2 MB. */
export async function subirArchivo(_prev: EstadoDocumento, formData: FormData): Promise<EstadoDocumento> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return { ok: false, error: "Solo secretaría o coordinación pueden subir archivos del colegio." };
  const tipo = tipoSchema.safeParse(formData.get("tipo"));
  const archivo = formData.get("archivo");
  if (!tipo.success || !(archivo instanceof File)) return { ok: false, error: "Elija un archivo." };
  if (archivo.size === 0) return { ok: false, error: "El archivo está vacío." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "El archivo pesa más de 2 MB. Redúzcalo o guárdelo como JPG." };
  const datos = Buffer.from(await archivo.arrayBuffer());
  const mime = tipoImagen(datos);
  if (!mime) return { ok: false, error: "Solo se aceptan imágenes PNG o JPG." };
  const nombre = archivo.name.replace(/[^\p{L}\p{N}._ -]/gu, "").slice(0, 200) || (mime === "image/png" ? "imagen.png" : "imagen.jpg");
  try {
    await withTenant(session, (tx) =>
      tx
        .insert(institutionFiles)
        .values({ institutionId: session.institutionId, tipo: tipo.data, mime, nombre, tamano: datos.length, datos, subidoPor: session.userId })
        .onConflictDoUpdate({
          target: [institutionFiles.institutionId, institutionFiles.tipo],
          set: { mime, nombre, tamano: datos.length, datos, subidoPor: session.userId, createdAt: new Date() },
        }),
    );
    refresh();
    return { ok: true, error: null, mensaje: tipo.data === "LOGO" ? "Logo actualizado." : "Hoja membreteada actualizada." };
  } catch (err) {
    return fallo(err, "subir archivo");
  }
}

export async function quitarArchivo(_prev: EstadoDocumento, formData: FormData): Promise<EstadoDocumento> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return { ok: false, error: "Solo secretaría o coordinación pueden quitar archivos del colegio." };
  const tipo = tipoSchema.safeParse(formData.get("tipo"));
  if (!tipo.success) return { ok: false, error: "Archivo inválido." };
  await withTenant(session, (tx) =>
    tx.delete(institutionFiles).where(and(eq(institutionFiles.institutionId, session.institutionId), eq(institutionFiles.tipo, tipo.data))),
  );
  refresh();
  return { ok: true, error: null, mensaje: "Archivo quitado." };
}
