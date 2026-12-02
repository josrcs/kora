import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { operators } from "@/db/schema";
import { getOperador } from "@consola/lib/sesion";
import { nuevoSecreto, uriOtpauth } from "@consola/lib/totp";
import { activarSegundoFactor } from "@consola/features/acceso/actions";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Configurar doble factor" };

export default function Configurar2faPage() {
  return (
    <Suspense>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const op = await getOperador();
  if (!op) redirect("/login");
  if (op.totpActivo) redirect(op.etapa === "lista" ? "/" : "/verificar");
  // El secreto se crea una sola vez y no cambia hasta que se active (o un dueño lo reinicie).
  await db
    .update(operators)
    .set({ totpSecreto: nuevoSecreto() })
    .where(and(eq(operators.id, op.id), isNull(operators.totpSecreto)));
  const [fila] = await db.select({ secreto: operators.totpSecreto }).from(operators).where(eq(operators.id, op.id));
  const secreto = fila?.secreto ?? "";
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold">Active el doble factor</p>
        <p className="mt-1 text-xs text-ink-soft">
          La consola exige un código de su celular además de la contraseña. Abra Google Authenticator, Microsoft Authenticator o Authy, elija{" "}
          <strong>Agregar cuenta › Ingresar clave de configuración</strong> y escriba:
        </p>
      </div>
      <div className="rounded-xl border border-line bg-canvas px-3 py-2">
        <p className="text-[11px] text-muted">Cuenta: Kora Consola ({op.email}) · Tipo: basada en tiempo</p>
        <code className="mt-1 block font-mono text-[15px] font-semibold tracking-wider break-all select-all">{secreto.replace(/(.{4})/g, "$1 ").trim()}</code>
      </div>
      <details className="text-[11px] text-muted">
        <summary className="cursor-pointer">Enlace para gestores de contraseñas</summary>
        <code className="mt-1 block break-all select-all">{uriOtpauth(op.email, secreto)}</code>
      </details>
      <Formulario accion={activarSegundoFactor} boton="Activar y entrar" pendiente="Verificando…">
        <label className={etiqueta}>
          Código de 6 dígitos que muestra la aplicación
          <input
            name="codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            className={`${campo} font-mono text-lg tracking-[0.3em]`}
          />
        </label>
      </Formulario>
    </div>
  );
}
