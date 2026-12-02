import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { withTenant } from "@/db/client";
import { academicYears, enrollments, grades, improvementPlans, periods, subjects, teacherAssignments, users, type EstadoPlan } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { leerEscala } from "@/lib/notas/escala";
import { reprueba, type Escala } from "@/lib/notas/calc";
import { puedeVerEstudiante } from "@/features/portal/server/acceso";
import type { OpcionAsignacion, OpcionPeriodo } from "@/features/planilla/types";

export type PlanResumen = {
  id: string;
  actividades: string;
  fechaEntrega: string;
  estado: EstadoPlan;
  observacion: string | null;
  evaluadoAt: string | null;
  createdAt: string;
};

export type FilaPlanDocente = {
  enrollmentId: string;
  nombre: string;
  documento: string;
  /** Nota final del periodo (con recuperación si la hay). */
  nota: number | null;
  notaRecuperacion: number | null;
  enBajo: boolean;
  plan: PlanResumen | null;
};

export type PlanesDocente = {
  escala: Escala;
  filas: FilaPlanDocente[];
  /** Estudiantes sin nota baja ni plan (para asignar uno a quien esté en riesgo). */
  otros: { enrollmentId: string; nombre: string }[];
};

/** Estudiantes del grupo con nota baja en el periodo o con plan, para la asignación y el periodo elegidos. */
export async function getPlanesDocente(session: Session, asignacion: OpcionAsignacion, periodo: OpcionPeriodo): Promise<PlanesDocente> {
  return withTenant(session, async (tx) => {
    const escala = await leerEscala(tx, session.institutionId);
    const estudiantes = await tx
      .select({
        enrollmentId: enrollments.id,
        nombre: users.nombreCompleto,
        documento: users.documentoIdentidad,
        nota: grades.notaFinal,
        notaOriginal: grades.nota,
        notaRecuperacion: grades.notaRecuperacion,
        plan: improvementPlans,
      })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .leftJoin(grades, and(eq(grades.enrollmentId, enrollments.id), eq(grades.teacherAssignmentId, asignacion.id), eq(grades.periodId, periodo.id)))
      .leftJoin(
        improvementPlans,
        and(
          eq(improvementPlans.enrollmentId, enrollments.id),
          eq(improvementPlans.teacherAssignmentId, asignacion.id),
          eq(improvementPlans.periodId, periodo.id),
        ),
      )
      .where(and(eq(enrollments.institutionId, session.institutionId), eq(enrollments.groupId, asignacion.groupId), eq(enrollments.estado, "ACTIVA")))
      .orderBy(asc(users.nombreCompleto));

    const filas: FilaPlanDocente[] = [];
    const otros: PlanesDocente["otros"] = [];
    for (const e of estudiantes) {
      // La nota original decide si perdió (aunque luego la haya recuperado).
      const enBajo = reprueba(e.notaOriginal, escala);
      if (!enBajo && !e.plan) {
        otros.push({ enrollmentId: e.enrollmentId, nombre: e.nombre ?? "" });
        continue;
      }
      filas.push({
        enrollmentId: e.enrollmentId,
        nombre: e.nombre ?? "",
        documento: e.documento,
        nota: e.nota,
        notaRecuperacion: e.notaRecuperacion,
        enBajo,
        plan: e.plan
          ? {
              id: e.plan.id,
              actividades: e.plan.actividades,
              fechaEntrega: e.plan.fechaEntrega,
              estado: e.plan.estado,
              observacion: e.plan.observacion,
              evaluadoAt: e.plan.evaluadoAt?.toISOString() ?? null,
              createdAt: e.plan.createdAt.toISOString(),
            }
          : null,
      });
    }
    return { escala, filas, otros };
  });
}

export type PlanPortal = PlanResumen & { asignatura: string; docente: string; periodo: string; periodoNumero: number };

/** Planes del estudiante en el año activo (portal del estudiante y del acudiente). null = sin acceso. */
export async function getPlanesPortal(session: Session, studentId: string): Promise<PlanPortal[] | null> {
  return withTenant(session, async (tx) => {
    if (!(await puedeVerEstudiante(tx, session, studentId))) return null;
    const docente = alias(users, "docente_plan");
    const matriculas = await tx
      .select({ id: enrollments.id })
      .from(enrollments)
      .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
      .where(and(eq(enrollments.studentId, studentId), eq(enrollments.institutionId, session.institutionId)));
    if (!matriculas.length) return [];
    const filas = await tx
      .select({
        plan: improvementPlans,
        asignatura: subjects.nombre,
        docente: docente.nombreCompleto,
        periodo: periods.nombre,
        periodoNumero: periods.numero,
      })
      .from(improvementPlans)
      .innerJoin(teacherAssignments, eq(teacherAssignments.id, improvementPlans.teacherAssignmentId))
      .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
      .innerJoin(docente, eq(docente.id, teacherAssignments.teacherId))
      .innerJoin(periods, eq(periods.id, improvementPlans.periodId))
      .where(
        inArray(
          improvementPlans.enrollmentId,
          matriculas.map((m) => m.id),
        ),
      )
      .orderBy(desc(periods.numero), asc(improvementPlans.fechaEntrega), asc(subjects.nombre));
    return filas.map((f) => ({
      id: f.plan.id,
      actividades: f.plan.actividades,
      fechaEntrega: f.plan.fechaEntrega,
      estado: f.plan.estado,
      observacion: f.plan.observacion,
      evaluadoAt: f.plan.evaluadoAt?.toISOString() ?? null,
      createdAt: f.plan.createdAt.toISOString(),
      asignatura: f.asignatura,
      docente: f.docente ?? "",
      periodo: f.periodo,
      periodoNumero: f.periodoNumero,
    }));
  });
}
