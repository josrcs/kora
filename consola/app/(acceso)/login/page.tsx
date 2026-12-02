import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOperador } from "@consola/lib/sesion";
import { iniciarSesion } from "@consola/features/acceso/actions";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Ingreso" };

export default function LoginPage() {
  return (
    <Suspense>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const op = await getOperador();
  if (op?.etapa === "lista") redirect("/");
  return (
    <Formulario accion={iniciarSesion} boton="Continuar" pendiente="Verificando…">
      <label className={etiqueta}>
        Correo
        <input name="email" type="email" required autoComplete="username" className={campo} />
      </label>
      <label className={etiqueta}>
        Contraseña
        <input name="clave" type="password" required autoComplete="current-password" className={campo} />
      </label>
    </Formulario>
  );
}
