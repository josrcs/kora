import { ROLES_ADMINISTRACION, sessionParaAccion } from "@/lib/auth/session";
import { hojasMatriculas } from "@/features/exportar/server";
import { crearXlsx, respuestaXlsx } from "@/lib/xlsx";

/** GET /admin/exportar/matriculas · matrículas del año activo con su acudiente principal. */
export async function GET() {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "exportaciones");
  if (!session) return new Response("No autorizado", { status: 403 });
  const r = await hojasMatriculas(session);
  if (!r) return new Response("No hay un año lectivo activo", { status: 404 });
  return respuestaXlsx(crearXlsx(r.hojas), `matriculas-${r.anio}`);
}
