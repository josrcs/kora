import "server-only";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, withTenant } from "@/db/client";
import {
  academicYears,
  areas,
  enrollments,
  gradeLevels,
  grades,
  groups,
  institutions,
  issuedCertificates,
  periods,
  promotionDecisions,
  subjects,
  teacherAssignments,
  users,
  type DecisionPromocion,
  type TipoCertificado,
} from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { leerEscala } from "@/lib/grading/escala.server";
import { calcularDefinitiva, desempenoDe, type DesempenoCodigo, type Escala } from "@/lib/grading/calc";
import type { Membrete } from "@/features/portal/types";

export type MatriculaBuscada = {
  enrollmentId: string;
  anio: number;
  anioActivo: boolean;
  grado: string;
  grupo: string;
  estado: "ACTIVA" | "RETIRADA" | "TRASLADADA";
  periodosCerrados: number;
  periodos: number;
};

export type EstudianteBuscado = { id: string; nombre: string; tipoDocumento: string; documento: string; matriculas: MatriculaBuscada[] };

/** Búsqueda por documento (exacto o prefijo) o por nombre (sin tildes). Máximo 20. */
export async function buscarEstudiantes(session: Session, q: string): Promise<EstudianteBuscado[]> {
  const texto = q.trim();
  if (texto.length < 3) return [];
  const doc = texto.replace(/[.\s]/g, "");
  const sinTildes = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return withTenant(session, async (tx) => {
    const est = await tx
      .select({ id: users.id, nombre: users.nombreCompleto, tipoDocumento: users.tipoDocumento, documento: users.documentoIdentidad })
      .from(users)
      .where(
        and(
          eq(users.institutionId, session.institutionId),
          eq(users.rol, "STUDENT"),
          or(
            /^\d+$/.test(doc) ? sql`${users.documentoIdentidad} like ${doc + "%"}` : undefined,
            sql`translate(lower(${users.nombres} || ' ' || ${users.apellidos}), 'áéíóúüñ', 'aeiouun') like ${"%" + sinTildes.replace(/[%_\\]/g, "") + "%"}`,
          ),
        ),
      )
      .orderBy(asc(users.nombreCompleto))
      .limit(20);
    if (!est.length) return [];
    const mats = await tx
      .select({
        studentId: enrollments.studentId,
        enrollmentId: enrollments.id,
        anio: academicYears.anio,
        anioActivo: academicYears.activo,
        grado: gradeLevels.nombre,
        grupo: groups.codigo,
        estado: enrollments.estado,
        periodosCerrados: sql<number>`(select count(*)::int from periods p where p.academic_year_id = ${academicYears.id} and p.cerrado)`,
        periodos: sql<number>`(select count(*)::int from periods p where p.academic_year_id = ${academicYears.id})`,
      })
      .from(enrollments)
      .innerJoin(academicYears, eq(academicYears.id, enrollments.academicYearId))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .where(inArray(enrollments.studentId, est.map((e) => e.id)))
      .orderBy(desc(academicYears.anio));
    return est.map((e) => ({
      id: e.id,
      nombre: e.nombre ?? "",
      tipoDocumento: e.tipoDocumento,
      documento: e.documento,
      matriculas: mats
        .filter((m) => m.studentId === e.id)
        .map((m) => ({
          enrollmentId: m.enrollmentId,
          anio: m.anio,
          anioActivo: m.anioActivo,
          grado: m.grado,
          grupo: m.grupo,
          estado: m.estado,
          periodosCerrados: m.periodosCerrados,
          periodos: m.periodos,
        })),
    }));
  });
}

export type CertificadoReciente = {
  id: string;
  tipo: TipoCertificado;
  numero: string;
  estudiante: string;
  documento: string;
  grado: string;
  anio: number;
  destino: string;
  emisor: string;
  createdAt: string;
};

export const numeroCertificado = (anio: number, consecutivo: number) => `${anio}-${String(consecutivo).padStart(4, "0")}`;

