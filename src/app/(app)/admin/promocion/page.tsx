import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { withTenant } from "@/db/client";
import { exigirModulo, requireSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { planPromocion, type MovimientoEstudiante } from "@/features/promocion/server";
import { ejecutarPromocion } from "@/features/promocion/actions";
import { FormAccion } from "@/components/formularios";
import { Cargando, SinAnioActivo } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Promoción de año" };

const MOTIVO: Record<MovimientoEstudiante["motivo"], { texto: string; clase: string }> = {
  PROMOVIDO: { texto: "Promovido", clase: "text-ok" },
  REPITE: { texto: "Repite grado", clase: "text-bad" },
  GRADUADO: { texto: "Se gradúa", clase: "text-brand" },
  SIN_DECISION: { texto: "Sin decisión de la comisión", clase: "text-warn" },
  SIN_GRUPO: { texto: "Sin curso en el año destino", clase: "text-warn" },
  YA_MATRICULADO: { texto: "Ya matriculado", clase: "text-muted" },
};

export default function PromocionPage({ searchParams }: PageProps<"/admin/promocion">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/admin/promocion">, "searchParams">) {
  const session = await requireSession(ROLES_ADMINISTRACION);
  exigirModulo(session, "comision");
  const params = await searchParams;
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const plan = await withTenant(session, (tx) => planPromocion(tx, session.institutionId, uno(params.destino)));
  if (!plan) return <SinAnioActivo />;
  const { resumen, anioDestino } = plan;
  const porGrupo = new Map<string, MovimientoEstudiante[]>();
  for (const m of plan.movimientos) porGrupo.set(m.grupoOrigen, [...(porGrupo.get(m.grupoOrigen) ?? []), m]);

  return (
    <div className="max-w-6xl space-y-4 px-4 py-5 lg:px-6">
      <div>
        <h1 className="text-lg font-bold">
          Promoción de {plan.anioOrigen.anio} a {anioDestino?.anio ?? "…"}
        </h1>
        <p className="text-xs text-muted">
          Matricula a cada estudiante en el año siguiente según la decisión de la Comisión de promoción: promovidos al grado siguiente (en el curso con la misma
          letra), no promovidos al mismo grado y los de último grado promovidos se gradúan.
        </p>
      </div>

      {!anioDestino ? (
        <p className="rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
          Primero cree el año {plan.anioOrigen.anio + 1} en{" "}
          <Link href="/admin/anios" className="font-semibold underline">
            Años y periodos
          </Link>{" "}
          y sus cursos en{" "}
          <Link href="/admin/grupos" className="font-semibold underline">
            Grupos
          </Link>
          .
        </p>
      ) : (
        <>
          {plan.aniosDestino.length > 1 && (
            <nav className="flex gap-1.5" aria-label="Año destino">
              {plan.aniosDestino.map((a) => (
                <Link
                  key={a.id}
                  href={`/admin/promocion?destino=${a.id}`}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${a.id === anioDestino.id ? "border-petroleo bg-petroleo text-white" : "border-line-strong"}`}
                >
                  {a.anio}
                </Link>
              ))}
            </nav>
          )}

          <div className="anim-escalonado grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(MOTIVO) as MovimientoEstudiante["motivo"][]).map((k) => (
              <div key={k} className="rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-tarjeta">
                <p className="text-[11px] text-muted">{MOTIVO[k].texto}</p>
                <p className={`font-display text-xl font-bold ${MOTIVO[k].clase}`}>{resumen[k]}</p>
              </div>
            ))}
          </div>

          {plan.periodosAbiertos.length > 0 && (
            <p className="rounded-xl border border-warn-line bg-warn-soft px-4 py-2.5 text-xs text-warn">
              No se puede ejecutar todavía: hay periodos abiertos ({plan.periodosAbiertos.join(", ")}). Ciérrelos en Coordinación › Periodos.
            </p>
          )}
          {resumen.SIN_DECISION > 0 && (
            <p className="rounded-xl border border-line-strong bg-canvas px-4 py-2.5 text-xs text-ink-soft">
              {resumen.SIN_DECISION} estudiantes aún no tienen decisión de la comisión y no se moverán.{" "}
              <Link href="/coordinacion/comision" className="font-semibold text-brand underline">
                Ir a la comisión
              </Link>
            </p>
          )}

          <div className="rounded-2xl border border-line bg-surface p-4 shadow-tarjeta">
            <FormAccion accion={ejecutarPromocion} boton={`Matricular en ${anioDestino.anio}`} pendienteTexto="Matriculando…">
              <input type="hidden" name="anioDestinoId" value={anioDestino.id} />
              <label className="flex items-start gap-2 text-[13px] text-ink">
                <input type="checkbox" name="confirmar" required className="mt-0.5 size-4 accent-brand" />
                Revisé la vista previa. Matricular a {resumen.PROMOVIDO + resumen.REPITE} estudiantes en {anioDestino.anio}. Quienes ya tengan matrícula en ese
                año no se modifican, así que se puede repetir sin duplicar.
              </label>
            </FormAccion>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[...porGrupo.entries()].map(([grupo, lista]) => (
              <details key={grupo} className="rounded-2xl border border-line bg-surface shadow-tarjeta">
                <summary className="cursor-pointer list-none px-4 py-3">
                  <span className="font-display font-bold">{grupo}</span>
                  <span className="ml-2 text-xs text-muted">
                    {lista.length} est. · {lista.filter((m) => m.motivo === "PROMOVIDO").length} promovidos ·{" "}
                    {lista.filter((m) => m.motivo === "REPITE").length} repiten
                  </span>
                </summary>
                <ul className="max-h-72 divide-y divide-line overflow-y-auto border-t border-line text-xs">
                  {lista.map((m) => (
                    <li key={m.enrollmentId} className="flex justify-between gap-2 px-4 py-1.5">
                      <span className="truncate">{m.nombre}</span>
                      <span className={`shrink-0 font-semibold ${MOTIVO[m.motivo].clase}`}>{m.destino ? `→ ${m.destino}` : MOTIVO[m.motivo].texto}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
