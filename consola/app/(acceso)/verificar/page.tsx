import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOperador } from "@consola/lib/sesion";
import { verificarSegundoFactor } from "@consola/features/acceso/actions";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Código de verificación" };

export default function VerificarPage() {
  return (
    <Suspense>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const op = await getOperador();
  if (!op) redirect("/login");
  if (op.etapa === "lista") redirect("/");
  if (!op.totpActivo) redirect("/configurar-2fa");
  return (
    <Formulario accion={verificarSegundoFactor} boton="Entrar" pendiente="Verificando…">
      <p className="text-xs text-ink-soft">Hola, {op.nombre.split(" ")[0]}. Escriba el código de 6 dígitos de su aplicación de autenticación.</p>
      <label className={etiqueta}>
        Código
        <input
          name="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          autoFocus
          className={`${campo} font-mono text-lg tracking-[0.3em]`}
        />
      </label>
    </Formulario>
  );
}
