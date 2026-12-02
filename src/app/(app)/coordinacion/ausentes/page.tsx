import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { exigirModulo, requireSession, ROLES_COORDINACION } from "@/lib/auth/session";
import { fechaCorta, hoyISO } from "@/lib/fechas";
import { getReporteAusentes, UMBRALES, type Contacto } from "@/features/ausentes/server";
import { filtrosAusentes } from "@/features/ausentes/filtros";
import { Cargando, SinAnioActivo } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Ausentes del día" };

export default function AusentesPage({ searchParams }: PageProps<"/coordinacion/ausentes">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

function diaSemana(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });
}

function moverDia(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function Contenido({ searchParams }: Pick<PageProps<"/coordinacion/ausentes">, "searchParams">) {
  const session = await requireSession(ROLES_COORDINACION);
  exigirModulo(session, "asistencia");
  const f = filtrosAusentes(await searchParams);
  const data = await getReporteAusentes(session, f.fecha, f.alcance, f.umbral);
  if (!data) return <SinAnioActivo />;
  const hoy = hoyISO();
  const href = (c: Partial<typeof f>) =>
    `/coordinacion/ausentes?${new URLSearchParams({ fecha: c.fecha ?? f.fecha, alcance: c.alcance ?? f.alcance, umbral: String(c.umbral ?? f.umbral) })}`;
  const sinExcusa = data.ausentes.filter((a) => a.horasAusente > 0);
  // Con una sola clase registrada no se puede decir que faltó "todo el día".
  const todoElDia = sinExcusa.filter((a) => a.clasesRegistradas >= 2 && a.clasesAusente === a.clasesRegistradas && a.horasExcusa === 0);

  return (
    <div className="max-w-6xl space-y-4 px-4 py-5 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-petroleo uppercase">Inasistencia · todo el colegio</p>
          <h1 className="mt-1 text-lg font-semibold tracking-tight first-letter:uppercase">
            {f.fecha === hoy ? "Hoy, " : ""}
            {diaSemana(f.fecha)}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {data.cobertura.cursosConLista} de {data.cobertura.cursos} cursos pasaron lista ({data.cobertura.clases} clases). Los cursos que no han pasado lista
            no aparecen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={href({ fecha: moverDia(f.fecha, -1) })}
            className="btn-kora rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:border-cielo"
            aria-label="Día anterior"
          >
            ←
          </Link>
          <form action="/coordinacion/ausentes" className="flex items-center gap-2">
            <input type="hidden" name="alcance" value={f.alcance} />
            <input type="hidden" name="umbral" value={f.umbral} />
            <label className="sr-only" htmlFor="fecha">
              Fecha
            </label>
            <input
              id="fecha"
              type="date"
              name="fecha"
              defaultValue={f.fecha}
              max={hoy}
              className="h-8 rounded-lg border border-line-strong bg-surface px-2 text-sm"
            />
            <button type="submit" className="btn-kora h-8 rounded-lg bg-petroleo px-3 text-xs font-semibold text-white hover:bg-petroleo-hover">
              Ver
            </button>
          </form>
          {f.fecha < hoy && (
            <Link
              href={href({ fecha: moverDia(f.fecha, 1) })}
              className="btn-kora rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:border-cielo"
              aria-label="Día siguiente"
            >
              →
            </Link>
          )}
          {f.fecha !== hoy && (
            <Link href={href({ fecha: hoy })} className="text-xs font-semibold text-brand hover:underline">
              Hoy
            </Link>
          )}
          <a
            href={`/coordinacion/ausentes/excel?${new URLSearchParams({ fecha: f.fecha, alcance: f.alcance, umbral: String(f.umbral) })}`}
            className="btn-kora rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-cielo"
          >
            Descargar Excel
          </a>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-sm">
        <Dato titulo="Faltaron sin excusa" valor={sinExcusa.length} tono={sinExcusa.length ? "bad" : undefined} />
        <Dato titulo="Faltaron a todas sus clases del día (2 o más)" valor={todoElDia.length} tono={todoElDia.length ? "warn" : undefined} />
        <Dato titulo="Con excusa" valor={data.ausentes.length - sinExcusa.length} />
      </dl>

      <section className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
        <h2 className="border-b border-line px-5 py-3 font-semibold tracking-tight">Estudiantes que faltaron</h2>
        {data.ausentes.length === 0 ? (
          <div className="px-5 py-4 text-ink-soft">
            {data.cobertura.clases === 0 ? "Ningún curso ha pasado lista en esta fecha." : "Nadie faltó en las clases registradas."}
            {data.ultimoDiaConDatos && (
              <>
                {" "}
                <Link href={href({ fecha: data.ultimoDiaConDatos })} className="font-semibold text-brand hover:underline">
                  Ver el último día con asistencia ({fechaCorta(data.ultimoDiaConDatos, true)}) →
                </Link>
              </>
            )}
          </div>
        ) : (
          <table className="w-full min-w-[46rem] text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Estudiante</th>
                <th className="px-2 py-2 font-medium">Curso</th>
                <th className="px-2 py-2 font-medium">Faltó a</th>
                <th className="px-5 py-2 font-medium">Contacto del acudiente</th>
              </tr>
            </thead>
            <tbody>
              {data.ausentes.map((a) => (
                <tr key={a.enrollmentId} className="border-t border-line align-top hover:bg-canvas">
                  <td className="px-5 py-2">
                    <p className="font-medium">{a.nombre}</p>
                    <p className="font-mono text-[11px] text-muted">{a.documento}</p>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{a.grupo}</td>
                  <td className="px-2 py-2">
                    <p
                      className={`text-xs font-semibold ${a.horasAusente === 0 ? "text-ink-soft" : a.clasesAusente === a.clasesRegistradas ? "text-bad" : "text-warn"}`}
                    >
                      {a.clasesAusente} de {a.clasesRegistradas} clase{a.clasesRegistradas === 1 ? "" : "s"}
                      {a.horasAusente === 0 && " · con excusa"}
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-1">
                      {a.asignaturas.map((s) => (
                        <span
                          key={s.nombre}
                          className={`rounded-md border px-1.5 py-px text-[11px] ${s.estado === "EXCUSA" ? "border-line bg-canvas text-muted" : "border-bad-line bg-bad-soft text-bad"}`}
                        >
                          {s.nombre}
                          {s.estado === "EXCUSA" && " (excusa)"}
                        </span>
                      ))}
                    </p>
                  </td>
                  <td className="px-5 py-2">
                    <Contactos contactos={a.contactos} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div>
            <h2 className="font-semibold tracking-tight">Acumulan fallas sin excusa</h2>
            <p className="text-xs text-muted">
              {data.rango.nombre}: {fechaCorta(data.rango.desde, true)} a {fechaCorta(data.rango.hasta, true)}. Porcentaje sobre las horas de clase registradas
              de cada estudiante.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Alcance" className="flex rounded-xl border border-line bg-canvas p-1">
              {(["periodo", "anio"] as const).map((a) => (
                <Link
                  key={a}
                  href={href({ alcance: a })}
                  aria-current={a === f.alcance ? "page" : undefined}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${a === f.alcance ? "bg-petroleo text-white" : "text-ink-soft hover:bg-surface"}`}
                >
                  {a === "periodo" ? "Periodo" : "Año"}
                </Link>
              ))}
            </nav>
            <nav aria-label="Umbral" className="flex rounded-xl border border-line bg-canvas p-1">
              {UMBRALES.map((u) => (
                <Link
                  key={u}
                  href={href({ umbral: u })}
                  aria-current={u === f.umbral ? "page" : undefined}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${u === f.umbral ? "bg-petroleo text-white" : "text-ink-soft hover:bg-surface"}`}
                >
                  ≥ {u} %
                </Link>
              ))}
            </nav>
          </div>
        </div>
        {data.acumulados.length === 0 ? (
          <p className="px-5 py-4 text-ok">Ningún estudiante llega al {f.umbral} % de fallas sin excusa en este rango.</p>
        ) : (
          <table className="w-full min-w-[46rem] text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Estudiante</th>
                <th className="px-2 py-2 font-medium">Curso</th>
                <th className="px-2 py-2 text-right font-medium">Horas</th>
                <th className="px-2 py-2 font-medium">Inasistencia</th>
                <th className="px-2 py-2 font-medium">Última falla</th>
                <th className="px-5 py-2 font-medium">Contacto del acudiente</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.acumulados.map((a) => (
                <tr key={a.enrollmentId} className="border-t border-line align-top hover:bg-canvas">
                  <td className="px-5 py-2">
                    <p className="font-medium">{a.nombre}</p>
                    <p className="font-mono text-[11px] text-muted">{a.documento}</p>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{a.grupo}</td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {a.horasAusente} <span className="text-muted">/ {a.horasRegistradas}</span>
                    {a.horasExcusa > 0 && <p className="text-[11px] text-muted">+{a.horasExcusa} con excusa</p>}
                  </td>
                  <td className="w-40 px-2 py-2">
                    <p className={`text-xs font-semibold ${a.porcentaje >= 25 ? "text-bad" : "text-warn"}`}>
                      {a.porcentaje.toLocaleString("es-CO")} % · {a.diasAusente} día{a.diasAusente === 1 ? "" : "s"}
                    </p>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100" aria-hidden>
                      <div
                        className={`h-1.5 rounded-r-full ${a.porcentaje >= 25 ? "bg-bad" : "bg-warn"}`}
                        style={{ width: `${Math.min(100, a.porcentaje)}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{a.ultimaFalla ? fechaCorta(a.ultimaFalla) : "—"}</td>
                  <td className="px-5 py-2">
                    <Contactos contactos={a.contactos} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Contactos({ contactos }: { contactos: Contacto[] }) {
  if (!contactos.length) return <span className="text-xs text-muted">Sin acudiente registrado</span>;
  return (
    <ul className="space-y-1 text-xs">
      {contactos.slice(0, 2).map((c) => (
        <li key={c.nombre}>
          <span className="font-medium">{c.nombre}</span> <span className="text-muted">({c.parentesco.toLowerCase()})</span>
          <span className="block">
            {c.telefono ? (
              <a href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`} className="font-mono text-brand hover:underline">
                {c.telefono}
              </a>
            ) : (
              <span className="text-muted">Sin teléfono</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Dato({ titulo, valor, tono }: { titulo: string; valor: number; tono?: "warn" | "bad" }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-xs text-muted">{titulo}</dt>
      <dd className={`mt-1 text-2xl font-semibold tabular-nums ${tono === "bad" ? "text-bad" : tono === "warn" ? "text-warn" : "text-ink"}`}>
        {valor.toLocaleString("es-CO")}
      </dd>
    </div>
  );
}