export async function certificadosRecientes(session: Session): Promise<CertificadoReciente[]> {
  const estudiante = alias(users, "estudiante_cert");
  const emisor = alias(users, "emisor_cert");
  const filas = await withTenant(session, (tx) =>
    tx
      .select({
        id: issuedCertificates.id,
        tipo: issuedCertificates.tipo,
        anioEmision: issuedCertificates.anioEmision,
        consecutivo: issuedCertificates.consecutivo,
        estudiante: estudiante.nombreCompleto,
        documento: estudiante.documentoIdentidad,
        grado: gradeLevels.nombre,
        anio: academicYears.anio,
        destino: issuedCertificates.destino,
        emisor: sql<string>`${emisor.nombres} || ' ' || ${emisor.apellidos}`,
        createdAt: issuedCertificates.createdAt,
      })
      .from(issuedCertificates)
      .innerJoin(enrollments, eq(enrollments.id, issuedCertificates.enrollmentId))
      .innerJoin(estudiante, eq(estudiante.id, enrollments.studentId))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .innerJoin(academicYears, eq(academicYears.id, enrollments.academicYearId))
      .innerJoin(emisor, eq(emisor.id, issuedCertificates.emitidoPor))
      .where(eq(issuedCertificates.institutionId, session.institutionId))
      .orderBy(desc(issuedCertificates.createdAt))
      .limit(25),
  );
  return filas.map((f) => ({
    id: f.id,
    tipo: f.tipo,
    numero: numeroCertificado(f.anioEmision, f.consecutivo),
    estudiante: f.estudiante ?? "",
    documento: f.documento,
    grado: f.grado,
    anio: f.anio,
    destino: f.destino,
    emisor: f.emisor,
    createdAt: f.createdAt.toISOString(),
  }));
}

export type FilaCertificado = { asignatura: string; intensidadHoraria: number; nota: number | null; desempeno: DesempenoCodigo | null };

export type DatosCertificado = {
  tipo: TipoCertificado;
  numero: string;
  codigo: string;
  destino: string;
  expedido: string;
  membrete: Membrete;
  estudiante: { nombre: string; tipoDocumento: string; documento: string; grado: string; grupo: string; jornada: string; estado: string; fechaMatricula: string; fechaRetiro: string | null };
  anio: number;
  anioActivo: boolean;
  rector: string | null;
  emisor: { nombre: string; rol: string };
  /** Solo en el certificado de notas. */
  notas: {
    escala: Escala;
    areas: { nombre: string; filas: FilaCertificado[] }[];
    periodosCerrados: { numero: number; nombre: string }[];
    periodosTotales: number;
    decision: DecisionPromocion | null;
    promedio: number | null;
  } | null;
};

