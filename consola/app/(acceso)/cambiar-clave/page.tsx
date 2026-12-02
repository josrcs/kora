import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOperador } from "@consola/lib/sesion";
import { cambiarClave } from "@consola/features/acceso/actions";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default function CambiarClavePage() {
  return (
    <Suspense>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const op = await getOperador();
  if (!op || op.etapa !== "lista") redirect("/login");
  return (
    <Formulario accion={cambiarClave} boton="Guardar contraseña">
      <p className="text-xs text-ink-soft">
        {op.debeCambiarPassword ? "Antes de seguir, cambie la contraseña temporal." : "Elija una contraseña nueva."} Mínimo 12 caracteres, con letras y
        números.
      </p>
      <label className={etiqueta}>
        Contraseña nueva
        <input name="nueva" type="password" required minLength={12} autoComplete="new-password" className={campo} />
      </label>
      <label className={etiqueta}>
        Repítala
        <input name="confirmar" type="password" required minLength={12} autoComplete="new-password" className={campo} />
      </label>
    </Formulario>
  );
}
