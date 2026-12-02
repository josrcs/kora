import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { COOKIE_COLEGIO } from "@/lib/auth/session";
import { listarInstituciones } from "@/features/ingreso/server/instituciones";
import { FormSolicitud } from "@/features/recuperacion/components/formularios";
import { LogoKora } from "@/components/marca";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecuperarClavePage() {
  return (
    <div className="w-full max-w-md">
      <Suspense fallback={<div className="h-96 rounded-3xl bg-surface" />}>
        <Contenido />
      </Suspense>
    </div>
  );
}

async function Contenido() {
  const [colegios, jar] = await Promise.all([listarInstituciones(), cookies()]);
  return (
    <div className="space-y-5 rounded-3xl bg-surface p-7 shadow-elevada ring-1 ring-navy/5">
      <LogoKora className="h-auto w-40" priority />
      <div>
        <h1 className="text-xl font-bold">¿Olvidó su contraseña?</h1>
        <p className="mt-1 text-sm text-ink-soft">Le enviaremos un enlace al correo registrado en el colegio para que cree una nueva.</p>
      </div>
      <FormSolicitud colegios={colegios.map((c) => ({ slug: c.slug, nombre: c.nombre }))} inicialSlug={jar.get(COOKIE_COLEGIO)?.value ?? null} />
    </div>
  );
}
