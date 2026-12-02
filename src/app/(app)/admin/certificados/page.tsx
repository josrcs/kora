import { Suspense } from "react";
import type { Metadata } from "next";
import { exigirModulo, requireSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { buscarEstudiantes, certificadosRecientes, listarPlantillas } from "@/features/certificados/server";
import Link from "next/link";
import { tieneModulo } from "@/lib/auth/session";
import { TarjetaEstudiante } from "@/features/certificados/components/expedir";
import { fechaHora } from "@/features/portal/formato";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Certificados y constancias" };

export default function CertificadosPage({ searchParams }: PageProps<"/admin/certificados">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/admin/certificados">, "searchParams">) {
  const session = await requireSession(ROLES_ADMINISTRACION);
  exigirModulo(session, "certificados");
  const v = (await searchParams).q;
  const q = ((Array.isArray(v) ? v[0] : v) ?? "").slice(0, 80);
  const [resultados, recientes, plantillas] = await Promise.all([buscarEstudiantes(session, q), certificadosRecientes(session), listarPlantillas(session)]);
  const opciones = plantillas.map((p) => ({ id: p.id, nombre: p.nombre, base: p.base, soloVigentes: p.soloVigentes }));

  return (
    <div className="grid max-w-6xl items-start gap-5 px-4 py-5 lg:px-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <div className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-lg font-semibold tracking-tight">Certificados y constancias</h1>
            {tieneModulo(session, "documentos") && (
              <Link href="/admin/certificados/plantillas" className="text-xs font-semibold text-brand hover:underline">
                Plantillas y hoja membreteada →
              </Link>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Busque al estudiante y expida con un clic. Cada documento queda registrado con su número consecutivo y un código que quien lo reciba puede
            verificar en línea.
          </p>
          <form action="/admin/certificados" className="mt-3 flex flex-wrap gap-2">
            <label htmlFor="q" className="sr-only">
              Documento o nombre del estudiante
            </label>
            <input
              id="q"
              name="q"
              defaultValue={q}
              autoFocus
              minLength={3}
              placeholder="Documento o nombre del estudiante"
              className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
            />
            <button type="submit" className="btn-kora h-10 rounded-lg bg-petroleo px-4 text-sm font-semibold text-white hover:bg-petroleo-hover">
              Buscar
            </button>
          </form>
        </div>

        {q.trim().length >= 3 && resultados.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface px-5 py-4 text-ink-soft">No hay estudiantes que coincidan con «{q}».</p>
        )}
        {q.trim().length > 0 && q.trim().length < 3 && <p className="px-1 text-xs text-muted">Escriba al menos 3 caracteres.</p>}
        <ul className="space-y-3">
          {resultados.map((e) => (
            <TarjetaEstudiante key={e.id} e={e} plantillas={opciones} />
          ))}
        </ul>
      </div>

      <aside className="rounded-2xl border border-line bg-surface shadow-sm xl:sticky xl:top-20">
        <h2 className="border-b border-line px-5 py-3 font-semibold tracking-tight">Expedidos recientemente</h2>
        {recientes.length === 0 ? (
          <p className="px-5 py-4 text-xs text-muted">Aún no se ha expedido ningún documento.</p>
        ) : (
          <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
            {recientes.map((c) => (
              <li key={c.id} className="px-5 py-2.5 text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {c.tipo === "CONSTANCIA" ? "Constancia" : "Certificado"} {c.numero}
                  </span>
                  <a href={`/admin/certificados/pdf?id=${c.id}`} className="font-semibold text-brand hover:underline">
                    PDF
                  </a>
                </div>
                <p className="truncate text-ink-soft">
                  {c.estudiante} · {c.grado} {c.anio}
                </p>
                <p className="truncate text-muted">
                  {fechaHora(c.createdAt)} · {c.emisor} · {c.destino}
                </p>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
