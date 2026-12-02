"use server";

import { refresh } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { enrollments, improvementPlans, periods, teacherAssignments } from "@/db/schema";
import { ROLES_PLANILLA, sessionParaAccion, type Session } from "@/lib/auth/session";
import { programarEnvio } from "@/lib/correo";
import { notificarPlan } from "@/features/notificaciones/server";
import type { Tx } from "@/db/client";

export type EstadoPlanForm = { ok: boolean; error: string | null; mensaje?: string };
const SIN_PERMISO: EstadoPlanForm = { ok: false, error: "Solo el docente de la asignatura o coordinación gestionan planes de mejoramiento." };

function fallo(err: unknown, que: string): EstadoPlanForm {
  const pg = errorPostgres(err);
  if (pg?.code === "23514") return { ok: false, error: pg.message };
  console.error(`[planes] ${que}`, err);
  return { ok: false, error: "No se pudo guardar. Intente de nuevo." };
}

/** El docente solo gestiona sus asignaciones; coordinación, todas (la base lo repite). */
async function puedeEditar(tx: Tx, session: Session, assignmentId: string) {
  const [a] = await tx
    .select({ teacherId: teacherAssignments.teacherId })
    .from(teacherAssignments)
    .where(and(eq(teacherAssignments.id, assignmentId), eq(teacherAssignments.institutionId, session.institutionId)));
  return !!a && (session.rol === "COORDINATOR" || a.teacherId === session.userId);
}

const planSchema = z.object({
  enrollmentId: z.uuid(),
  assignmentId: z.uuid(),
  periodId: z.uuid(),
  actividades: z.string().trim().min(10, "Describa las actividades (mínimo 10 caracteres).").max(4000, "Máximo 4.000 caracteres."),
  fechaEntrega: z.iso.date({ error: "Fecha de entrega inválida." }),
});

/** Crea o edita el plan de un estudiante en una asignatura y periodo. Avisa al acudiente solo al crearlo. */
export async function guardarPlan(_prev: EstadoPlanForm, formData: FormData): Promise<EstadoPlanForm> {
  const session = await sessionParaAccion(ROLES_PLANILLA, "planes");
  if (!session) return SIN_PERMISO;
  const p = planSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  try {
    const r = await withTenant(session, async (tx): Promise<EstadoPlanForm & { nuevo?: boolean }> => {
      if (!(await puedeEditar(tx, session, d.assignmentId))) return SIN_PERMISO;
      const [per] = await tx.select({ inicio: periods.fechaInicio }).from(periods).where(eq(periods.id, d.periodId));
      if (!per) return { ok: false, error: "Periodo inválido." };
      if (d.fechaEntrega < per.inicio) return { ok: false, error: "La fecha de entrega no puede ser anterior al inicio del periodo." };
      const [m] = await tx
        .select({ studentId: enrollments.studentId })
        .from(enrollments)
        .where(and(eq(enrollments.id, d.enrollmentId), eq(enrollments.institutionId, session.institutionId)));
      if (!m) return { ok: false, error: "Estudiante inválido." };

      const [existente] = await tx
        .select({ id: improvementPlans.id })
        .from(improvementPlans)
        .where(
          and(
            eq(improvementPlans.enrollmentId, d.enrollmentId),
            eq(improvementPlans.teacherAssignmentId, d.assignmentId),
            eq(improvementPlans.periodId, d.periodId),
          ),
        );
      if (existente) {
        await tx
          .update(improvementPlans)
          .set({ actividades: d.actividades, fechaEntrega: d.fechaEntrega, updatedBy: session.userId })
          .where(eq(improvementPlans.id, existente.id));
        return { ok: true, error: null, mensaje: "Plan actualizado." };
      }
      await tx.insert(improvementPlans).values({
        institutionId: session.institutionId,
        enrollmentId: d.enrollmentId,
        teacherAssignmentId: d.assignmentId,
        periodId: d.periodId,
        actividades: d.actividades,
        fechaEntrega: d.fechaEntrega,
        creadoPor: session.userId,
        updatedBy: session.userId,
      });
      const avisos = await notificarPlan(tx, session.institutionId, m.studentId, d.fechaEntrega);
      return {
        ok: true,
        error: null,
        nuevo: true,
        mensaje: avisos ? "Plan asignado. Se avisó al acudiente por correo." : "Plan asignado. El estudiante y su acudiente lo ven en el portal.",
      };
    });
    if (r.ok) {
      if (r.nuevo) programarEnvio(session.institutionId);
      refresh();
    }
    return { ok: r.ok, error: r.error, mensaje: r.mensaje };
  } catch (err) {
    return fallo(err, "guardar");
  }
}

const estadoSchema = z.object({
  planId: z.uuid(),
  estado: z.enum(["ASIGNADO", "ENTREGADO", "APROBADO", "NO_APROBADO"]),
  observacion: z.string().trim().max(1000, "Máximo 1.000 caracteres.").optional(),
});

/** Registra la entrega o el resultado del plan. */
export async function cambiarEstadoPlan(_prev: EstadoPlanForm, formData: FormData): Promise<EstadoPlanForm> {
  const session = await sessionParaAccion(ROLES_PLANILLA, "planes");
  if (!session) return SIN_PERMISO;
  const p = estadoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  try {
    const r = await withTenant(session, async (tx): Promise<EstadoPlanForm> => {
      const [plan] = await tx
        .select({ assignmentId: improvementPlans.teacherAssignmentId })
        .from(improvementPlans)
        .where(and(eq(improvementPlans.id, p.data.planId), eq(improvementPlans.institutionId, session.institutionId)));
      if (!plan || !(await puedeEditar(tx, session, plan.assignmentId))) return SIN_PERMISO;
      await tx
        .update(improvementPlans)
        .set({ estado: p.data.estado, observacion: p.data.observacion || null, updatedBy: session.userId })
        .where(eq(improvementPlans.id, p.data.planId));
      return { ok: true, error: null };
    });
    if (r.ok) refresh();
    return r;
  } catch (err) {
    return fallo(err, "estado");
  }
}

/** Elimina un plan que aún no se ha calificado (p. ej. asignado por error). */
export async function eliminarPlan(_prev: EstadoPlanForm, formData: FormData): Promise<EstadoPlanForm> {
  const session = await sessionParaAccion(ROLES_PLANILLA, "planes");
  if (!session) return SIN_PERMISO;
  const id = z.uuid().safeParse(formData.get("planId"));
  if (!id.success) return { ok: false, error: "Plan inválido." };
  try {
    const r = await withTenant(session, async (tx): Promise<EstadoPlanForm> => {
      const [plan] = await tx
        .select({ assignmentId: improvementPlans.teacherAssignmentId, estado: improvementPlans.estado })
        .from(improvementPlans)
        .where(and(eq(improvementPlans.id, id.data), eq(improvementPlans.institutionId, session.institutionId)));
      if (!plan || !(await puedeEditar(tx, session, plan.assignmentId))) return SIN_PERMISO;
      if (plan.estado === "APROBADO" || plan.estado === "NO_APROBADO") return { ok: false, error: "Un plan ya calificado no se elimina." };
      await tx.delete(improvementPlans).where(eq(improvementPlans.id, id.data));
      return { ok: true, error: null, mensaje: "Plan eliminado." };
    });
    if (r.ok) refresh();
    return r;
  } catch (err) {
    return fallo(err, "eliminar");
  }
}
