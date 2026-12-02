import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { exigirModulo, requireSession, ROLES_PLANILLA } from "@/lib/auth/session";
import { getCargaDocente } from "@/features/planilla/server/queries";
import { getPlanesDocente } from "@/features/planes/server";
import { PlanesDocenteLista, SelectorPlanes } from "@/features/planes/components/planes-docente";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Planes de mejoramiento" };

export default function PlanesPage({ searchParams }: PageProps<"/docente/planes">) {
  return (
    <>
      <div className="border-b border-line bg-surface px-4 py-4 lg:px-6">
        <p className="text-xs text-muted">Calificaciones</p>
        <h1 className="text-lg font-bold">Planes de mejoramiento</h1>
        <p className="mt-0.5 text-xs text-muted">
          Asigne actividades de recuperación con fecha de entrega a quien perdió la asignatura. El estudiante y su acudiente las ven en el portal.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/docente/planes">, "searchParams">) {
  const session = await requireSession(ROLES_PLANILLA);
  exigirModulo(session, "planes");
  const params = await searchParams;
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const { asignaciones, periodos } = await getCargaDocente(session);
  if (asignaciones.length === 0 || periodos.length === 0) {
    return <p className="m-6 max-w-xl rounded-2xl border border-line bg-surface p-5 text-ink-soft">No tiene clases asignadas en el año lectivo activo.</p>;
  }
  const asignacion = asignaciones.find((a) => a.id === uno(params.asignacion)) ?? asignaciones[0];
  // Por defecto: el periodo en ventana de recuperación; si no, el último cerrado; si no, el primero.
  const periodo =
    periodos.find((p) => p.id === uno(params.periodo)) ??
    periodos.find((p) => p.ventanaRecuperacion) ??
    [...periodos].reverse().find((p) => p.cerrado) ??
    periodos[0];
  const data = await getPlanesDocente(session, asignacion, periodo);

  return (
    <div className="max-w-5xl space-y-4 px-4 py-5 lg:px-6">
      <SelectorPlanes asignaciones={asignaciones} periodos={periodos} asignacionId={asignacion.id} periodoId={periodo.id} />
      {periodo.ventanaRecuperacion && (
        <p className="rounded-xl border border-cielo/30 bg-cielo-soft px-4 py-2.5 text-xs text-ink-soft">
          {periodo.nombre} está en su ventana de recuperación. Cuando un estudiante apruebe su plan, registre la nota de recuperación en la{" "}
          <Link href={`/docente/planilla?asignacion=${asignacion.id}&periodo=${periodo.id}`} className="font-semibold text-brand hover:underline">
            planilla
          </Link>
          .
        </p>
      )}
      <PlanesDocenteLista key={`${asignacion.id}-${periodo.id}`} data={data} asignacion={asignacion} periodo={periodo} />
    </div>
  );
}
