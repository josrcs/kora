import "server-only";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, withTenant, type Tx } from "@/db/client";
import {
  academicYears,
  areas,
  certificateTemplates,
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
import { leerEscala } from "@/lib/notas/escala";
import { calcularDefinitiva, desempenoDe, type DesempenoCodigo, type Escala } from "@/lib/notas/calc";
import type { Membrete } from "@/features/portal/types";
import { fechaLarga } from "@/lib/fechas";
import { TIPO_DOCUMENTO } from "@/lib/etiquetas";
import { archivosDelColegio, nombresDirectivos } from "@/features/documentos/server";
import { contenidoSchema, PLANTILLAS_KORA, plantillaKoraDe, type ContenidoPlantilla, type Marcador, type PlantillaCompleta } from "./plantillas";
import { JORNADA_LABEL } from "@/lib/etiquetas";
import { sinTildes } from "@/lib/texto";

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
  const normalizado = sinTildes(texto);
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
            sql`translate(lower(${users.nombres} || ' ' || ${users.apellidos}), 'áéíóúüñ', 'aeiouun') like ${"%" + normalizado.replace(/[%_\\]/g, "") + "%"}`,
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
      .where(
        inArray(
          enrollments.studentId,
          est.map((e) => e.id),
        ),
      )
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

/** Copia de la plantilla con la que se expidió (o se previsualiza) un documento. */
export type PlantillaCopia = { nombre: string; base: TipoCertificado; contenido: ContenidoPlantilla };

export type DatosCertificado = {
  tipo: TipoCertificado;
  numero: string;
  codigo: string;
  destino: string;
  expedido: string;
  membrete: Membrete;
  estudiante: {
    nombre: string;
    tipoDocumento: string;
    documento: string;
    grado: string;
    grupo: string;
    jornada: string;
    estado: string;
    fechaMatricula: string;
    fechaRetiro: string | null;
  };
  anio: number;
  anioActivo: boolean;
  rector: string | null;
  emisor: { nombre: string; rol: string };
  plantilla: PlantillaCopia;
  /** Valores de los datos automáticos ({{estudiante}}…) para este documento. */
  valores: Record<Marcador, string>;
  /** Imágenes del colegio disponibles (módulo «documentos»). */
  hayLogo: boolean;
  hayMembrete: boolean;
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

const CARGO: Record<string, string> = { ADMIN: "Secretaría académica", COORDINATOR: "Coordinación académica", RECTOR: "Rectoría" };

/** "a los 15 días del mes de marzo de 2026" (forma usual de los certificados colombianos). */
export function fechaExpedicion(iso: string) {
  const f = new Date(iso);
  const dia = Number(f.toLocaleDateString("en-US", { day: "numeric", timeZone: "America/Bogota" }));
  const mes = f.toLocaleDateString("es-CO", { month: "long", timeZone: "America/Bogota" });
  const anio = f.toLocaleDateString("en-US", { year: "numeric", timeZone: "America/Bogota" });
  return `${dia === 1 ? "al primer día" : `a los ${dia} días`} del mes de ${mes} de ${anio}`;
}

/** La copia guardada, validada; si no hay (certificados de antes de las plantillas) o no es válida, la de Kora. */
export function plantillaDeCopia(copia: unknown, tipo: TipoCertificado): PlantillaCopia {
  const c = copia as Partial<PlantillaCopia> | null;
  const contenido = contenidoSchema.safeParse(c?.contenido);
  if (c && contenido.success && (c.base === "CONSTANCIA" || c.base === "CERTIFICADO_NOTAS")) {
    return { nombre: String(c.nombre ?? ""), base: c.base, contenido: contenido.data };
  }
  const k = plantillaKoraDe(tipo);
  return { nombre: k.nombre, base: k.base, contenido: k.contenido };
}

type Emision = {
  tipo: TipoCertificado;
  numero: string;
  codigo: string;
  destino: string;
  expedido: string;
  emisor: { nombre: string; rol: string };
  plantilla: PlantillaCopia;
};

/** Arma todo lo que lleva el PDF a partir de la matrícula y de los datos de la emisión. */
async function armarDatos(tx: Tx, session: Session, enrollmentId: string, e: Emision): Promise<DatosCertificado | null> {
  const estudiante = alias(users, "estudiante_cert");
  const [m] = await tx
    .select({
      estudianteNombre: sql<string>`${estudiante.nombres} || ' ' || ${estudiante.apellidos}`,
      tipoDocumento: estudiante.tipoDocumento,
      documento: estudiante.documentoIdentidad,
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
    })
    .from(enrollments)
    .innerJoin(estudiante, eq(estudiante.id, enrollments.studentId))
    .innerJoin(groups, eq(groups.id, enrollments.groupId))
    .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
    .innerJoin(academicYears, eq(academicYears.id, enrollments.academicYearId))
    .where(and(eq(enrollments.id, enrollmentId), eq(enrollments.institutionId, session.institutionId)));
  if (!m) return null;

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
  const directivos = await nombresDirectivos(tx, session.institutionId);
  const archivos = session.modulos.includes("documentos") ? await archivosDelColegio(tx, session.institutionId) : {};

  let notas: DatosCertificado["notas"] = null;
  if (e.plantilla.base === "CERTIFICADO_NOTAS") {
    const escala = await leerEscala(tx, session.institutionId);
    const pers = await tx
      .select({ id: periods.id, numero: periods.numero, nombre: periods.nombre, porcentaje: periods.porcentaje, cerrado: periods.cerrado })
      .from(periods)
      .where(eq(periods.academicYearId, m.academicYearId))
      .orderBy(asc(periods.numero));
    const cerrados = pers.filter((p) => p.cerrado);
    const carga = await tx
      .select({ id: teacherAssignments.id, asignatura: subjects.nombre, area: areas.nombre, ih: teacherAssignments.intensidadHoraria })
      .from(teacherAssignments)
      .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
      .innerJoin(areas, eq(areas.id, subjects.areaId))
      .where(eq(teacherAssignments.groupId, m.groupId))
      .orderBy(asc(areas.orden), asc(subjects.nombre));
    const cal = cerrados.length
      ? await tx
          .select({ asignacion: grades.teacherAssignmentId, periodId: grades.periodId, nota: grades.notaFinal })
          .from(grades)
          .where(
            and(
              eq(grades.enrollmentId, enrollmentId),
              inArray(
                grades.periodId,
                cerrados.map((p) => p.id),
              ),
            ),
          )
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
    const [dec] = await tx.select({ decision: promotionDecisions.decision }).from(promotionDecisions).where(eq(promotionDecisions.enrollmentId, enrollmentId));
    notas = {
      escala,
      areas: [...porArea.entries()].map(([nombre, filas]) => ({ nombre, filas })),
      periodosCerrados: cerrados.map((p) => ({ numero: p.numero, nombre: p.nombre })),
      periodosTotales: pers.length,
      decision: dec?.decision ?? null,
      promedio: finales.length ? Math.round((finales.reduce((s, n) => s + n, 0) / finales.length) * 100) / 100 : null,
    };
  }

  const enCurso = notas ? notas.periodosCerrados.length < notas.periodosTotales : m.anioActivo;
  const aQuienInteresa = /^a quien interese$/i.test(e.destino.trim());
  const valores: Record<Marcador, string> = {
    estudiante: m.estudianteNombre.toUpperCase(),
    documento: `${TIPO_DOCUMENTO[m.tipoDocumento] ?? m.tipoDocumento} No. ${m.documento}`,
    grado: m.grado,
    curso: m.grupo,
    jornada: (JORNADA_LABEL[m.jornada] ?? m.jornada).toLowerCase(),
    anio: String(m.anio),
    fecha_matricula: fechaLarga(m.fechaMatricula),
    colegio: membrete.nombre,
    dane: membrete.codigoDane,
    municipio: membrete.municipio,
    departamento: membrete.departamento,
    fecha_expedicion: fechaExpedicion(e.expedido),
    destino_frase: aQuienInteresa ? "a quien interese" : `con destino a ${e.destino}`,
    destino: e.destino,
    rector: directivos.rector ?? "",
    coordinador: directivos.coordinador ?? "",
    emisor: e.emisor.nombre,
    cargo_emisor: CARGO[e.emisor.rol] ?? "",
    cursa_o_curso: enCurso ? "cursa" : "cursó",
    alcance_valoraciones:
      notas && enCurso ? `acumuladas a la fecha (${notas.periodosCerrados.map((p) => p.nombre).join(", ")} de ${notas.periodosTotales} periodos)` : "finales",
    nota_retiro: m.estado === "RETIRADA" && m.fechaRetiro ? `, hasta su retiro el ${fechaLarga(m.fechaRetiro)}` : "",
  };

  return {
    tipo: e.tipo,
    numero: e.numero,
    codigo: e.codigo,
    destino: e.destino,
    expedido: e.expedido,
    membrete,
    estudiante: {
      nombre: m.estudianteNombre,
      tipoDocumento: m.tipoDocumento,
      documento: m.documento,
      grado: m.grado,
      grupo: m.grupo,
      jornada: m.jornada,
      estado: m.estado,
      fechaMatricula: m.fechaMatricula,
      fechaRetiro: m.fechaRetiro,
    },
    anio: m.anio,
    anioActivo: m.anioActivo,
    rector: directivos.rector,
    emisor: e.emisor,
    plantilla: e.plantilla,
    valores,
    hayLogo: !!archivos.LOGO,
    hayMembrete: !!archivos.MEMBRETE,
    notas,
  };
}

/** Todo lo que lleva el PDF de un certificado ya expedido (se puede volver a descargar idéntico). */
export async function datosCertificado(session: Session, certificadoId: string): Promise<DatosCertificado | null> {
  return withTenant(session, async (tx) => {
    const emisor = alias(users, "emisor_cert");
    const [c] = await tx
      .select({
        tipo: issuedCertificates.tipo,
        enrollmentId: issuedCertificates.enrollmentId,
        anioEmision: issuedCertificates.anioEmision,
        consecutivo: issuedCertificates.consecutivo,
        codigo: issuedCertificates.codigo,
        destino: issuedCertificates.destino,
        createdAt: issuedCertificates.createdAt,
        plantilla: issuedCertificates.plantilla,
        emisorNombre: sql<string>`${emisor.nombres} || ' ' || ${emisor.apellidos}`,
        emisorRol: emisor.rol,
      })
      .from(issuedCertificates)
      .innerJoin(emisor, eq(emisor.id, issuedCertificates.emitidoPor))
      .where(and(eq(issuedCertificates.id, certificadoId), eq(issuedCertificates.institutionId, session.institutionId)));
    if (!c) return null;
    return armarDatos(tx, session, c.enrollmentId, {
      tipo: c.tipo,
      numero: numeroCertificado(c.anioEmision, c.consecutivo),
      codigo: c.codigo,
      destino: c.destino,
      expedido: c.createdAt.toISOString(),
      emisor: { nombre: c.emisorNombre, rol: c.emisorRol },
      plantilla: plantillaDeCopia(c.plantilla, c.tipo),
    });
  });
}

/** Documento de muestra (sin consecutivo ni registro) para la vista previa de una plantilla. */
export async function datosMuestra(session: Session, enrollmentId: string, plantilla: PlantillaCopia): Promise<DatosCertificado | null> {
  return withTenant(session, async (tx) => {
    const [yo] = await tx
      .select({ nombre: sql<string>`${users.nombres} || ' ' || ${users.apellidos}`, rol: users.rol })
      .from(users)
      .where(eq(users.id, session.userId));
    return armarDatos(tx, session, enrollmentId, {
      tipo: plantilla.base,
      numero: `${new Date().getFullYear()}-MUESTRA`,
      codigo: "MUESTRA000",
      destino: "A quien interese",
      expedido: new Date().toISOString(),
      emisor: { nombre: yo?.nombre ?? "", rol: yo?.rol ?? "ADMIN" },
      plantilla,
    });
  });
}

/** Una matrícula para la vista previa: la primera vigente del año activo (con periodos cerrados si la plantilla lleva notas). */
export async function matriculaDeMuestra(session: Session): Promise<string | null> {
  const [m] = await withTenant(session, (tx) =>
    tx
      .select({ id: enrollments.id })
      .from(enrollments)
      .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .where(and(eq(enrollments.institutionId, session.institutionId), eq(enrollments.estado, "ACTIVA")))
      .orderBy(asc(gradeLevels.codigo), asc(groups.codigo))
      .limit(1),
  );
  return m?.id ?? null;
}

/** Plantillas para expedir: las de Kora y, con el módulo «documentos», las del colegio. */
export async function listarPlantillas(session: Session, { incluirInactivas = false } = {}): Promise<PlantillaCompleta[]> {
  if (!session.modulos.includes("documentos")) return PLANTILLAS_KORA;
  const filas = await withTenant(session, (tx) =>
    tx
      .select()
      .from(certificateTemplates)
      .where(and(eq(certificateTemplates.institutionId, session.institutionId), incluirInactivas ? undefined : eq(certificateTemplates.activo, true)))
      .orderBy(asc(certificateTemplates.nombre)),
  );
  const propias: PlantillaCompleta[] = [];
  for (const f of filas) {
    const c = contenidoSchema.safeParse(f.contenido);
    if (c.success) propias.push({ id: f.id, nombre: f.nombre, base: f.base, soloVigentes: f.soloVigentes, contenido: c.data, propia: true, activo: f.activo });
  }
  return [...PLANTILLAS_KORA, ...propias];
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
