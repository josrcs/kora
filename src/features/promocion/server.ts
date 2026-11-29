import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { academicYears, enrollments, gradeLevels, groups, periods, promotionDecisions, users } from "@/db/schema";
import type { DecisionPromocion } from "@/db/schema";

export type GrupoDestino = { id: string; codigo: string; gradoCodigo: number; capacidad: number | null };

export type MovimientoEstudiante = {
  enrollmentId: string;
  studentId: string;
  nombre: string;
  grupoOrigen: string;
  decision: DecisionPromocion | null;
  /** null = no se mueve (sin decisión, graduado o sin grupo destino). */
  destinoId: string | null;
  destino: string | null;
  motivo: "PROMOVIDO" | "REPITE" | "GRADUADO" | "SIN_DECISION" | "SIN_GRUPO" | "YA_MATRICULADO";
};

export type PlanPromocion = {
  anioOrigen: { id: string; anio: number };
  aniosDestino: { id: string; anio: number }[];
  anioDestino: { id: string; anio: number } | null;
  periodosAbiertos: string[];
  movimientos: MovimientoEstudiante[];
  resumen: Record<MovimientoEstudiante["motivo"], number>;
};

const sufijo = (codigo: string) => codigo.split("-").slice(1).join("-") || codigo;

/**
 * Plan de promoción del año activo al año destino: a qué curso va cada
 * estudiante según la decisión de la comisión. No escribe nada.
 */
export async function planPromocion(tx: Tx, institutionId: string, anioDestinoId?: string): Promise<PlanPromocion | null> {
  const [origen] = await tx
    .select({ id: academicYears.id, anio: academicYears.anio })
    .from(academicYears)
    .where(and(eq(academicYears.institutionId, institutionId), eq(academicYears.activo, true)));
  if (!origen) return null;

  const aniosDestino = await tx
    .select({ id: academicYears.id, anio: academicYears.anio })
    .from(academicYears)
    .where(and(eq(academicYears.institutionId, institutionId), gt(academicYears.anio, origen.anio)))
    .orderBy(asc(academicYears.anio));
  const destino = aniosDestino.find((a) => a.id === anioDestinoId) ?? aniosDestino[0] ?? null;

  const periodosAbiertos = (
    await tx
      .select({ nombre: periods.nombre, cerrado: periods.cerrado })
      .from(periods)
      .where(and(eq(periods.institutionId, institutionId), eq(periods.academicYearId, origen.id)))
      .orderBy(asc(periods.numero))
  )
    .filter((p) => !p.cerrado)
    .map((p) => p.nombre);

  const matriculas = await tx
    .select({
      enrollmentId: enrollments.id,
      studentId: enrollments.studentId,
      nombre: users.nombreCompleto,
      grupo: groups.codigo,
      gradoCodigo: gradeLevels.codigo,
      decision: promotionDecisions.decision,
    })
    .from(enrollments)
    .innerJoin(groups, eq(groups.id, enrollments.groupId))
    .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .leftJoin(promotionDecisions, eq(promotionDecisions.enrollmentId, enrollments.id))
    .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.academicYearId, origen.id), eq(enrollments.estado, "ACTIVA")))
    .orderBy(asc(gradeLevels.codigo), asc(groups.codigo), asc(users.nombreCompleto));

  const gruposDestino: GrupoDestino[] = destino
    ? await tx
        .select({ id: groups.id, codigo: groups.codigo, gradoCodigo: gradeLevels.codigo, capacidad: groups.capacidad })
        .from(groups)
        .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
        .where(and(eq(groups.institutionId, institutionId), eq(groups.academicYearId, destino.id)))
        .orderBy(asc(groups.codigo))
    : [];
  const yaEnDestino = new Set(
    destino
      ? (
          await tx
            .select({ studentId: enrollments.studentId })
            .from(enrollments)
            .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.academicYearId, destino.id)))
        ).map((e) => e.studentId)
      : [],
  );
  const maxGrado = Math.max(...matriculas.map((m) => m.gradoCodigo), 11);
  const ocupacion = new Map<string, number>();

  /** Curso del grado indicado con la misma letra; si no hay, el de menos estudiantes asignados en esta promoción. */
  const elegirGrupo = (gradoCodigo: number, grupoOrigen: string) => {
    const candidatos = gruposDestino.filter((g) => g.gradoCodigo === gradoCodigo);
    if (!candidatos.length) return null;
    const mismo = candidatos.find((g) => sufijo(g.codigo) === sufijo(grupoOrigen));
    const elegido = mismo ?? [...candidatos].sort((a, b) => (ocupacion.get(a.id) ?? 0) - (ocupacion.get(b.id) ?? 0))[0];
    ocupacion.set(elegido.id, (ocupacion.get(elegido.id) ?? 0) + 1);
    return elegido;
  };

  const movimientos: MovimientoEstudiante[] = matriculas.map((m) => {
    const base = { enrollmentId: m.enrollmentId, studentId: m.studentId, nombre: m.nombre ?? "", grupoOrigen: m.grupo, decision: m.decision };
    if (!m.decision) return { ...base, destinoId: null, destino: null, motivo: "SIN_DECISION" };
    if (yaEnDestino.has(m.studentId)) return { ...base, destinoId: null, destino: null, motivo: "YA_MATRICULADO" };
    const promovido = m.decision !== "NO_PROMOVIDO";
    if (promovido && m.gradoCodigo >= maxGrado) return { ...base, destinoId: null, destino: null, motivo: "GRADUADO" };
    const g = elegirGrupo(promovido ? m.gradoCodigo + 1 : m.gradoCodigo, m.grupo);
    if (!g) return { ...base, destinoId: null, destino: null, motivo: "SIN_GRUPO" };
    return { ...base, destinoId: g.id, destino: g.codigo, motivo: promovido ? "PROMOVIDO" : "REPITE" };
  });

  const resumen = { PROMOVIDO: 0, REPITE: 0, GRADUADO: 0, SIN_DECISION: 0, SIN_GRUPO: 0, YA_MATRICULADO: 0 };
  for (const mv of movimientos) resumen[mv.motivo]++;
  return { anioOrigen: origen, aniosDestino, anioDestino: destino, periodosAbiertos, movimientos, resumen };
}
