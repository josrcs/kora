import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { withTenant } from "@/db/client";
import { academicYears, enrollments, gradeLevels, groups, institutions, studentGuardians, users } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import type { Hoja } from "@/lib/xlsx";
import { getConsolidado } from "@/features/consolidado/server";
import { formatNota, reprueba } from "@/lib/grading/calc";
import { dividirEnDos, mayusculasSimat } from "./nombres";

type FilaMatricula = {
  tipoDocumento: string;
  documento: string;
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  gradoCodigo: number;
  grado: string;
  grupo: string;
  jornada: string;
  estado: "ACTIVA" | "RETIRADA" | "TRASLADADA";
  fechaMatricula: string;
  fechaRetiro: string | null;
  motivoRetiro: string | null;
  acudiente: string | null;
  parentesco: string | null;
  acudienteDocumento: string | null;
  acudienteTelefono: string | null;
  acudienteEmail: string | null;
};

const JORNADA: Record<string, string> = { MANANA: "MAÑANA", TARDE: "TARDE", NOCHE: "NOCHE", UNICA: "ÚNICA", FIN_DE_SEMANA: "FIN DE SEMANA" };
const ESTADO: Record<string, string> = { ACTIVA: "Activa", RETIRADA: "Retirada", TRASLADADA: "Trasladada" };

async function matriculasDelAnio(session: Session) {
  return withTenant(session, async (tx) => {
    const [anio] = await tx
      .select({ id: academicYears.id, anio: academicYears.anio, dane: institutions.codigoDane, colegio: institutions.nombre })
      .from(academicYears)
      .innerJoin(institutions, eq(institutions.id, academicYears.institutionId))
      .where(and(eq(academicYears.institutionId, session.institutionId), eq(academicYears.activo, true)));
    if (!anio) return null;
    const acudiente = alias(users, "acudiente_exp");
    const filas: FilaMatricula[] = await tx
      .select({
        tipoDocumento: users.tipoDocumento,
        documento: users.documentoIdentidad,
        nombres: users.nombres,
        apellidos: users.apellidos,
        email: users.email,
        telefono: users.telefono,
        gradoCodigo: gradeLevels.codigo,
        grado: gradeLevels.nombre,
        grupo: groups.codigo,
        jornada: groups.jornada,
        estado: enrollments.estado,
        fechaMatricula: enrollments.fechaMatricula,
        fechaRetiro: enrollments.fechaRetiro,
        motivoRetiro: enrollments.motivoRetiro,
        acudiente: sql<string | null>`${acudiente.nombres} || ' ' || ${acudiente.apellidos}`,
        parentesco: studentGuardians.parentesco,
        acudienteDocumento: acudiente.documentoIdentidad,
        acudienteTelefono: acudiente.telefono,
        acudienteEmail: acudiente.email,
      })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .leftJoin(studentGuardians, and(eq(studentGuardians.studentId, enrollments.studentId), eq(studentGuardians.esPrincipal, true)))
      .leftJoin(acudiente, eq(acudiente.id, studentGuardians.guardianId))
      .where(and(eq(enrollments.institutionId, session.institutionId), eq(enrollments.academicYearId, anio.id)))
      .orderBy(asc(gradeLevels.codigo), asc(groups.codigo), asc(users.apellidos), asc(users.nombres));
    return { anio: anio.anio, dane: anio.dane.trim(), colegio: anio.colegio, filas };
  });
}

/** Matrículas del año activo con acudiente principal (secretaría). */
export async function hojasMatriculas(session: Session): Promise<{ anio: number; hojas: Hoja[] } | null> {
  const d = await matriculasDelAnio(session);
  if (!d) return null;
  return {
    anio: d.anio,
    hojas: [
      {
        nombre: `Matrículas ${d.anio}`,
        columnas: [
          { titulo: "Grado" },
          { titulo: "Curso" },
          { titulo: "Jornada" },
          { titulo: "Tipo doc." },
          { titulo: "Documento", ancho: 14 },
          { titulo: "Apellidos", ancho: 24 },
          { titulo: "Nombres", ancho: 24 },
          { titulo: "Estado" },
          { titulo: "Fecha matrícula", ancho: 14 },
          { titulo: "Fecha retiro", ancho: 14 },
          { titulo: "Motivo retiro", ancho: 30 },
          { titulo: "Correo estudiante", ancho: 30 },
          { titulo: "Acudiente principal", ancho: 30 },
          { titulo: "Parentesco" },
          { titulo: "Doc. acudiente", ancho: 14 },
          { titulo: "Teléfono acudiente", ancho: 16 },
          { titulo: "Correo acudiente", ancho: 30 },
        ],
        filas: d.filas.map((f) => [
          f.grado,
          f.grupo,
          JORNADA[f.jornada] ?? f.jornada,
          f.tipoDocumento,
          f.documento,
          f.apellidos,
          f.nombres,
          ESTADO[f.estado],
          f.fechaMatricula,
          f.fechaRetiro,
          f.motivoRetiro,
          f.email,
          f.acudiente,
          f.parentesco,
          f.acudienteDocumento,
          f.acudienteTelefono,
          f.acudienteEmail,
        ]),
      },
    ],
  };
}

