"use client";

import { useActionState, useRef, useState } from "react";
import { BotonConfirmado, Resultado, btnPrimario } from "@/features/admin/components/ui";
import { quitarArchivo, subirArchivo } from "../actions";

/** Subir o reemplazar el logo o la hoja membreteada (PNG o JPG, máx. 2 MB), con vista previa. */
export function SubirImagen({
  tipo,
  titulo,
  ayuda,
  actual,
  alto = "h-24",
}: {
  tipo: "LOGO" | "MEMBRETE";
  titulo: string;
  ayuda: string;
  actual: { nombre: string; subido: string } | null;
  alto?: string;
}) {
  const [estado, enviar, pendiente] = useActionState(subirArchivo, { ok: false, error: null });
  const [elegido, setElegido] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const ruta = tipo === "LOGO" ? "/archivos/logo" : "/archivos/membrete";
  // La fecha de subida cambia la URL: el navegador no muestra la imagen anterior en caché.
  const src = elegido ?? (actual ? `${ruta}?v=${encodeURIComponent(actual.subido)}` : null);

  return (
    <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
      <h2 className="font-semibold tracking-tight">{titulo}</h2>
      <p className="mt-0.5 text-xs text-muted">{ayuda}</p>
      <div className={`mt-3 grid ${alto} place-items-center overflow-hidden rounded-xl border border-dashed border-line-strong bg-canvas`}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen del propio colegio servida por Kora
          <img src={src} alt={titulo} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-muted">Sin imagen</span>
        )}
      </div>
      <form action={enviar} className="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="tipo" value={tipo} />
        <input
          ref={input}
          type="file"
          name="archivo"
          accept="image/png,image/jpeg"
          required
          onChange={(e) => {
            const f = e.target.files?.[0];
            setElegido(f ? URL.createObjectURL(f) : null);
          }}
          className="min-w-0 flex-1 text-xs file:mr-2 file:h-8 file:rounded-sm file:border file:border-line-strong file:bg-surface file:px-3 file:text-xs file:font-medium file:text-ink-soft"
        />
        <button type="submit" disabled={pendiente} className={btnPrimario}>
          {pendiente ? "Subiendo…" : actual ? "Reemplazar" : "Subir"}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Resultado estado={estado} />
        {actual && (
          <BotonConfirmado
            accion={quitarArchivo}
            campos={{ tipo }}
            texto="Quitar"
            pregunta={`¿Quitar ${tipo === "LOGO" ? "el logo" : "la hoja membreteada"}?`}
            confirmar="Quitar"
            peligro
          />
        )}
      </div>
    </section>
  );
}
