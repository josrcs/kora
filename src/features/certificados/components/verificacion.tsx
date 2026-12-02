import Link from "next/link";
import { LogoKora } from "@/components/marca";
import { IconCheck } from "@/components/icons";
import { fechaHora } from "@/lib/fechas";
import { verificarCertificado } from "../server";

/** Marco común de /verificar y /verificar/<código> (páginas públicas, sin sesión). */
export function MarcoVerificacion({ children }: { children: React.ReactNode }) {
  return (
    <main className="fondo-kora min-h-screen px-4 py-8 sm:py-12">
      <article className="anim-entrar mx-auto max-w-xl overflow-hidden rounded-3xl bg-surface shadow-elevada ring-1 ring-navy/5">
        <header className="border-b border-line px-6 py-6 sm:px-8">
          <LogoKora className="h-auto w-40" priority />
          <h1 className="mt-5 text-xl font-extrabold text-ink">Verificar un certificado</h1>
          <p className="mt-1 text-sm text-muted">Confirme que una constancia o un certificado de estudios fue expedido por el colegio a través de Kora.</p>
        </header>
        <div className="space-y-5 px-6 py-6 sm:px-8">{children}</div>
      </article>
    </main>
  );
}

export function FormVerificar({ codigo = "" }: { codigo?: string }) {
  return (
    <form action="/verificar" className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-xs font-medium text-ink-soft">
        Código del documento (10 caracteres, al pie del PDF)
        <input
          name="codigo"
          defaultValue={codigo}
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Ej.: K7M2Q 9XPTR"
          className="mt-1 block h-11 w-full rounded-lg border border-line-strong bg-surface px-3 font-mono text-base tracking-widest uppercase outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
        />
      </label>
      <button type="submit" className="btn-kora h-11 rounded-lg bg-brand px-4 font-semibold text-white hover:bg-brand-hover">
        Verificar
      </button>
    </form>
  );
}

export async function ResultadoVerificacion({ codigo }: { codigo: string }) {
  const v = await verificarCertificado(codigo.replace(/[\s-]/g, ""));
  if (!v) {
    return (
      <div role="alert" className="rounded-xl border border-bad-line bg-bad-soft px-4 py-3 text-sm text-bad">
        <p className="font-semibold">No encontramos un documento con ese código.</p>
        <p className="mt-1 text-xs">
          Revise que lo haya escrito completo. Si el código es correcto, el documento no fue expedido por Kora: comuníquese con el colegio.
        </p>
      </div>
    );
  }
  return (
    <div role="status" className="rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm">
      <p className="flex items-center gap-1.5 font-semibold text-ok">
        <IconCheck className="size-4" /> Documento auténtico
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        <dt className="text-muted">Documento</dt>
        <dd className="font-medium">
          {v.tipo === "CONSTANCIA" ? "Constancia de estudio" : "Certificado de estudios"} No. {v.consecutivo}
        </dd>
        <dt className="text-muted">Colegio</dt>
        <dd className="font-medium">
          {v.colegio}{" "}
          <span className="text-muted">
            · {v.municipio} · DANE {v.codigoDane}
          </span>
        </dd>
        <dt className="text-muted">Estudiante</dt>
        <dd className="font-medium">
          {v.estudiante} <span className="font-mono text-muted">{v.documento}</span>
        </dd>
        <dt className="text-muted">Grado</dt>
        <dd className="font-medium">
          {v.grado} · año lectivo {v.anio}
        </dd>
        <dt className="text-muted">Expedido</dt>
        <dd className="font-medium">{fechaHora(v.expedido)}</dd>
      </dl>
      <p className="mt-3 text-xs text-ink-soft">Compare estos datos con el documento impreso. Por privacidad, aquí no se muestran las valoraciones.</p>
    </div>
  );
}

export function VolverIngreso() {
  return (
    <p className="text-xs text-muted">
      <Link href="/login" className="font-semibold text-brand hover:underline">
        Ir al ingreso de Kora
      </Link>
    </p>
  );
}