export const COLUMNAS_SIMAT = [
  "ANO",
  "DANE_INSTITUCION",
  "TIPO_DOCUMENTO",
  "NRO_DOCUMENTO",
  "APELLIDO1",
  "APELLIDO2",
  "NOMBRE1",
  "NOMBRE2",
  "GRADO",
  "GRUPO",
  "JORNADA",
  "NOVEDAD",
  "FECHA_MATRICULA",
  "FECHA_RETIRO",
  "MOTIVO_RETIRO",
  "ACUDIENTE",
  "DOC_ACUDIENTE",
  "TELEFONO_ACUDIENTE",
] as const;

const NOVEDAD: Record<string, string> = { ACTIVA: "MATRICULADO", RETIRADA: "RETIRADO", TRASLADADA: "TRASLADADO" };

/**
 * Cruce con el SIMAT: una fila por matrícula del año con los datos que Kora
 * registra, en mayúsculas sin tildes, apellidos y nombres separados y el código
 * de grado del SIMAT (-2 prejardín … 0 transición … 11). Sirve para conciliar la
 * matrícula y reportar novedades (retiros y traslados); los datos que Kora no
 * registra (fecha de nacimiento, sexo, estrato, SISBÉN…) se completan en la
 * plantilla vigente de la Secretaría de Educación.
 */
export async function filasSimat(session: Session) {
  const d = await matriculasDelAnio(session);
  if (!d) return null;
  const filas = d.filas.map((f) => {
    const [a1, a2] = dividirEnDos(f.apellidos);
    const [n1, n2] = dividirEnDos(f.nombres);
    return [
      d.anio,
      d.dane,
      f.tipoDocumento,
      f.documento,
      mayusculasSimat(a1),
      mayusculasSimat(a2),
      mayusculasSimat(n1),
      mayusculasSimat(n2),
      f.gradoCodigo,
      f.grupo,
      JORNADA[f.jornada] ?? f.jornada,
      NOVEDAD[f.estado],
      f.fechaMatricula,
      f.fechaRetiro ?? "",
      f.motivoRetiro ? mayusculasSimat(f.motivoRetiro) : "",
      f.acudiente ? mayusculasSimat(f.acudiente) : "",
      f.acudienteDocumento ?? "",
      f.acudienteTelefono ?? "",
    ];
  });
  return { anio: d.anio, colegio: d.colegio, filas };
}

/** Consolidado de notas de un periodo: una hoja por curso (o solo el curso pedido). Solo coordinación. */
export async function hojasConsolidado(session: Session, periodId: string | undefined, groupId: string | undefined) {
  const base = await getConsolidado(session, groupId, periodId);
  if (!base || !base.periodo) return null;
  const grupos = groupId ? base.grupos.filter((g) => g.id === groupId) : base.grupos;
  const hojas: Hoja[] = [];
  for (const g of grupos) {
    const c = g.id === base.grupo?.id ? base : await getConsolidado(session, g.id, base.periodo.id);
    if (!c) continue;
    const d = c.escala.decimales;
    hojas.push({
      nombre: g.codigo,
      columnas: [
        { titulo: "Estudiante", ancho: 34 },
        { titulo: "Documento", ancho: 14 },
        ...c.asignaturas.map((a) => ({ titulo: a.abreviatura || a.nombre, ancho: 8 })),
        { titulo: "Promedio", ancho: 10 },
        { titulo: "En bajo", ancho: 9 },
        { titulo: "Convivencia", ancho: 12 },
      ],
      filas: c.estudiantes.map((e) => {
        const notas = c.asignaturas.map((a) => e.notas[a.asignacionId] ?? null);
        const con = notas.filter((n): n is number => n !== null);
        const promedio = con.length ? Math.round((con.reduce((s, n) => s + n, 0) / con.length) * 100) / 100 : null;
        return [
          e.nombre,
          e.documento,
          // Números (no texto) para que Excel pueda promediar y filtrar.
          ...notas.map((n) => (n === null ? null : Number(formatNota(n, d)))),
          promedio,
          con.filter((n) => reprueba(n, c.escala)).length,
          e.convivencia,
        ];
      }),
    });
  }
  // Hoja de referencia: abreviatura → asignatura y docente del primer curso.
  hojas.push({
    nombre: "Asignaturas",
    columnas: [{ titulo: "Abreviatura" }, { titulo: "Asignatura", ancho: 32 }, { titulo: "Docente (curso del archivo)", ancho: 34 }],
    filas: base.asignaturas.map((a) => [a.abreviatura, a.nombre, a.docente]),
  });
  return { anio: base.anio, periodo: base.periodo.nombre, hojas };
}

/** Grupos del año activo (para elegir qué consolidar). */
export async function gruposActivos(session: Session) {
  return withTenant(session, async (tx) => {
    const rows = await tx
      .select({ id: groups.id, codigo: groups.codigo, gradoCodigo: gradeLevels.codigo })
      .from(groups)
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .innerJoin(academicYears, and(eq(academicYears.id, groups.academicYearId), eq(academicYears.activo, true)))
      .where(eq(groups.institutionId, session.institutionId))
      .orderBy(asc(gradeLevels.codigo), asc(groups.codigo));
    return rows;
  });
}
