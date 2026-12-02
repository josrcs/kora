import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { academicYears, enrollments, institutions, users } from "@/db/schema";
import { normalizarModulos, type ModuloId } from "@/lib/modulos";
import { conColegio } from "@consola/lib/db";

export const ROLES_DIRECTIVOS = ["RECTOR", "COORDINATOR", "ADMIN"] as const;
export type RolDirectivo = (typeof ROLES_DIRECTIVOS)[number];
export const ROL_DIRECTIVO: Record<RolDirectivo, string> = { RECTOR: "Rectoría", COORDINATOR: "Coordinación", ADMIN: "Secretaría" };

export type ResumenColegio = {
  id: string;
  nombre: string;
  slug: string;
  municipio: string;
  departamento: string;
  codigoDane: string;
  activo: boolean;
  plan: string;
  modulos: ModuloId[];
  maxEstudiantes: number | null;
  contratoHasta: string | null;
  estudiantes: number;
  docentes: number;
  directivos: number;
  ultimoAcceso: string | null;
};

/** Cifras de un colegio (con su contexto: RLS). */
async function cifras(institutionId: string) {
  return conColegio(institutionId, async (tx) => {
    const [e] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(enrollments)
      .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
      .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.estado, "ACTIVA")));
    const [u] = await tx
      .select({
        docentes: sql<number>`count(*) filter (where ${users.rol} = 'TEACHER' and ${users.activo})::int`,
        directivos: sql<number>`count(*) filter (where ${users.rol} in ('RECTOR', 'COORDINATOR', 'ADMIN') and ${users.activo})::int`,
        ultimo: sql<string | null>`max(${users.ultimoAccesoAt})::text`,
      })
      .from(users)
      .where(eq(users.institutionId, institutionId));
    return { estudiantes: e?.n ?? 0, docentes: u?.docentes ?? 0, directivos: u?.directivos ?? 0, ultimoAcceso: u?.ultimo ?? null };
  });
}

export async function listarColegios(q: string): Promise<ResumenColegio[]> {
  const texto = q
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const filas = await db
    .select()
    .from(institutions)
    .where(
      texto ? sql`(${institutions.busqueda} like ${"%" + texto.replace(/[%_\\]/g, "") + "%"} or ${institutions.codigoDane} like ${texto + "%"})` : undefined,
    )
    .orderBy(asc(institutions.nombre))
    .limit(200);
  return Promise.all(
    filas.map(async (i) => ({
      id: i.id,
      nombre: i.nombre,
      slug: i.slug,
      municipio: i.municipio,
      departamento: i.departamento,
      codigoDane: i.codigoDane.trim(),
      activo: i.activo,
      plan: i.plan,
      modulos: normalizarModulos(i.modulos),
      maxEstudiantes: i.maxEstudiantes,
      contratoHasta: i.contratoHasta,
      ...(await cifras(i.id)),
    })),
  );
}

export type Directivo = {
  id: string;
  rol: RolDirectivo;
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  documento: string;
  email: string | null;
  activo: boolean;
  debeCambiarPassword: boolean;
  ultimoAcceso: string | null;
};

export async function detalleColegio(id: string) {
  const [i] = await db.select().from(institutions).where(eq(institutions.id, id));
  if (!i) return null;
  const directivos: Directivo[] = await conColegio(id, (tx) =>
    tx
      .select({
        id: users.id,
        rol: users.rol,
        nombres: users.nombres,
        apellidos: users.apellidos,
        tipoDocumento: users.tipoDocumento,
        documento: users.documentoIdentidad,
        email: users.email,
        activo: users.activo,
        debeCambiarPassword: users.debeCambiarPassword,
        ultimoAcceso: sql<string | null>`${users.ultimoAccesoAt}::text`,
      })
      .from(users)
      .where(and(eq(users.institutionId, id), inArray(users.rol, [...ROLES_DIRECTIVOS])))
      .orderBy(asc(users.rol), asc(users.apellidos)),
  ).then((r) => r.map((d) => ({ ...d, rol: d.rol as RolDirectivo })));
  return { colegio: { ...i, codigoDane: i.codigoDane.trim(), modulos: normalizarModulos(i.modulos) }, directivos, cifras: await cifras(id) };
}
