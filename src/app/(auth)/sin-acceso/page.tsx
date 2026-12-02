import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Tarjeta } from "@/features/ingreso/components/tarjeta";
import { MODULOS } from "@/lib/modulos";

export const metadata: Metadata = { title: "Sin acceso" };

/** /sin-acceso?modulo=<id>: la sección es de un módulo que el plan del colegio no incluye. */
export default function SinAccesoPage({ searchParams }: PageProps<"/sin-acceso">) {
  return (
    <div className="w-full max-w-[26rem]">
      <Suspense fallback={<Mensaje modulo={null} />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/sin-acceso">, "searchParams">) {
  const m = (await searchParams).modulo;
  const modulo = MODULOS.find((x) => x.id === (Array.isArray(m) ? m[0] : m)) ?? null;
  return <Mensaje modulo={modulo?.nombre ?? null} />;
}

function Mensaje({ modulo }: { modulo: string | null }) {
  return (
    <Tarjeta titulo={modulo ? "Módulo no incluido en su plan" : "Sin acceso a esta sección"}>
      {modulo ? (
        <p className="text-muted">
          <strong className="text-ink">{modulo}</strong> no está incluido en el plan de su colegio. Si lo necesita, la rectoría puede solicitarlo al
          equipo de Kora.
        </p>
      ) : (
        <p className="text-muted">Su perfil no tiene permiso para ver esta sección.</p>
      )}
      <Link href="/" className="mt-4 inline-block font-medium text-brand hover:underline">
        Volver al inicio
      </Link>
    </Tarjeta>
  );
}
