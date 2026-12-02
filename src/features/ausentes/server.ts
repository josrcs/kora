import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { withTenant, type Tx } from "@/db/client";
import { periods, studentGuardians, users } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { leerAnioActivo } from "@/features/periodos/server/queries";
import type { Alcance } from "./filtros";

/**
 * Reporte de inasistencia para coordinación: quién faltó en una fecha en todo
 * el colegio (para llamar a la casa el mismo día) y quién acumula fallas sin
 * excusa en el periodo o en el año. Sale de la asistencia por clase (0008).
 */

export type Contacto = { nombre: string; parentesco: string; telefono: string | null; email: string | null; principal: boolean };

export type AusenteDia = {
  enrollmentId: string;
  nombre: string;
  documento: string;
  grado: string;
  grupo: string;
  /** Clases registradas ese día para el estudiante y en cuántas faltó (con o sin excusa). */
  clasesRegistradas: number;
  clasesAusente: number;
  horasAusente: number;
  horasExcusa: number;
  asignaturas: { nombre: string; estado: "AUSENTE" | "EXCUSA" }[];
  contactos: Contacto[];
};

export type Acumulado = {
  enrollmentId: string;
  nombre: string;
  documento: string;
  grado: string;
  grupo: string;
  horasAusente: number;
  horasExcusa: number;
  horasRegistradas: number;
  /** Horas sin excusa / horas de clase registradas del estudiante (0–100). */
  porcentaje: number;
  diasAusente: number;
  ultimaFalla: string | null;
  contactos: Contacto[];
};

export { UMBRALES, type Alcance } from "./filtros";

export type ReporteAusentes = {
  fecha: string;
  anio: number;
  /** Cursos que pasaron lista ese día frente a los cursos con estudiantes. */
  cobertura: { cursosConLista: number; cursos: number; clases: number };
  ausentes: AusenteDia[];
  /** Último día anterior con asistencia registrada (para saltar cuando la fecha no tiene datos). */
  ultimoDiaConDatos: string | null;
  alcance: Alcance;
  rango: { desde: string; hasta: string; nombre: string };
  umbral: number;
  acumulados: Acumulado[];
};

async function contactosDe(tx: Tx, institutionId: string, studentIds: string[]) {
  const mapa = new Map<string, Contacto[]>();
  if (!studentIds.length) return mapa;
  const filas = await tx
    .select({
      studentId: studentGuardians.studentId,
      nombre: sql<string>`${users.nombres} || ' ' || ${users.apellidos}`,
      parentesco: studentGuardians.parentesco,
      telefono: users.telefono,
      email: users.email,
      principal: studentGuardians.esPrincipal,
    })
    .from(studentGuardians)
    .innerJoin(users, eq(users.id, studentGuardians.guardianId))
    .where(and(eq(studentGuardians.institutionId, institutionId), inArray(studentGuardians.studentId, studentIds), eq(users.activo, true)))
    .orderBy(desc(studentGuardians.esPrincipal), asc(users.apellidos));
  for (const f of filas) {
    const l = mapa.get(f.studentId) ?? [];
    l.push({ nombre: f.nombre, parentesco: f.parentesco, telefono: f.telefono, email: f.email, principal: f.principal });
    mapa.set(f.studentId, l);
  }
  return mapa;
}

