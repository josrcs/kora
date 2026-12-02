import { type NextRequest } from "next/server";
import { z } from "zod";
import { ROLES_ADMINISTRACION, sessionParaAccion } from "@/lib/auth/session";
import { datosMuestra, matriculaDeMuestra } from "@/features/certificados/server";
import { renderCertificadoPdf } from "@/features/certificados/pdf/certificado-pdf";
import { contenidoSchema } from "@/features/certificados/plantillas";
import { imagenPdf } from "@/features/documentos/imagenes-pdf";
import { desdeBase64Url } from "@/lib/texto";

const schema = z.object({ nombre: z.string().max(80), base: z.enum(["CONSTANCIA", "CERTIFICADO_NOTAS"]), contenido: contenidoSchema });

/** GET /admin/certificados/plantillas/vista-previa?p=<base64url JSON> · documento de muestra con la plantilla del editor (sin guardar ni registrar). */
export async function GET(request: NextRequest) {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "documentos");
  if (!session) return new Response("No autorizado", { status: 403 });
  let plantilla;
  try {
    const p = schema.safeParse(desdeBase64Url(request.nextUrl.searchParams.get("p") ?? ""));
    if (!p.success) return new Response(`Plantilla inválida: ${p.error.issues[0].message}`, { status: 400 });
    plantilla = p.data;
  } catch {
    return new Response("Plantilla inválida", { status: 400 });
  }
  const matricula = await matriculaDeMuestra(session);
  if (!matricula) return new Response("Aún no hay estudiantes matriculados para la vista previa.", { status: 404 });
  const datos = await datosMuestra(session, matricula, plantilla);
  if (!datos) return new Response("No se pudo armar la muestra.", { status: 404 });
  const pdf = await renderCertificadoPdf(datos, {
    logo: await imagenPdf(session, "LOGO", datos.hayLogo),
    membrete: await imagenPdf(session, "MEMBRETE", datos.hayMembrete && plantilla.contenido.usarMembrete),
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="vista-previa-certificado.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
