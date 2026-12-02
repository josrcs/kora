import { type NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { academicYears, enrollments, gradeLevels, groups, users } from "@/db/schema";
import { ROLES_COORDINACION, sessionParaAccion } from "@/lib/auth/session";
import { getBoletin } from "@/features/portal/server/consultas";
import { renderBoletinPdf } from "@/features/portal/pdf/boletin-pdf";
import { disenoBoletinSchema } from "@/features/documentos/boletin";
import { logoPdf } from "@/features/documentos/logo-pdf";
import { leerArchivo } from "@/features/documentos/server";

/**
 * GET /coordinacion/boletin/vista-previa?diseno=<base64url JSON>
 * Boletín de muestra (primer estudiante del año) con el diseño del formulario,
 * aunque no esté guardado. Se abre en el navegador (inline), no se descarga.
 */
export async function GET(request: NextRequest) {
  const session = await sessionParaAccion(ROLES_COORDINACION, "documentos");
  if (!session) return new Response("No autorizado", { status: 403 });

  let diseno;
  try {
    const crudo = request.nextUrl.searchParams.get("diseno") ?? "";
    const json = Buffer.from(crudo, "base64url").toString("utf8");
    const p = disenoBoletinSchema.safeParse(JSON.parse(json));
    if (!p.success) return new Response(`Diseño inválido: ${p.error.issues[0].message}`, { status: 400 });
    diseno = p.data;
  } catch {
    return new Response("Diseño inválido", { status: 400 });
  }

  const [muestra] = await withTenant(session, (tx) =>
    tx
      .select({ studentId: enrollments.studentId })
      .from(enrollments)
      .innerJoin(academicYears, and(eq(academicYears.id, enrollments.academicYearId), eq(academicYears.activo, true)))
      .innerJoin(groups, eq(groups.id, enrollments.groupId))
      .innerJoin(gradeLevels, eq(gradeLevels.id, groups.gradeLevelId))
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .where(and(eq(enrollments.institutionId, session.institutionId), eq(enrollments.estado, "ACTIVA")))
      .orderBy(asc(gradeLevels.codigo), asc(groups.codigo), asc(users.nombreCompleto))
      .limit(1),
  );
  if (!muestra) return new Response("Aún no hay estudiantes matriculados para la vista previa.", { status: 404 });
  const res = await getBoletin(session, muestra.studentId);
  if (res.estado !== "ok") return new Response("Aún no hay periodos cerrados: la vista previa necesita un boletín publicado.", { status: 404 });

  const hayLogo = !!(await withTenant(session, (tx) => leerArchivo(tx, session.institutionId, "LOGO")));
  const data = { ...res.data, diseno, logoPropio: diseno.usarLogo && hayLogo };
  const pdf = await renderBoletinPdf(data, await logoPdf(session, data.logoPropio));
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="vista-previa-boletin.pdf"', "Cache-Control": "private, no-store" },
  });
}
