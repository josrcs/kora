import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Tx } from "@/db/client";
import { academicYears, enrollments, groups, institutions, studentGuardians, users, type AudienciaAviso } from "@/db/schema";
import { appUrl, encolarCorreos, type Correo } from "@/lib/correo";

/**
 * Avisos automáticos por correo a acudientes (y estudiantes, en los comunicados).
 *
 * Privacidad (menores de edad, Ley 1581 y Ley 1620): los correos NO incluyen
 * notas ni el contenido de las anotaciones de convivencia; solo informan que hay
 * algo nuevo e invitan a entrar a Kora, donde el acceso está autenticado. Solo se
 * escribe a quien tiene correo, cuenta activa y no desactivó los avisos.
 */

type Destinatario = { userId: string; email: string; nombres: string; estudiante: string; studentId: string };

const estudiante = alias(users, "estudiante_aviso");

/** Acudientes (con permiso de consulta) de los estudiantes indicados. */
async function acudientesDe(tx: Tx, institutionId: string, studentIds: string[]): Promise<Destinatario[]> {
  if (!studentIds.length) return [];
  const filas = await tx
    .select({
      userId: users.id,
      email: users.email,
      nombres: users.nombres,
      estudiante: estudiante.nombres,
      studentId: estudiante.id,
    })
    .from(studentGuardians)
    .innerJoin(users, eq(users.id, studentGuardians.guardianId))
    .innerJoin(estudiante, eq(estudiante.id, studentGuardians.studentId))
    .where(
      and(
        eq(studentGuardians.institutionId, institutionId),
        inArray(studentGuardians.studentId, studentIds),
        eq(studentGuardians.puedeVerNotas, true),
        eq(users.activo, true),
        eq(users.notificacionesCorreo, true),
        isNotNull(users.email),
      ),
    );
  return filas.map((f) => ({ ...f, email: f.email!, estudiante: f.estudiante }));
}

/** Módulo "correos a las familias" del plan del colegio (los de seguridad no pasan por aquí). */
async function correoActivo(tx: Tx, institutionId: string) {
  const [i] = await tx.select({ modulos: institutions.modulos }).from(institutions).where(eq(institutions.id, institutionId));
  return !!i?.modulos.includes("correo");
}

async function nombreColegio(tx: Tx, institutionId: string) {
  const [i] = await tx.select({ nombre: institutions.nombre }).from(institutions).where(eq(institutions.id, institutionId));
  return i?.nombre ?? "su colegio";
}

/** Boletín publicado: a los acudientes de todos los estudiantes con matrícula activa del año activo. */
export async function notificarBoletin(tx: Tx, institutionId: string, periodo: string) {
  if (!(await correoActivo(tx, institutionId))) return 0;
  const activos = await tx
    .select({ id: enrollments.studentId })
    .from(enrollments)
    .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
    .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.estado, "ACTIVA")));
  const colegio = await nombreColegio(tx, institutionId);
  const destinatarios = await acudientesDe(
    tx,
    institutionId,
    activos.map((a) => a.id),
  );
  return encolarCorreos(
    tx,
    destinatarios.map((d) => ({
      institutionId,
      userId: d.userId,
      para: d.email,
      tipo: "BOLETIN",
      asunto: `Boletín del ${periodo.toLowerCase()} disponible`,
      texto: `Hola, ${d.nombres}:\n\nEl boletín del ${periodo.toLowerCase()} de ${d.estudiante} ya está publicado en Kora (${colegio}).\n\nIngrese para consultarlo o descargarlo en PDF:\n${appUrl()}/login`,
    })),
  );
}

