import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { withTenant, type Tx } from "@/db/client";
import {
  enrollments,
  gradeLevels,
  grades,
  groups,
  institutions,
  periods,
  promotionActs,
  promotionDecisions,
  subjects,
  teacherAssignments,
  users,
} from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { leerAnioActivo } from "@/features/periodos/server/queries";
import { leerEscala } from "@/lib/notas/escala";
import { calcularDefinitiva, reprueba, type Escala } from "@/lib/notas/calc";
import { sugerirDecision, type ResultadoEstudiante } from "./types";

export type Comision = {
  anio: number;
  grados: { id: string; nombre: string; codigo: number; estudiantes: number; decididos: number }[];
  grado: { id: string; nombre: string; codigo: number } | null;
  periodos: { id: string; nombre: string; porcentaje: number; cerrado: boolean }[];
  /** Todos los periodos cerrados: el acumulado es definitivo. */
  definitivo: boolean;
  maxPerdidas: number;
  escala: Escala;
  estudiantes: ResultadoEstudiante[];
  acta: { fecha: string; integrantes: string; observaciones: string | null } | null;
};

/**
 * Acumulado anual por asignatura (ponderado por el porcentaje de cada periodo,
 * igual que el boletín), asignaturas perdidas y promedio general de cada matrícula.
 */
export async function resultadosAnuales(
  tx: Tx,
  institutionId: string,
  matriculas: { enrollmentId: string; groupId: string }[],
  periodosAnio: { id: string; porcentaje: number }[],
  escala: Escala,
) {
  const ids = matriculas.map((m) => m.enrollmentId);
  if (!ids.length) return new Map<string, { promedio: number | null; perdidas: { asignatura: string; nota: number }[]; sinNota: number }>();
  const grupos = [...new Set(matriculas.map((m) => m.groupId))];
  const carga = await tx
    .select({ id: teacherAssignments.id, groupId: teacherAssignments.groupId, asignatura: subjects.nombre })
    .from(teacherAssignments)
    .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
    .where(and(eq(teacherAssignments.institutionId, institutionId), inArray(teacherAssignments.groupId, grupos)));
  const notas = await tx
    .select({ enrollmentId: grades.enrollmentId, asignacion: grades.teacherAssignmentId, periodId: grades.periodId, nota: grades.notaFinal })
    .from(grades)
    .where(
      and(
        inArray(grades.enrollmentId, ids),
        inArray(
          grades.periodId,
          periodosAnio.map((p) => p.id),
        ),
      ),
    );

  const porMatricula = new Map<string, Map<string, Record<string, number | null>>>();
  for (const n of notas) {
    const m = porMatricula.get(n.enrollmentId) ?? new Map();
    const a = m.get(n.asignacion) ?? {};
    a[n.periodId] = n.nota;
    m.set(n.asignacion, a);
    porMatricula.set(n.enrollmentId, m);
  }

  const res = new Map<string, { promedio: number | null; perdidas: { asignatura: string; nota: number }[]; sinNota: number }>();
  for (const mat of matriculas) {
    const propias = porMatricula.get(mat.enrollmentId) ?? new Map();
    const finales: number[] = [];
    const perdidas: { asignatura: string; nota: number }[] = [];
    let sinNota = 0;
    for (const a of carga.filter((c) => c.groupId === mat.groupId)) {
      const r = calcularDefinitiva(periodosAnio, propias.get(a.id) ?? {}, escala.decimales);
      const final = r.nota ?? r.parcial;
      if (final === null) {
        sinNota++;
        continue;
      }
      finales.push(final);
      if (reprueba(final, escala)) perdidas.push({ asignatura: a.asignatura, nota: final });
    }
    const promedio = finales.length ? Math.round((finales.reduce((s, n) => s + n, 0) / finales.length) * 100) / 100 : null;
    res.set(mat.enrollmentId, { promedio, perdidas: perdidas.sort((x, y) => x.nota - y.nota), sinNota });
  }
  return res;
}

export async function getComision(session: Session, gradeLevelId?: string): Promise<Comision | null> {
  return withTenant(session, async (tx) => {
    const anio = await leerAnioActivo(tx, session.institutionId);
    if (!anio) return null;
    const escala = await leerEscala(tx, session.institutionId);
    const [inst] = await tx.select({ max: institutions.maxAsignaturasPerdidas }).from(institutions).where(eq(institutions.id, session.institutionId));

    const periodos = await tx
      .select({ id: periods.id, nombre: periods.nombre, porcentaje: periods.porcentaje, cerrado: periods.cerrado })
      .from(periods)
      .where(and(eq(periods.institutionId, session.institutionId), eq(periods.academicYearId, anio.id)))
      .orderBy(asc(periods.numero));

    const matriculasAnio = await tx
      .select({
        enrollmentId: enrollments.id,
        groupId: groups.id,
        grupo: groups.codigo,
        gradoId: gradeLevels.id,
        grado: gradeLevels.nombre,
        codigoGrado: gradeLevels.codigo,
        nombre: users.nombreCompleto,
        documento: users.documentoIdentidad,
        decision: promotionDecisions.decision,
        observacion: promotionDecisions.observacion,
      })
      .from(enrollments)
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .leftJoin(promotionDecisions, eq(promotionDecisions.enrollmentId, enrollments.id))
      .where(and(eq(enrollments.institutionId, session.institutionId), eq(enrollments.academicYearId, anio.id), eq(enrollments.estado, "ACTIVA")))
      .orderBy(asc(gradeLevels.codigo), asc(groups.codigo), asc(users.nombreCompleto));

    const gradosMap = new Map<string, Comision["grados"][number]>();
    for (const m of matriculasAnio) {
      const g = gradosMap.get(m.gradoId) ?? { id: m.gradoId, nombre: m.grado, codigo: m.codigoGrado, estudiantes: 0, decididos: 0 };
      g.estudiantes++;
      if (m.decision) g.decididos++;
      gradosMap.set(m.gradoId, g);
    }
    const grados = [...gradosMap.values()];
    const grado = grados.find((g) => g.id === gradeLevelId) ?? grados[0] ?? null;

    const delGrado = grado ? matriculasAnio.filter((m) => m.gradoId === grado.id) : [];
    const resultados = await resultadosAnuales(tx, session.institutionId, delGrado, periodos, escala);
    const [acta] = grado
      ? await tx
          .select({ fecha: promotionActs.fecha, integrantes: promotionActs.integrantes, observaciones: promotionActs.observaciones })
          .from(promotionActs)
          .where(and(eq(promotionActs.academicYearId, anio.id), eq(promotionActs.gradeLevelId, grado.id)))
      : [];

    return {
      anio: anio.anio,
      grados,
      grado: grado ? { id: grado.id, nombre: grado.nombre, codigo: grado.codigo } : null,
      periodos,
      definitivo: periodos.length > 0 && periodos.every((p) => p.cerrado),
      maxPerdidas: inst.max,
      escala,
      estudiantes: delGrado.map((m) => {
        const r = resultados.get(m.enrollmentId)!;
        return {
          enrollmentId: m.enrollmentId,
          nombre: m.nombre ?? "",
          documento: m.documento,
          grupo: m.grupo,
          promedio: r.promedio,
          perdidas: r.perdidas,
          sinNota: r.sinNota,
          sugerencia: sugerirDecision(r.perdidas.length, inst.max),
          decision: m.decision,
          observacion: m.observacion,
        };
      }),
      acta: acta ?? null,
    };
  });
}
