import { Suspense } from "react";
import type { Metadata } from "next";
import { FormVerificar, MarcoVerificacion, ResultadoVerificacion, VolverIngreso } from "@/features/certificados/components/verificacion";

export const metadata: Metadata = { title: "Verificar certificado", robots: { index: false } };

/** Enlace impreso en el PDF: /verificar/<código>. */
export default function VerificarCodigoPage({ params }: PageProps<"/verificar/[codigo]">) {
  return (
    <MarcoVerificacion>
      <Suspense fallback={<p className="text-sm text-muted">Verificando…</p>}>
        <Contenido params={params} />
      </Suspense>
      <VolverIngreso />
    </MarcoVerificacion>
  );
}

async function Contenido({ params }: Pick<PageProps<"/verificar/[codigo]">, "params">) {
  const codigo = decodeURIComponent((await params).codigo).slice(0, 20);
  return (
    <>
      <ResultadoVerificacion codigo={codigo} />
      <FormVerificar />
    </>
  );
}
