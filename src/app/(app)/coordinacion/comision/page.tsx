import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { exigirModulo, requireSession, ROLES_COORDINACION } from "@/lib/auth/session";
import { getComision } from "@/features/comision/server";
import { FormActa, FormCriterio, TablaComision } from "@/features/comision/components/comision";
import { DECISION_LABEL } from "@/features/comision/types";
import { Cargando, SinAnioActivo } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Comisión de evaluación y promoción" };

export default function ComisionPage({ searchParams }: PageProps<"/coordinacion/comision">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/coordinacion/comision">, "searchParams">) {
  const session = await requireSession(ROLES_COORDINACION);
  exigirModulo(session, "comision");
  const params = await searchParams;
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const data = await getComision(session, uno(params.grado));
  if (!data) return <SinAnioActivo />;
  const { grado, estudiantes } = data;
  const conteo = (d: string) => estudiantes.filter((e) => (e.decision ?? e.sugerencia) === d).length;

  return (
    <div className="space-y-4 px-4 py-5 lg:px-6">
      <div>
        <h1 className="text-lg font-bold">Comisión de evaluación y promoción {data.anio}</h1>
        <p className="text-xs text-muted">
          Decreto 1290 de 2009, art. 11. Kora calcula el acumulado anual (ponderado por periodo, igual que el boletín) y sugiere la decisión según el criterio
          del SIEE; la comisión decide.
        </p>
      </div>

      {!data.definitivo && (
        <p className="rounded-xl border border-warn-line bg-warn-soft px-4 py-2.5 text-xs text-warn">
          Hay periodos abiertos (
          {data.periodos
            .filter((p) => !p.cerrado)
            .map((p) => p.nombre)
            .join(", ")}
          ): el acumulado es <strong>provisional</strong>. Cierre todos los periodos antes de la reunión definitiva de la comisión.
        </p>
      )}

      <nav aria-label="Grado" className="flex flex-wrap gap-1.5">
        {data.grados.map((g) => (
          <Link
            key={g.id}
            href={`/coordinacion/comision?grado=${g.id}`}
            aria-current={g.id === grado?.id ? "page" : undefined}
            className={`btn-kora rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              g.id === grado?.id ? "border-petroleo bg-petroleo text-white" : "border-line-strong bg-surface text-ink-soft hover:border-cielo"
            }`}
          >
            {g.nombre}
            <span className="ml-1 font-normal opacity-75">
              {g.decididos}/{g.estudiantes}
            </span>
          </Link>
        ))}
      </nav>

      {grado && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-4">
            <div className="anim-escalonado grid gap-3 sm:grid-cols-3">
              {(["PROMOVIDO", "PROMOVIDO_CON_PLAN", "NO_PROMOVIDO"] as const).map((d) => (
                <div key={d} className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-tarjeta">
                  <p className="text-xs text-muted">{DECISION_LABEL[d]}</p>
                  <p className={`font-display text-2xl font-bold ${d === "NO_PROMOVIDO" ? "text-bad" : d === "PROMOVIDO_CON_PLAN" ? "text-warn" : "text-ok"}`}>
                    {conteo(d)}
                  </p>
                </div>
              ))}
            </div>
            <TablaComision key={grado.id} estudiantes={estudiantes} decimales={data.escala.decimales} gradeLevelId={grado.id} />
          </div>
          <aside className="space-y-4 xl:sticky xl:top-20">
            <FormCriterio max={data.maxPerdidas} />
            <FormActa key={grado.id} gradeLevelId={grado.id} acta={data.acta} />
            <p className="px-1 text-[11px] leading-4 text-muted">
              Después de la comisión, la promoción al año siguiente se hace en Administración › Promoción, a partir de estas decisiones.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