export async function getReporteAusentes(session: Session, fecha: string, alcance: Alcance, umbral: number): Promise<ReporteAusentes | null> {
  return withTenant(session, async (tx) => {
    const anio = await leerAnioActivo(tx, session.institutionId);
    if (!anio) return null;
    const inst = session.institutionId;

    /* ---------- ausentes de la fecha ---------- */
    const { rows: dia } = await tx.execute<{
      enrollment_id: string;
      student_id: string;
      nombre: string;
      documento: string;
      grado: string;
      grupo: string;
      registradas: number;
      ausente: number;
      horas_ausente: number;
      horas_excusa: number;
      asignaturas: { nombre: string; estado: "AUSENTE" | "EXCUSA" }[];
    }>(sql`
      select e.id as enrollment_id, u.id as student_id, u.nombre_completo as nombre, u.documento_identidad as documento,
             gl.nombre as grado, g.codigo as grupo,
             count(*)::int as registradas,
             count(*) filter (where r.estado in ('AUSENTE', 'EXCUSA'))::int as ausente,
             coalesce(sum(s.horas) filter (where r.estado = 'AUSENTE'), 0)::int as horas_ausente,
             coalesce(sum(s.horas) filter (where r.estado = 'EXCUSA'), 0)::int as horas_excusa,
             coalesce(json_agg(json_build_object('nombre', sj.nombre, 'estado', r.estado) order by sj.nombre)
                        filter (where r.estado in ('AUSENTE', 'EXCUSA')), '[]') as asignaturas
        from attendance_records r
        join attendance_sessions s on s.id = r.session_id
        join teacher_assignments ta on ta.id = s.teacher_assignment_id
        join subjects sj on sj.id = ta.subject_id
        join enrollments e on e.id = r.enrollment_id
        join users u on u.id = e.student_id
        join groups g on g.id = e.group_id
        join grade_levels gl on gl.id = g.grade_level_id
       where s.institution_id = ${inst} and s.fecha = ${fecha} and e.estado = 'ACTIVA'
       group by e.id, u.id, gl.codigo, gl.nombre, g.codigo
      having count(*) filter (where r.estado in ('AUSENTE', 'EXCUSA')) > 0
       order by gl.codigo, g.codigo, u.nombre_completo`);

    const { rows: cob } = await tx.execute<{ con_lista: number; cursos: number; clases: number }>(sql`
      select (select count(distinct ta.group_id) from attendance_sessions s join teacher_assignments ta on ta.id = s.teacher_assignment_id
               where s.institution_id = ${inst} and s.fecha = ${fecha})::int as con_lista,
             (select count(distinct e.group_id) from enrollments e
               where e.institution_id = ${inst} and e.academic_year_id = ${anio.id} and e.estado = 'ACTIVA')::int as cursos,
             (select count(*) from attendance_sessions s where s.institution_id = ${inst} and s.fecha = ${fecha})::int as clases`);

    const { rows: ultimo } = await tx.execute<{ fecha: string | null }>(sql`
      select max(s.fecha)::text as fecha from attendance_sessions s where s.institution_id = ${inst} and s.fecha < ${fecha}`);

    /* ---------- rango del acumulado: el periodo de la fecha (o el último que empezó) o el año ---------- */
    const pers = await tx
      .select({ nombre: periods.nombre, desde: periods.fechaInicio, hasta: periods.fechaFin })
      .from(periods)
      .where(and(eq(periods.institutionId, inst), eq(periods.academicYearId, anio.id)))
      .orderBy(asc(periods.numero));
    const periodo = pers.find((p) => p.desde <= fecha && fecha <= p.hasta) ?? [...pers].reverse().find((p) => p.desde <= fecha) ?? pers[0];
    const rango =
      alcance === "periodo" && periodo
        ? periodo
        : {
            nombre: `Año ${anio.anio}`,
            desde: pers[0]?.desde ?? anio.fechaInicio ?? `${anio.anio}-01-01`,
            hasta: pers.at(-1)?.hasta ?? anio.fechaFin ?? `${anio.anio}-12-31`,
          };

    const { rows: acum } = await tx.execute<{
      enrollment_id: string;
      student_id: string;
      nombre: string;
      documento: string;
      grado: string;
      grupo: string;
      horas_ausente: number;
      horas_excusa: number;
      horas: number;
      dias: number;
      ultima: string | null;
    }>(sql`
      select * from (
        select e.id as enrollment_id, u.id as student_id, u.nombre_completo as nombre, u.documento_identidad as documento,
               gl.nombre as grado, g.codigo as grupo, gl.codigo as orden_grado,
               coalesce(sum(s.horas) filter (where r.estado = 'AUSENTE'), 0)::int as horas_ausente,
               coalesce(sum(s.horas) filter (where r.estado = 'EXCUSA'), 0)::int as horas_excusa,
               sum(s.horas)::int as horas,
               count(distinct s.fecha) filter (where r.estado = 'AUSENTE')::int as dias,
               (max(s.fecha) filter (where r.estado = 'AUSENTE'))::text as ultima
          from attendance_records r
          join attendance_sessions s on s.id = r.session_id
          join enrollments e on e.id = r.enrollment_id
          join users u on u.id = e.student_id
          join groups g on g.id = e.group_id
          join grade_levels gl on gl.id = g.grade_level_id
         where s.institution_id = ${inst} and e.academic_year_id = ${anio.id} and e.estado = 'ACTIVA'
           and s.fecha between ${rango.desde} and ${rango.hasta}
         group by e.id, u.id, gl.codigo, gl.nombre, g.codigo
      ) t
      -- Con menos de 6 horas registradas el porcentaje no dice nada todavía.
      where t.horas >= 6 and t.horas_ausente * 100.0 / t.horas >= ${umbral}
      order by t.horas_ausente * 1.0 / t.horas desc, t.horas_ausente desc
      limit 300`);

    const contactos = await contactosDe(tx, inst, [...new Set([...dia.map((d) => d.student_id), ...acum.map((a) => a.student_id)])]);

    return {
      fecha,
      anio: anio.anio,
      cobertura: { cursosConLista: cob[0]?.con_lista ?? 0, cursos: cob[0]?.cursos ?? 0, clases: cob[0]?.clases ?? 0 },
      ultimoDiaConDatos: dia.length ? null : (ultimo[0]?.fecha ?? null),
      ausentes: dia.map((d) => ({
        enrollmentId: d.enrollment_id,
        nombre: d.nombre,
        documento: d.documento,
        grado: d.grado,
        grupo: d.grupo,
        clasesRegistradas: d.registradas,
        clasesAusente: d.ausente,
        horasAusente: d.horas_ausente,
        horasExcusa: d.horas_excusa,
        asignaturas: d.asignaturas,
        contactos: contactos.get(d.student_id) ?? [],
      })),
      alcance,
      rango: { desde: rango.desde, hasta: rango.hasta, nombre: rango.nombre },
      umbral,
      acumulados: acum.map((a) => ({
        enrollmentId: a.enrollment_id,
        nombre: a.nombre,
        documento: a.documento,
        grado: a.grado,
        grupo: a.grupo,
        horasAusente: a.horas_ausente,
        horasExcusa: a.horas_excusa,
        horasRegistradas: a.horas,
        porcentaje: Math.round((a.horas_ausente * 1000) / a.horas) / 10,
        diasAusente: a.dias,
        ultimaFalla: a.ultima,
        contactos: contactos.get(a.student_id) ?? [],
      })),
    };
  });
}
