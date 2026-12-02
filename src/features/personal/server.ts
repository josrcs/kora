import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { academicYears, groups, teacherAssignments, users } from "@/db/schema";
import type { Session } from "@/lib/auth/session";

export { ROLES_PERSONAL, ROL_PERSONAL_LABEL, type RolPersonal, type Miembro } from "./types";
import { ROLES_PERSONAL, type Miembro, type RolPersonal } from "./types";

/** Personal del colegio (todo lo que no es estudiante ni acudiente), con su carga del año activo. */
export async function listarPersonal(session: Session): Promise<Miembro[]> {
  return withTenant(session, async (tx) => {
    const filas = await tx
      .select({
        id: users.id,
        tipoDocumento: users.tipoDocumento,
        documento: users.documentoIdentidad,
        nombres: users.nombres,
        apellidos: users.apellidos,
        email: users.email,
        telefono: users.telefono,
        rol: users.rol,
        activo: users.activo,
        debeCambiarPassword: users.debeCambiarPassword,
        ultimoAcceso: users.ultimoAccesoAt,
      })
      .from(users)
      .where(and(eq(users.institutionId, session.institutionId), inArray(users.rol, [...ROLES_PERSONAL])))
      .orderBy(asc(users.apellidos), asc(users.nombres));

    const carga = await tx
      .select({ teacherId: teacherAssignments.teacherId, n: sql<number>`count(*)::int` })
      .from(teacherAssignments)
      .innerJoin(groups, eq(groups.id, teacherAssignments.groupId))
      .innerJoin(academicYears, and(eq(academicYears.id, groups.academicYearId), eq(academicYears.activo, true)))
      .where(eq(teacherAssignments.institutionId, session.institutionId))
      .groupBy(teacherAssignments.teacherId);
    const direcciones = await tx
      .select({ directorId: groups.directorId, codigo: groups.codigo })
      .from(groups)
      .innerJoin(academicYears, and(eq(academicYears.id, groups.academicYearId), eq(academicYears.activo, true)))
      .where(eq(groups.institutionId, session.institutionId));
    const porDocente = new Map(carga.map((c) => [c.teacherId, c.n]));
    const porDirector = new Map(direcciones.filter((d) => d.directorId).map((d) => [d.directorId as string, d.codigo]));

    return filas.map((f) => ({
      ...f,
      rol: f.rol as RolPersonal,
      asignaciones: porDocente.get(f.id) ?? 0,
      direccion: porDirector.get(f.id) ?? null,
    }));
  });
}
