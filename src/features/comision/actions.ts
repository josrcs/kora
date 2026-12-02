"use server";

import { refresh } from "next/cache";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { withTenant, type Tx } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { enrollments, groups, institutions, periods, promotionActs, promotionDecisions } from "@/db/schema";
import { ROLES_COORDINACION, sessionParaAccion, type Session } from "@/lib/auth/session";
import { leerAnioActivo } from "@/features/periodos/server/queries";
import { leerEscala } from "@/lib/notas/escala";
import { resultadosAnuales } from "./server";
import { DECISIONES, sugerirDecision } from "./types";

export type EstadoComision = { ok: boolean; error: string | null; mensaje?: string };
const SIN_PERMISO: EstadoComision = { ok: false, error: "Solo coordinación registra las decisiones de la comisión." };

class Rechazo extends Error {}

async function contexto(tx: Tx, session: Session) {
  const anio = await leerAnioActivo(tx, session.institutionId);
  if (!anio) throw new Rechazo("No hay un año lectivo activo.");
  const periodosAnio = await tx
    .select({ id: periods.id, porcentaje: periods.porcentaje })
    .from(periods)
    .where(and(eq(periods.institutionId, session.institutionId), eq(periods.academicYearId, anio.id)))
    .orderBy(asc(periods.numero));
  const escala = await leerEscala(tx, session.institutionId);
  const [inst] = await tx.select({ max: institutions.maxAsignaturasPerdidas }).from(institutions).where(eq(institutions.id, session.institutionId));
  return { anio, periodosAnio, escala, max: inst.max };
}

function fallo(err: unknown, que: string): EstadoComision {
  if (err instanceof Rechazo) return { ok: false, error: err.message };
  const pg = errorPostgres(err);
  if (pg?.code === "23514") return { ok: false, error: pg.message };
  console.error(`[comision] ${que}`, err);
  return { ok: false, error: "No se pudo guardar. Intente de nuevo." };
}

const decisionSchema = z.object({
  enrollmentId: z.uuid(),
  decision: z.enum(DECISIONES),
  observacion: z.string().trim().max(1000).optional(),
});

/** Registra la decisión de la comisión para un estudiante (el promedio y las perdidas se recalculan aquí). */
export async function guardarDecision(input: z.input<typeof decisionSchema>): Promise<EstadoComision> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "comision");
  if (!session) return SIN_PERMISO;
  const p = decisionSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Datos inválidos." };
  try {
    await withTenant(session, async (tx) => {
      const ctx = await contexto(tx, session);
      const [m] = await tx
        .select({ enrollmentId: enrollments.id, groupId: enrollments.groupId })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.id, p.data.enrollmentId),
            eq(enrollments.institutionId, session.institutionId),
            eq(enrollments.academicYearId, ctx.anio.id),
            eq(enrollments.estado, "ACTIVA"),
          ),
        );
      if (!m) throw new Rechazo("La matrícula no existe o no es del año activo.");
      const r = (await resultadosAnuales(tx, session.institutionId, [m], ctx.periodosAnio, ctx.escala)).get(m.enrollmentId)!;
      await tx
        .insert(promotionDecisions)
        .values({
          institutionId: session.institutionId,
          enrollmentId: m.enrollmentId,
          decision: p.data.decision,
          promedio: r.promedio,
          perdidas: r.perdidas.length,
          observacion: p.data.observacion || null,
          decididaPor: session.userId,
        })
        .onConflictDoUpdate({
          target: promotionDecisions.enrollmentId,
          set: {
            decision: p.data.decision,
            promedio: r.promedio,
            perdidas: r.perdidas.length,
            observacion: p.data.observacion || null,
            decididaPor: session.userId,
          },
        });
    });
    refresh();
    return { ok: true, error: null };
  } catch (err) {
    return fallo(err, "decisión");
  }
}

