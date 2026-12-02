import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { withTenant } from "@/db/client";
import { exigirModulo, requireSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { listarPlantillas } from "@/features/certificados/server";
import { archivosDelColegio } from "@/features/documentos/server";
import { EditorPlantillas } from "@/features/certificados/components/editor-plantillas";
import { SubirImagen } from "@/features/documentos/components/subir-imagen";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Plantillas de certificados" };

export default function PlantillasPage() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await requireSession(ROLES_ADMINISTRACION);
  exigirModulo(session, "certificados");
  exigirModulo(session, "documentos");
  const [plantillas, archivos] = await Promise.all([
    listarPlantillas(session, { incluirInactivas: true }),
    withTenant(session, (tx) => archivosDelColegio(tx, session.institutionId)),
  ]);
  return (
    <div className="grid max-w-6xl items-start gap-5 px-4 py-5 lg:px-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <div>
          <p className="text-xs">
            <Link href="/admin/certificados" className="font-semibold text-brand hover:underline">
              ← Certificados y constancias
            </Link>
          </p>
          <h1 className="mt-1 text-lg font-bold">Plantillas de certificados</h1>
          <p className="text-xs text-muted">
            Cree los documentos que expide el colegio (constancias, certificados, paz y salvo, buena conducta…) con su propio texto. Las plantillas originales
            de Kora no se modifican: duplíquelas para empezar. Cada documento expedido guarda una copia de su plantilla.
          </p>
        </div>
        <EditorPlantillas plantillas={plantillas} hayMembrete={!!archivos.MEMBRETE} />
      </div>
      <aside className="space-y-4 xl:sticky xl:top-20">
        <SubirImagen
          tipo="MEMBRETE"
          titulo="Hoja membreteada"
          ayuda="Su papel membreteado como imagen PNG o JPG de una hoja carta completa (vertical), de hasta 2 MB. Desde Word: Archivo › Exportar como PDF y luego guárdelo como imagen, o tome una captura en alta calidad."
          actual={archivos.MEMBRETE ?? null}
          alto="h-72"
        />
        <SubirImagen
          tipo="LOGO"
          titulo="Logo del colegio"
          ayuda="Se usa en las plantillas sin hoja membreteada y en el boletín."
          actual={archivos.LOGO ?? null}
        />
      </aside>
    </div>
  );
}
