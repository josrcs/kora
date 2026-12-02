import { type NextRequest } from "next/server";
import { z } from "zod";
import { getSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { datosCertificado } from "@/features/certificados/server";
import { renderCertificadoPdf } from "@/features/certificados/pdf";
import { imagenPdf } from "@/features/documentos/logo-pdf";
import { nombreArchivo } from "@/lib/xlsx";

/** GET /admin/certificados/pdf?id=<uuid> · descarga un certificado ya expedido (siempre idéntico: mismos datos registrados). */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || session.debeCambiarPassword || !session.politicaAceptada || !(ROLES_ADMINISTRACION as readonly string[]).includes(session.rol) || !session.modulos.includes("certificados")) {
    return new Response("No autorizado", { status: 403 });
  }
  const id = z.uuid().safeParse(request.nextUrl.searchParams.get("id"));
  if (!id.success) return new Response("Parámetros inválidos", { status: 400 });
  const datos = await datosCertificado(session, id.data);
  if (!datos) return new Response("No existe", { status: 404 });

  const pdf = await renderCertificadoPdf(datos, {
    logo: await imagenPdf(session, "LOGO", datos.hayLogo),
    membrete: await imagenPdf(session, "MEMBRETE", datos.hayMembrete && datos.plantilla.contenido.usarMembrete),
  });
  const archivo = nombreArchivo(`${datos.plantilla.nombre.replace(/\s*\(kora\)/i, "")}-${datos.numero}-${datos.estudiante.nombre}`);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${request.nextUrl.searchParams.get("ver") ? "inline" : "attachment"}; filename="${archivo}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