/** Todo lo que lleva el PDF de un certificado ya expedido (se puede volver a descargar idéntico). */
export async function datosCertificado(session: Session, certificadoId: string): Promise<DatosCertificado | null> {
  return withTenant(session, async (tx) => {
    const estudiante = alias(users, "estudiante_cert");
    const emisor = alias(users, "emisor_cert");
    const [c] = await tx
      .select({
        tipo: issuedCertificates.tipo,
        anioEmision: issuedCertificates.anioEmision,
        consecutivo: issuedCertificates.consecutivo,
        codigo: issuedCertificates.codigo,
        destino: issuedCertificates.destino,
        createdAt: issuedCertificates.createdAt,
        estudianteNombre: sql<string>`${estudiante.nombres} || ' ' || ${estudiante.apellidos}`,
        tipoDocumento: estudiante.tipoDocumento,
        documento: estudiante.documentoIdentidad,
        enrollmentId: enrollments.id,
        groupId: enrollments.groupId,
        academicYearId: enrollments.academicYearId,
        estado: enrollments.estado,
        fechaMatricula: enrollments.fechaMatricula,
        fechaRetiro: enrollments.fechaRetiro,
        grado: gradeLevels.nombre,
        grupo: groups.codigo,
        jornada: groups.jornada,
        anio: academicYears.anio,
        anioActivo: academicYears.activo,
        emisorNombre: sql<string>`${emisor.nombres} || ' ' || ${emisor.apellidos}`,
        emisorRol: emisor.rol,
      })
      .from(issuedCertificates)
      .innerJoin(enrollments, eq(enrollments.id, issuedCertificates.enrollmentId))
      .innerJoin(estudiante, eq(estudiante.id, enrollments.studentId))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .innerJoin(academicYears, eq(academicYears.id, enrollments.academicYearId))
      .innerJoin(emisor, eq(emisor.id, issuedCertificates.emitidoPor))
      .where(and(eq(issuedCertificates.id, certificadoId), eq(issuedCertificates.institutionId, session.institutionId)));
    if (!c) return null;

    const [membrete] = await tx
      .select({
        nombre: institutions.nombre,
        codigoDane: institutions.codigoDane,
        nit: institutions.nit,
        municipio: institutions.municipio,
        departamento: institutions.departamento,
        direccion: institutions.direccion,
        telefono: institutions.telefono,
        resolucion: institutions.resolucion,
        logoUrl: institutions.logoUrl,
      })
      .from(institutions)
      .where(eq(institutions.id, session.institutionId));
    const [rector] = await tx
      .select({ nombre: sql<string>`${users.nombres} || ' ' || ${users.apellidos}` })
      .from(users)
      .where(and(eq(users.institutionId, session.institutionId), eq(users.rol, "RECTOR"), eq(users.activo, true)))
      .limit(1);

    let notas: DatosCertificado["notas"] = null;
    if (c.tipo === "CERTIFICADO_NOTAS") {
      const escala = await leerEscala(tx, session.institutionId);
      const pers = await tx
        .select({ id: periods.id, numero: periods.numero, nombre: periods.nombre, porcentaje: periods.porcentaje, cerrado: periods.cerrado })
        .from(periods)
        .where(eq(periods.academicYearId, c.academicYearId))
        .orderBy(asc(periods.numero));
      const cerrados = pers.filter((p) => p.cerrado);
      const carga = await tx
        .select({ id: teacherAssignments.id, asignatura: subjects.nombre, area: areas.nombre, ih: teacherAssignments.intensidadHoraria })
        .from(teacherAssignments)
        .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
        .innerJoin(areas, eq(areas.id, subjects.areaId))
        .where(eq(teacherAssignments.groupId, c.groupId))
        .orderBy(asc(areas.orden), asc(subjects.nombre));
      const cal = cerrados.length
        ? await tx
            .select({ asignacion: grades.teacherAssignmentId, periodId: grades.periodId, nota: grades.notaFinal })
            .from(grades)
            .where(and(eq(grades.enrollmentId, c.enrollmentId), inArray(grades.periodId, cerrados.map((p) => p.id))))
        : [];
      const porArea = new Map<string, FilaCertificado[]>();
      const finales: number[] = [];
      for (const a of carga) {
        const deEsta = Object.fromEntries(cal.filter((x) => x.asignacion === a.id).map((x) => [x.periodId, x.nota]));
        const r = calcularDefinitiva(cerrados, deEsta, escala.decimales);
        const nota = r.nota ?? r.parcial;
        if (nota !== null) finales.push(nota);
        porArea.set(a.area, [...(porArea.get(a.area) ?? []), { asignatura: a.asignatura, intensidadHoraria: a.ih, nota, desempeno: desempenoDe(nota, escala) }]);
      }
      const [dec] = await tx.select({ decision: promotionDecisions.decision }).from(promotionDecisions).where(eq(promotionDecisions.enrollmentId, c.enrollmentId));
      notas = {
        escala,
        areas: [...porArea.entries()].map(([nombre, filas]) => ({ nombre, filas })),
        periodosCerrados: cerrados.map((p) => ({ numero: p.numero, nombre: p.nombre })),
        periodosTotales: pers.length,
        decision: dec?.decision ?? null,
        promedio: finales.length ? Math.round((finales.reduce((s, n) => s + n, 0) / finales.length) * 100) / 100 : null,
      };
    }

    return {
      tipo: c.tipo,
      numero: numeroCertificado(c.anioEmision, c.consecutivo),
      codigo: c.codigo,
      destino: c.destino,
      expedido: c.createdAt.toISOString(),
      membrete,
      estudiante: {
        nombre: c.estudianteNombre,
        tipoDocumento: c.tipoDocumento,
        documento: c.documento,
        grado: c.grado,
        grupo: c.grupo,
        jornada: c.jornada,
        estado: c.estado,
        fechaMatricula: c.fechaMatricula,
        fechaRetiro: c.fechaRetiro,
      },
      anio: c.anio,
      anioActivo: c.anioActivo,
      rector: rector?.nombre ?? null,
      emisor: { nombre: c.emisorNombre, rol: c.emisorRol },
      notas,
    };
  });
}

export type Verificacion = {
  colegio: string;
  codigoDane: string;
  municipio: string;
  tipo: TipoCertificado;
  consecutivo: string;
  estudiante: string;
  documento: string;
  grado: string;
  anio: number;
  expedido: string;
};

/** Verificación pública por código (sin sesión): función SECURITY DEFINER que no devuelve notas. */
export async function verificarCertificado(codigo: string): Promise<Verificacion | null> {
  const limpio = codigo.trim().toUpperCase();
  if (!/^[2-9A-HJKMNP-Z]{10}$/.test(limpio)) return null;
  const { rows } = await db.execute<{
    colegio: string;
    codigo_dane: string;
    municipio: string;
    tipo: TipoCertificado;
    consecutivo: string;
    estudiante: string;
    documento: string;
    grado: string;
    anio: number;
    expedido: Date | string;
  }>(sql`select * from fn_verificar_certificado(${limpio})`);
  const r = rows[0];
  if (!r) return null;
  return {
    colegio: r.colegio,
    codigoDane: r.codigo_dane,
    municipio: r.municipio,
    tipo: r.tipo,
    consecutivo: r.consecutivo,
    estudiante: r.estudiante,
    documento: r.documento,
    grado: r.grado,
    anio: r.anio,
    expedido: new Date(r.expedido).toISOString(),
  };
}
