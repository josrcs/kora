import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { exigirModulo, requireSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Exportar a SIMAT y Excel" };

export default function ExportarPage() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

const boton = "btn-kora inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold";

async function Contenido() {
  const session = await requireSession(ROLES_ADMINISTRACION);
  exigirModulo(session, "exportaciones");
  return (
    <div className="max-w-4xl space-y-4 px-4 py-5 lg:px-6">
      <div>
        <h1 className="text-lg font-bold">Exportar a SIMAT y Excel</h1>
        <p className="text-xs text-muted">
          Descargue la información del año activo sin transcribirla a mano. Los archivos contienen datos personales de menores: guárdelos solo el tiempo
          necesario.
        </p>
      </div>

      <div className="anim-escalonado grid gap-3 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
          <h2 className="font-semibold">Cruce con el SIMAT</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Una fila por matrícula: documento, apellidos y nombres separados en mayúsculas sin tildes, código de grado del SIMAT, curso, jornada y novedad
            (matriculado, retirado o trasladado con su fecha). Para conciliar la matrícula y reportar retiros; los campos que Kora no registra (fecha de
            nacimiento, sexo, estrato, SISBÉN…) se completan en la plantilla de la Secretaría de Educación.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="/admin/exportar/simat" className={`${boton} bg-brand text-white hover:bg-brand-hover`}>
              Excel (.xlsx)
            </a>
            <a
              href="/admin/exportar/simat?formato=csv"
              className={`${boton} border border-line-strong bg-surface text-ink-soft hover:border-cielo hover:text-brand`}
            >
              CSV (separado por ;)
            </a>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
          <h2 className="font-semibold">Matrículas del año</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Estudiantes por grado y curso con su estado, fechas de matrícula y retiro, y el acudiente principal con su teléfono y correo.
          </p>
          <div className="mt-3">
            <a href="/admin/exportar/matriculas" className={`${boton} bg-brand text-white hover:bg-brand-hover`}>
              Descargar Excel
            </a>
          </div>
        </section>

        {session.rol === "COORDINATOR" && (
          <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
            <h2 className="font-semibold">Consolidado de notas</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Sábana estudiantes × asignaturas de un periodo, un curso por hoja. Se descarga desde el consolidado, eligiendo el periodo.
            </p>
            <div className="mt-3">
              <Link href="/coordinacion/notas" className={`${boton} border border-line-strong bg-surface text-ink-soft hover:border-cielo hover:text-brand`}>
                Ir al consolidado
              </Link>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
          <h2 className="font-semibold">Ausentes e inasistencia</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            {session.rol === "COORDINATOR"
              ? "La lista de ausentes del día y de quienes acumulan fallas se descarga desde Coordinación › Ausentes."
              : "La lista de ausentes del día la descarga coordinación desde su reporte de ausentes."}
          </p>
          {session.rol === "COORDINATOR" && (
            <div className="mt-3">
              <Link href="/coordinacion/ausentes" className={`${boton} border border-line-strong bg-surface text-ink-soft hover:border-cielo hover:text-brand`}>
                Ir a ausentes
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
