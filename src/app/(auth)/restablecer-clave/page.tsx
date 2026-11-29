import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { enlaceVigente } from "@/features/recuperacion/server";
import { FormNuevaClave } from "@/features/recuperacion/components/formularios";
import { LogoKora } from "@/components/marca";

export const metadata: Metadata = { title: "Crear nueva contraseña", referrer: "no-referrer" };

export default function RestablecerClavePage({ searchParams }: PageProps<"/restablecer-clave">) {
  return (
    <div className="w-full max-w-md">
      <Suspense fallback={<div className="h-96 rounded-3xl bg-surface" />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/restablecer-clave">, "searchParams">) {
  const params = await searchParams;
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const slug = uno(params.c);
  const token = uno(params.t);
  const enlace = await enlaceVigente(slug, token);

  return (
    <div className="space-y-5 rounded-3xl bg-surface p-7 shadow-elevada ring-1 ring-navy/5">
      <LogoKora className="h-auto w-40" priority />
      {enlace ? (
        <>
          <div>
            <h1 className="text-xl font-bold">Cree su nueva contraseña</h1>
            <p className="mt-1 text-sm text-ink-soft">
              Hola, {enlace.nombres}. Al guardarla se cerrarán las sesiones abiertas en otros equipos.
            </p>
          </div>
          <FormNuevaClave slug={slug} token={token} />
        </>
      ) : (
        <div className="space-y-3">
          <h1 className="text-xl font-bold">Este enlace ya no sirve</h1>
          <p className="text-sm text-ink-soft">Venció (dura 30 minutos) o ya se usó. Solicite uno nuevo.</p>
          <Link href="/recuperar-clave" className="inline-block font-semibold text-brand hover:underline">
            Solicitar un nuevo enlace →
          </Link>
        </div>
      )}
    </div>
  );
}
