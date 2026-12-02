import { type NextRequest } from "next/server";
import { ROLES_ADMINISTRACION, sessionParaAccion } from "@/lib/auth/session";
import { COLUMNAS_SIMAT, filasSimat } from "@/features/exportar/server";
import { crearCsv, crearXlsx, respuestaXlsx } from "@/lib/xlsx";
import { nombreArchivo } from "@/lib/texto";

/**
 * GET /admin/exportar/simat?formato=xlsx|csv · archivo de cruce con el SIMAT.
 * CSV con separador ";" y BOM (lo abre Excel en español); Excel con hojas de
 * novedades y de instrucciones.
 */
export async function GET(request: NextRequest) {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "exportaciones");
  if (!session) return new Response("No autorizado", { status: 403 });
  const r = await filasSimat(session);
  if (!r) return new Response("No hay un año lectivo activo", { status: 404 });
  const archivo = nombreArchivo(`simat-${r.anio}-${r.colegio}`);

  if (request.nextUrl.searchParams.get("formato") === "csv") {
    return new Response(new Uint8Array(crearCsv([[...COLUMNAS_SIMAT], ...r.filas])), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${archivo}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const iNovedad = COLUMNAS_SIMAT.indexOf("NOVEDAD");
  const columnas = COLUMNAS_SIMAT.map((c) => ({ titulo: c, ancho: Math.max(12, c.length + 2) }));
  return respuestaXlsx(
    crearXlsx([
      { nombre: "SIMAT", columnas, filas: r.filas },
      { nombre: "Novedades", columnas, filas: r.filas.filter((f) => f[iNovedad] !== "MATRICULADO") },
      {
        nombre: "Léame",
        columnas: [{ titulo: "Cómo usar este archivo", ancho: 120 }],
        filas: [
          [`Generado por Kora para ${r.colegio}, año lectivo ${r.anio}.`],
          ["Hoja SIMAT: una fila por matrícula del año, en mayúsculas sin tildes, con apellidos y nombres separados."],
          ["GRADO usa la codificación del SIMAT: -2 prejardín, -1 jardín, 0 transición, 1 a 11, 12 y 13 ciclos complementarios."],
          ["NOVEDAD: MATRICULADO (activo), RETIRADO o TRASLADADO, con fecha y motivo de retiro. La hoja Novedades trae solo los retiros y traslados."],
          [
            "Úselo para conciliar la matrícula del SIMAT y reportar novedades. Para un cargue masivo (Anexo 6A / 5A), copie estas columnas en la plantilla vigente de su Secretaría de Educación.",
          ],
          ["Kora no registra fecha de nacimiento, sexo, dirección, estrato, SISBÉN, etnia ni discapacidad: esos campos se completan en la plantilla oficial."],
          ["Contiene datos personales de menores (Ley 1581 de 2012): no lo comparta por canales abiertos y bórrelo cuando termine el reporte."],
        ],
      },
    ]),
    archivo,
  );
}
