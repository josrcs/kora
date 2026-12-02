"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";

import { btnPrimario } from "./estilos";
export { btnPrimario, btnSecundario, campo, etiqueta, tarjeta } from "./estilos";

export type Estado = { ok?: boolean; error: string | null; mensaje?: string; secretos?: { etiqueta: string; valor: string }[] };
type Accion = (prev: Estado, formData: FormData) => Promise<Estado>;

/**
 * Formulario con useActionState: muestra el error, el mensaje y (una sola vez) las claves temporales.
 * Envío manual: con action={...} React vacía el formulario al terminar (incluso con error) y las
 * casillas controladas quedan desincronizadas. `limpiar` vacía los campos solo si se guardó.
 */
export function Formulario({
  accion,
  children,
  boton,
  pendiente: textoPendiente = "Guardando…",
  className = "",
  limpiar = false,
}: {
  accion: Accion;
  children: ReactNode;
  boton: string;
  pendiente?: string;
  className?: string;
  limpiar?: boolean;
}) {
  const [estado, enviar, pendiente] = useActionState(accion, { error: null });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok && limpiar) form.current?.reset();
  }, [estado, limpiar]);
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
      className={`space-y-3 ${className}`}
    >
      {children}
      <button type="submit" disabled={pendiente} className={btnPrimario}>
        {pendiente ? textoPendiente : boton}
      </button>
      <Resultado estado={estado} />
    </form>
  );
}

export function Resultado({ estado }: { estado: Estado }) {
  if (estado.error) {
    return (
      <p role="alert" className="text-xs text-bad">
        {estado.error}
      </p>
    );
  }
  if (!estado.ok) return null;
  return (
    <div role="status" className="space-y-2">
      {estado.mensaje && <p className="text-xs text-ok">{estado.mensaje}</p>}
      {estado.secretos && estado.secretos.length > 0 && (
        <div className="rounded-xl border border-warn-line bg-warn-soft px-3 py-2 text-xs">
          <p className="font-semibold text-warn">Claves temporales: entréguelas ahora por un canal seguro. No se vuelven a mostrar.</p>
          <ul className="mt-1.5 space-y-1">
            {estado.secretos.map((s) => (
              <li key={s.etiqueta} className="flex flex-wrap items-center gap-2">
                <span className="text-ink-soft">{s.etiqueta}:</span>
                <code className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-sm select-all">{s.valor}</code>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-muted">Al primer ingreso Kora les pide cambiarla y aceptar la política de datos.</p>
        </div>
      )}
    </div>
  );
}