/** Inasistencias de una clase: solo por los estudiantes que quedaron como ausentes en este guardado. */
export async function notificarAusencias(tx: Tx, institutionId: string, studentIds: string[], asignatura: string, fecha: string) {
  if (!(await correoActivo(tx, institutionId))) return 0;
  const destinatarios = await acudientesDe(tx, institutionId, studentIds);
  const dia = new Date(`${fecha}T12:00:00`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  return encolarCorreos(
    tx,
    destinatarios.map((d) => ({
      institutionId,
      userId: d.userId,
      para: d.email,
      tipo: "INASISTENCIA",
      asunto: `${d.estudiante} no asistió a una clase`,
      texto: `Hola, ${d.nombres}:\n\n${d.estudiante} quedó registrado como ausente en ${asignatura} el ${dia}.\n\nSi tiene una excusa, preséntela al colegio. Puede ver el registro de asistencia en Kora:\n${appUrl()}/login`,
    })),
  );
}

/** Nueva anotación en el observador: sin contenido (dato de convivencia de un menor), solo la invitación a leerla y firmarla. */
export async function notificarAnotacion(tx: Tx, institutionId: string, studentId: string) {
  if (!(await correoActivo(tx, institutionId))) return 0;
  const destinatarios = await acudientesDe(tx, institutionId, [studentId]);
  const colegio = await nombreColegio(tx, institutionId);
  return encolarCorreos(
    tx,
    destinatarios.map((d) => ({
      institutionId,
      userId: d.userId,
      para: d.email,
      tipo: "OBSERVADOR",
      asunto: `Nueva anotación en el observador de ${d.estudiante}`,
      texto: `Hola, ${d.nombres}:\n\n${colegio} registró una anotación en el observador de ${d.estudiante}.\n\nPor privacidad no la incluimos en este correo. Ingrese a Kora para leerla y firmar que la conoce:\n${appUrl()}/login`,
    })),
  );
}

/** Plan de mejoramiento nuevo: sin la asignatura ni la nota (dato académico de un menor), solo la fecha de entrega. */
export async function notificarPlan(tx: Tx, institutionId: string, studentId: string, fechaEntrega: string) {
  if (!(await correoActivo(tx, institutionId))) return 0;
  const destinatarios = await acudientesDe(tx, institutionId, [studentId]);
  const colegio = await nombreColegio(tx, institutionId);
  const fecha = new Date(`${fechaEntrega}T12:00:00`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  return encolarCorreos(
    tx,
    destinatarios.map((d) => ({
      institutionId,
      userId: d.userId,
      para: d.email,
      tipo: "PLAN_MEJORAMIENTO",
      asunto: `Plan de mejoramiento para ${d.estudiante}`,
      texto: `Hola, ${d.nombres}:\n\n${colegio} asignó un plan de mejoramiento a ${d.estudiante}, con entrega el ${fecha}.\n\nIngrese a Kora, en el portal académico › Planes de mejoramiento, para ver las actividades y acompañar su entrega:\n${appUrl()}/login`,
    })),
  );
}

/** Comunicado de coordinación enviado también por correo, a la audiencia y el alcance del aviso. */
export async function notificarAviso(
  tx: Tx,
  institutionId: string,
  aviso: { titulo: string; cuerpo: string; audiencia: AudienciaAviso; gradeLevelId: string | null; groupId: string | null },
) {
  if (!(await correoActivo(tx, institutionId))) return 0;
  const matriculas = await tx
    .select({ studentId: enrollments.studentId })
    .from(enrollments)
    .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
    .innerJoin(groups, eq(groups.id, enrollments.groupId))
    .where(
      and(
        eq(enrollments.institutionId, institutionId),
        eq(enrollments.estado, "ACTIVA"),
        aviso.gradeLevelId ? eq(groups.gradeLevelId, aviso.gradeLevelId) : undefined,
        aviso.groupId ? eq(enrollments.groupId, aviso.groupId) : undefined,
      ),
    );
  const ids = matriculas.map((m) => m.studentId);
  const correos: Correo[] = [];
  const texto = (nombres: string) =>
    `Hola, ${nombres}:\n\n${aviso.titulo}\n\n${aviso.cuerpo}\n\nTambién puede leerlo en Kora, en «Avisos del colegio»:\n${appUrl()}/login`;
  if (aviso.audiencia !== "ESTUDIANTES") {
    const vistos = new Set<string>();
    for (const d of await acudientesDe(tx, institutionId, ids)) {
      if (vistos.has(d.userId)) continue; // un acudiente con varios hijos recibe un solo correo
      vistos.add(d.userId);
      correos.push({ institutionId, userId: d.userId, para: d.email, tipo: "AVISO", asunto: aviso.titulo, texto: texto(d.nombres) });
    }
  }
  if (aviso.audiencia !== "ACUDIENTES" && ids.length) {
    const est = await tx
      .select({ id: users.id, email: users.email, nombres: users.nombres })
      .from(users)
      .where(
        and(
          eq(users.institutionId, institutionId),
          inArray(users.id, ids),
          eq(users.activo, true),
          eq(users.notificacionesCorreo, true),
          isNotNull(users.email),
        ),
      );
    for (const e of est) correos.push({ institutionId, userId: e.id, para: e.email!, tipo: "AVISO", asunto: aviso.titulo, texto: texto(e.nombres) });
  }
  return encolarCorreos(tx, correos);
}
