import { type NextRequest } from "next/server";
import { getSession, ROLES_COORDINACION } from "@/lib/auth/session";
import { getReporteAusentes } from "@/features/ausentes/server";
import { filtrosAusentes } from "@/features/ausentes/filtros";
import { crearXlsx, respuestaXlsx } from "@/lib/xlsx";

/** GET /coordinacion/ausentes/excel?fecha=&alcance=&umbral= · la misma lista de la pantalla, para llamar a las casas. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || session.debeCambiarPassword || !session.politicaAceptada || !(ROLES_COORDINACION as readonly string[]).includes(session.rol) || !session.modulos.includes("asistencia")) {
    return new Response("No autorizado", { status: 403 });
  }
  const f = filtrosAusentes(request.nextUrl.searchParams);
  const data = await getReporteAusentes(session, f.fecha, f.alcance, f.umbral);
  if (!data) return new Response("No hay un año lectivo activo", { status: 404 });

  const acudiente = (c: { nombre: string; parentesco: string; telefono: string | null; email: string | null }[]) => [
    c[0] ? `${c[0].nombre} (${c[0].parentesco})` : "",
    c[0]?.telefono ?? "",
    c[0]?.email ?? "",
  ];
  const xlsx = crearXlsx([
    {
      nombre: `Ausentes ${f.fecha}`,
      columnas: [
        { titulo: "Estudiante", ancho: 34 },
        { titulo: "Documento", ancho: 14 },
        { titulo: "Grado" },
        { titulo: "Curso" },
        { titulo: "Clases registradas" },
        { titulo: "Clases con falla" },
        { titulo: "Horas sin excusa" },
        { titulo: "Horas con excusa" },
        { titulo: "Asignaturas", ancho: 40 },
        { titulo: "Acudiente", ancho: 32 },
        { titulo: "Teléfono", ancho: 14 },
        { titulo: "Correo", ancho: 30 },
        { titulo: "Llamada (anotar)", ancho: 30 },
      ],
      filas: data.ausentes.map((a) => [
        a.nombre,
        a.documento,
        a.grado,
        a.grupo,
        a.clasesRegistradas,
        a.clasesAusente,
        a.horasAusente,
        a.horasExcusa,
        a.asignaturas.map((s) => (s.estado === "EXCUSA" ? `${s.nombre} (excusa)` : s.nombre)).join(", "),
        ...acudiente(a.contactos),
        "",
      ]),
    },
    {
      nombre: `Acumulan fallas ${f.alcance === "anio" ? "año" : "periodo"}`,
      columnas: [
        { titulo: "Estudiante", ancho: 34 },
        { titulo: "Documento", ancho: 14 },
        { titulo: "Grado" },
        { titulo: "Curso" },
        { titulo: "Horas sin excusa" },
        { titulo: "Horas con excusa" },
        { titulo: "Horas registradas" },
        { titulo: "% inasistencia" },
        { titulo: "Días con falla" },
        { titulo: "Última falla" },
        { titulo: "Acudiente", ancho: 32 },
        { titulo: "Teléfono", ancho: 14 },
        { titulo: "Correo", ancho: 30 },
      ],
      filas: data.acumulados.map((a) => [
        a.nombre,
        a.documento,
        a.grado,
        a.grupo,
        a.horasAusente,
        a.horasExcusa,
        a.horasRegistradas,
        a.porcentaje,
        a.diasAusente,
        a.ultimaFalla ?? "",
        ...acudiente(a.contactos),
      ]),
    },
  ]);
  return respuestaXlsx(xlsx, `ausentes-${f.fecha}`);
}
