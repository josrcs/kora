import { type NextRequest } from "next/server";
import { z } from "zod";
import { ROLES_COORDINACION, sessionParaAccion } from "@/lib/auth/session";
import { hojasConsolidado } from "@/features/exportar/server";
import { crearXlsx, respuestaXlsx } from "@/lib/xlsx";

/** GET /coordinacion/notas/excel?periodo=<uuid>&grupo=<uuid opcional> · consolidado en Excel (un curso o todo el colegio). */
export async function GET(request: NextRequest) {
  const session = await sessionParaAccion(ROLES_COORDINACION, "exportaciones");
  if (!session) return new Response("No autorizado", { status: 403 });
  const p = request.nextUrl.searchParams;
  const periodo = z
    .uuid()
    .optional()
    .safeParse(p.get("periodo") ?? undefined);
  const grupo = z
    .uuid()
    .optional()
    .safeParse(p.get("grupo") ?? undefined);
  if (!periodo.success || !grupo.success) return new Response("Parámetros inválidos", { status: 400 });
  const r = await hojasConsolidado(session, periodo.data, grupo.data);
  if (!r || r.hojas.length <= 1) return new Response("No hay datos", { status: 404 });
  const alcance = grupo.data ? r.hojas[0].nombre : "colegio";
  return respuestaXlsx(crearXlsx(r.hojas), `consolidado-${r.anio}-${r.periodo}-${alcance}`);
}
