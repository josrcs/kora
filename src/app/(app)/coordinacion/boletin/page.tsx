import { Suspense } from "react";
import type { Metadata } from "next";
import { exigirModulo, requireSession, ROLES_COORDINACION } from "@/lib/auth/session";
import { getDisenoBoletin } from "@/features/documentos/server";
import { DisenoBoletinForm } from "@/features/documentos/components/diseno-boletin";
import { SubirImagen } from "@/features/documentos/components/subir-imagen";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Diseño del boletín" };

export default function DisenoBoletinPage() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await requireSession(ROLES_COORDINACION);
  exigirModulo(session, "documentos");
  const { diseno, archivos } = await getDisenoBoletin(session);
  return (
    <div className="grid max-w-6xl items-start gap-5 px-4 py-5 lg:px-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        <div>
          <h1 className="text-lg font-bold">Diseño del boletín</h1>
          <p className="text-xs text-muted">
            Ajuste el boletín a la identidad del colegio. Se aplica a todos los boletines, en pantalla y en PDF, incluso a los de periodos ya cerrados. La
            plantilla original de Kora siempre se puede restaurar.
          </p>
        </div>
        <DisenoBoletinForm inicial={diseno} hayLogo={!!archivos.LOGO} />
      </div>
      <aside className="space-y-4 xl:sticky xl:top-20">
        <SubirImagen
          tipo="LOGO"
          titulo="Logo del colegio"
          ayuda="PNG o JPG de hasta 2 MB, idealmente cuadrado y con fondo transparente o blanco. También aparece en los certificados."
          actual={archivos.LOGO ?? null}
        />
        <p className="px-1 text-[11px] leading-4 text-muted">
          La vista previa usa el primer estudiante con un periodo cerrado y los cambios del formulario, aunque no estén guardados.
        </p>
      </aside>
    </div>
  );
}
