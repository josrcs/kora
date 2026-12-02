import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireOperador } from "@consola/lib/sesion";
import { listarColegios } from "@consola/features/colegios/server";
import { PLANES, type PlanId } from "@/lib/modulos";
import { btnPrimario, campo, tarjeta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Colegios" };

export default function ColegiosPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
const diasHasta = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoy()}T00:00:00Z`)) / 86_400_000);
const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });

async function Contenido({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await requireOperador();
  const v = (await searchParams).q;
  const q = ((Array.isArray(v) ? v[0] : v) ?? "").slice(0, 80);
  const colegios = await listarColegios(q);
  const total = colegios.reduce((s, c) => s + c.estudiantes, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold">Colegios</h1>
          <p className="text-xs text-muted">
            {colegios.length} colegio{colegios.length === 1 ? "" : "s"} · {total.toLocaleString("es-CO")} estudiantes activos
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action="/" className="flex gap-2">
            <label htmlFor="q" className="sr-only">
              Buscar colegio
            </label>
            <input id="q" name="q" defaultValue={q} placeholder="Nombre, municipio o DANE" className={`${campo} mt-0 w-64`} />
          </form>
          <Link href="/colegios/nuevo" className={`${btnPrimario} inline-flex items-center`}>
            + Nuevo colegio
          </Link>
        </div>
      </div>

      {colegios.length === 0 ? (
        <p className={`${tarjeta} text-ink-soft`}>{q ? `Ningún colegio coincide con «${q}».` : "Aún no hay colegios. Cree el primero."}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
          <table className="w-full min-w-[56rem] text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Colegio</th>
                <th className="px-2 py-2 font-medium">Plan</th>
                <th className="px-2 py-2 text-right font-medium">Estudiantes</th>
                <th className="px-2 py-2 text-right font-medium">Docentes</th>
                <th className="px-2 py-2 font-medium">Contrato</th>
                <th className="px-5 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {colegios.map((c) => {
                const vence = c.contratoHasta ? diasHasta(c.contratoHasta) : null;
                const lleno = c.maxEstudiantes ? c.estudiantes / c.maxEstudiantes : 0;
                return (
                  <tr key={c.id} className="border-t border-line hover:bg-canvas">
                    <td className="px-5 py-2.5">
                      <Link href={`/colegios/${c.id}`} className="font-semibold hover:text-brand hover:underline">
                        {c.nombre}
                      </Link>
                      <p className="text-[11px] text-muted">
                        {c.municipio}, {c.departamento} · DANE <span className="font-mono">{c.codigoDane}</span>
                      </p>
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="rounded-full border border-petroleo/30 bg-petroleo-soft px-2 py-0.5 text-[11px] font-semibold text-petroleo">
                        {PLANES[c.plan as PlanId]?.nombre ?? c.plan}
                      </span>
                      <p className="mt-0.5 text-[11px] text-muted">{c.modulos.length} módulos</p>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <span className={lleno >= 0.9 ? "font-semibold text-warn" : ""}>{c.estudiantes.toLocaleString("es-CO")}</span>
                      {c.maxEstudiantes && <span className="text-muted"> / {c.maxEstudiantes.toLocaleString("es-CO")}</span>}
                    </td>
                    <td className="px-2 py-2.5 text-right">{c.docentes}</td>
                    <td className="px-2 py-2.5 text-xs">
                      {c.contratoHasta ? (
                        <span
                          className={
                            vence !== null && vence < 0 ? "font-semibold text-bad" : vence !== null && vence <= 30 ? "font-semibold text-warn" : "text-ink-soft"
                          }
                        >
                          {vence !== null && vence < 0 ? "Venció el " : "Hasta el "}
                          {fecha(c.contratoHasta)}
                        </span>
                      ) : (
                        <span className="text-muted">Sin fecha</span>
                      )}
                    </td>
                    <td className="px-5 py-2.5">
                      {c.activo ? (
                        <span className="text-xs font-semibold text-ok">Activo</span>
                      ) : (
                        <span className="text-xs font-semibold text-bad">Suspendido</span>
                      )}
                      {c.directivos === 0 && <p className="text-[11px] text-warn">Sin directivos</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
