import { Suspense } from "react";
import type { Metadata } from "next";
import { requireSession, ROLES_ADMINISTRACION } from "@/lib/auth/session";
import { listarPersonal } from "@/features/personal/server";
import { PersonalAdmin } from "@/features/personal/components/personal-admin";
import { Cargando } from "@/features/periodos/components/estados";

export const metadata: Metadata = { title: "Personal" };

export default function PersonalPage() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await requireSession(ROLES_ADMINISTRACION);
  const miembros = await listarPersonal(session);
  return (
    <div className="max-w-6xl space-y-4 px-4 py-5 lg:px-6">
      <div>
        <h1 className="text-lg font-bold">Personal del colegio</h1>
        <p className="text-xs text-muted">
          Docentes, coordinación, rectoría y secretaría. Desactivar una cuenta impide el ingreso pero conserva sus notas, asistencia y anotaciones (la ley exige
          conservar el registro académico).
        </p>
      </div>
      <PersonalAdmin miembros={miembros} yoId={session.userId} puedeDirectivos={session.rol === "COORDINATOR"} />
    </div>
  );
}
