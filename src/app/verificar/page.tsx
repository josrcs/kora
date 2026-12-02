import { Suspense } from "react";
import type { Metadata } from "next";
import { FormVerificar, MarcoVerificacion, ResultadoVerificacion, VolverIngreso } from "@/features/certificados/components/verificacion";

export const metadata: Metadata = {
  title: "Verificar certificado",
  description: "Verifique la autenticidad de una constancia o un certificado de estudios expedido con Kora.",
};

/** Página pública: /verificar?codigo=… (el formulario envía por GET). */
export default function VerificarPage({ searchParams }: PageProps<"/verificar">) {
  return (
    <MarcoVerificacion>
      <Suspense fallback={<FormVerificar />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
      <VolverIngreso />
    </MarcoVerificacion>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/verificar">, "searchParams">) {
  const v = (await searchParams).codigo;
  const codigo = (Array.isArray(v) ? v[0] : v)?.slice(0, 20) ?? "";
  return (
    <>
      <FormVerificar codigo={codigo} />
      {codigo && <ResultadoVerificacion codigo={codigo} />}
    </>
  );
}