/** Aplica la sugerencia a los estudiantes del grado que aún no tienen decisión. */
export async function aplicarSugerencias(gradeLevelId: string): Promise<EstadoComision> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "comision");
  if (!session) return SIN_PERMISO;
  if (!z.uuid().safeParse(gradeLevelId).success) return { ok: false, error: "Grado inválido." };
  try {
    const n = await withTenant(session, async (tx) => {
      const ctx = await contexto(tx, session);
      const pendientes = await tx
        .select({ enrollmentId: enrollments.id, groupId: enrollments.groupId })
        .from(enrollments)
        .innerJoin(groups, eq(groups.id, enrollments.groupId))
        .leftJoin(promotionDecisions, eq(promotionDecisions.enrollmentId, enrollments.id))
        .where(
          and(
            eq(enrollments.institutionId, session.institutionId),
            eq(enrollments.academicYearId, ctx.anio.id),
            eq(enrollments.estado, "ACTIVA"),
            eq(groups.gradeLevelId, gradeLevelId),
            isNull(promotionDecisions.id),
          ),
        );
      if (!pendientes.length) return 0;
      const res = await resultadosAnuales(tx, session.institutionId, pendientes, ctx.periodosAnio, ctx.escala);
      await tx.insert(promotionDecisions).values(
        pendientes.map((m) => {
          const r = res.get(m.enrollmentId)!;
          return {
            institutionId: session.institutionId,
            enrollmentId: m.enrollmentId,
            decision: sugerirDecision(r.perdidas.length, ctx.max),
            promedio: r.promedio,
            perdidas: r.perdidas.length,
            decididaPor: session.userId,
          };
        }),
      );
      return pendientes.length;
    });
    refresh();
    return {
      ok: true,
      error: null,
      mensaje: n ? `Se registraron ${n} decisiones según la sugerencia. Revise y ajuste los casos especiales.` : "Todos los estudiantes ya tenían decisión.",
    };
  } catch (err) {
    return fallo(err, "aplicar sugerencias");
  }
}

const actaSchema = z.object({
  gradeLevelId: z.uuid(),
  fecha: z.iso.date({ error: "Fecha inválida." }),
  integrantes: z.string().trim().min(5, "Escriba los integrantes de la comisión.").max(2000),
  observaciones: z.string().trim().max(4000).optional(),
});

/** Acta de la comisión del grado (una por año). */
export async function guardarActa(_prev: EstadoComision, formData: FormData): Promise<EstadoComision> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "comision");
  if (!session) return SIN_PERMISO;
  const p = actaSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  try {
    await withTenant(session, async (tx) => {
      const ctx = await contexto(tx, session);
      await tx
        .insert(promotionActs)
        .values({
          institutionId: session.institutionId,
          academicYearId: ctx.anio.id,
          gradeLevelId: p.data.gradeLevelId,
          fecha: p.data.fecha,
          integrantes: p.data.integrantes,
          observaciones: p.data.observaciones || null,
          registradaPor: session.userId,
        })
        .onConflictDoUpdate({
          target: [promotionActs.academicYearId, promotionActs.gradeLevelId],
          set: { fecha: p.data.fecha, integrantes: p.data.integrantes, observaciones: p.data.observaciones || null, registradaPor: session.userId },
        });
    });
    refresh();
    return { ok: true, error: null, mensaje: "Acta guardada." };
  } catch (err) {
    return fallo(err, "acta");
  }
}

const criterioSchema = z.object({ max: z.coerce.number().int().min(0).max(10) });

/** Criterio del SIEE: cuántas asignaturas perdidas admite la promoción con plan de apoyo. */
export async function guardarCriterio(_prev: EstadoComision, formData: FormData): Promise<EstadoComision> {
  const session = await sessionParaAccion(ROLES_COORDINACION, "comision");
  if (!session) return SIN_PERMISO;
  const p = criterioSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: "Escriba un número entre 0 y 10." };
  // `institutions` no tiene RLS: se filtra explícitamente por el colegio de la sesión.
  await withTenant(session, (tx) => tx.update(institutions).set({ maxAsignaturasPerdidas: p.data.max }).where(eq(institutions.id, session.institutionId)));
  refresh();
  return { ok: true, error: null, mensaje: "Criterio actualizado. Las sugerencias se recalcularon." };
}
