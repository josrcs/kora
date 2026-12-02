"use client";

import { useActionState, useState } from "react";
import { btnPrimario, Resultado, type Estado } from "./ui";

type Accion = (prev: Estado, formData: FormData) => Promise<Estado>;

/** Botón que pide confirmación en línea antes de una acción delicada; muestra el resultado (y claves temporales). */
export function Confirmar({
  accion,
  campos,
  texto,
  pregunta,
  peligro,
}: {
  accion: Accion;
  campos: Record<string, string>;
  texto: string;
  pregunta: string;
  peligro?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, pendiente] = useActionState(accion, { error: null });
  return (
    <div className="space-y-1">
      {!abierto ? (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className={`h-7 rounded-md px-2 text-xs font-semibold ${peligro ? "text-bad hover:bg-bad-soft" : "text-ink-soft hover:bg-canvas hover:text-brand"}`}
        >
          {texto}
        </button>
      ) : (
        <form
          action={async (fd) => {
            enviar(fd);
            setAbierto(false);
          }}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-2 py-1.5"
        >
          {Object.entries(campos).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <span className="text-xs text-ink-soft">{pregunta}</span>
          <button type="submit" disabled={pendiente} className={`${btnPrimario} h-7 px-3 text-xs ${peligro ? "bg-bad hover:bg-red-800" : ""}`}>
            {pendiente ? "…" : "Confirmar"}
          </button>
          <button type="button" onClick={() => setAbierto(false)} className="h-7 px-2 text-xs text-muted hover:text-ink">
            Cancelar
          </button>
        </form>
      )}
      <Resultado estado={estado} />
    </div>
  );
}
