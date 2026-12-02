import { type NextRequest } from "next/server";
import { cerrarSesion, getOperador } from "@consola/lib/sesion";
import { registrar } from "@consola/lib/db";

/** POST /salir · cierra la sesión de la consola (navegación completa). */
export async function POST(request: NextRequest) {
  const origen = request.headers.get("origin");
  if (origen && origen !== request.nextUrl.origin) return new Response("Origen no permitido", { status: 403 });
  const op = await getOperador();
  if (op) await registrar(op.id, "SALIDA", null);
  await cerrarSesion();
  return new Response(null, { status: 303, headers: { Location: "/login", "Cache-Control": "no-store", "Clear-Site-Data": '"cache"' } });
}
