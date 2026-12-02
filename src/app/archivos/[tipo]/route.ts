import { type NextRequest } from "next/server";
import { withTenant } from "@/db/client";
import { getSession } from "@/lib/auth/session";
import { leerArchivo } from "@/features/documentos/server";

/**
 * GET /archivos/logo | /archivos/membrete · imágenes del propio colegio.
 * El logo lo ve cualquier usuario del colegio (aparece en el boletín en pantalla);
 * la hoja membreteada, solo secretaría y coordinación.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/archivos/[tipo]">) {
  const tipo = (await params).tipo === "membrete" ? "MEMBRETE" : (await params).tipo === "logo" ? "LOGO" : null;
  const session = await getSession();
  if (!tipo || !session) return new Response("No encontrado", { status: 404 });
  if (tipo === "MEMBRETE" && session.rol !== "ADMIN" && session.rol !== "COORDINATOR") return new Response("No autorizado", { status: 403 });
  const archivo = await withTenant(session, (tx) => leerArchivo(tx, session.institutionId, tipo));
  if (!archivo) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(archivo.datos), {
    headers: {
      "Content-Type": archivo.mime,
      "Content-Length": String(archivo.datos.length),
      "Cache-Control": "private, max-age=60",
      "Content-Disposition": "inline",
    },
  });
}
