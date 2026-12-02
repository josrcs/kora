"use server";

import { refresh } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { certificateTemplates } from "@/db/schema";
import { ROLES_ADMINISTRACION, sessionParaAccion } from "@/lib/auth/session";
import { contenidoSchema } from "../plantillas";

export type EstadoPlantilla = { ok: boolean; error: string | null; mensaje?: string; id?: string };
const SIN_PERMISO: EstadoPlantilla = { ok: false, error: "Solo secretaría o coordinación gestionan las plantillas de certificados." };

const plantillaSchema = z.object({
  id: z.uuid().optional(),
  nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres.").max(80, "Nombre: máximo 80 caracteres."),
  base: z.enum(["CONSTANCIA", "CERTIFICADO_NOTAS"]),
  soloVigentes: z.boolean(),
  contenido: contenidoSchema,
});

function fallo(err: unknown, que: string): EstadoPlantilla {
  const pg = errorPostgres(err);
  if (pg?.code === "23505") return { ok: false, error: "Ya existe una plantilla con ese nombre." };
  // 23001: RESTRICT (la plantilla ya se usó en un documento expedido); 23503: otra llave foránea.
  if (pg?.code === "23001" || pg?.code === "23503")
    return { ok: false, error: "Ya se expidieron documentos con esta plantilla: desactívela en vez de eliminarla." };
  if (pg?.code === "23514") return { ok: false, error: pg.message };
  console.error(`[plantillas] ${que}`, err);
  return { ok: false, error: "No se pudo guardar. Intente de nuevo." };
}

/** Crea o actualiza una plantilla del colegio. Los documentos ya expedidos conservan su copia. */
export async function guardarPlantilla(input: unknown): Promise<EstadoPlantilla> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return SIN_PERMISO;
  const p = plantillaSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  try {
    const id = await withTenant(session, async (tx) => {
      if (d.id) {
        const [u] = await tx
          .update(certificateTemplates)
          .set({ nombre: d.nombre, base: d.base, soloVigentes: d.soloVigentes, contenido: d.contenido, updatedBy: session.userId })
          .where(and(eq(certificateTemplates.id, d.id), eq(certificateTemplates.institutionId, session.institutionId)))
          .returning({ id: certificateTemplates.id });
        return u?.id ?? null;
      }
      const [n] = await tx
        .insert(certificateTemplates)
        .values({
          institutionId: session.institutionId,
          nombre: d.nombre,
          base: d.base,
          soloVigentes: d.soloVigentes,
          contenido: d.contenido,
          createdBy: session.userId,
          updatedBy: session.userId,
        })
        .returning({ id: certificateTemplates.id });
      return n.id;
    });
    if (!id) return { ok: false, error: "La plantilla no existe." };
    refresh();
    return { ok: true, error: null, id, mensaje: d.id ? "Plantilla actualizada." : "Plantilla creada. Ya aparece al expedir." };
  } catch (err) {
    return fallo(err, "guardar");
  }
}

const idSchema = z.object({ id: z.uuid(), activo: z.enum(["si", "no"]).optional() });

export async function cambiarActivaPlantilla(_prev: EstadoPlantilla, formData: FormData): Promise<EstadoPlantilla> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return SIN_PERMISO;
  const p = idSchema.safeParse(Object.fromEntries(formData));
  if (!p.success || !p.data.activo) return { ok: false, error: "Datos inválidos." };
  const activo = p.data.activo === "si";
  await withTenant(session, (tx) =>
    tx
      .update(certificateTemplates)
      .set({ activo, updatedBy: session.userId })
      .where(and(eq(certificateTemplates.id, p.data.id), eq(certificateTemplates.institutionId, session.institutionId))),
  );
  refresh();
  return { ok: true, error: null, mensaje: activo ? "Plantilla activada." : "Plantilla desactivada: ya no aparece al expedir." };
}

export async function eliminarPlantilla(_prev: EstadoPlantilla, formData: FormData): Promise<EstadoPlantilla> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return SIN_PERMISO;
  const p = idSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: "Datos inválidos." };
  try {
    await withTenant(session, (tx) =>
      tx.delete(certificateTemplates).where(and(eq(certificateTemplates.id, p.data.id), eq(certificateTemplates.institutionId, session.institutionId))),
    );
    refresh();
    return { ok: true, error: null, mensaje: "Plantilla eliminada." };
  } catch (err) {
    return fallo(err, "eliminar");
  }
}
