"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { restablecerConEnlace, solicitarRecuperacion, type EstadoRecuperacion } from "../actions";

const inicial: EstadoRecuperacion = { ok: false, error: null };
const campo =
  "h-11 w-full rounded-lg border border-line bg-canvas px-3 outline-none focus-visible:border-petroleo focus-visible:ring-2 focus-visible:ring-petroleo/20";
const boton =
  "btn-kora flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-petroleo to-brand text-base font-semibold text-white shadow-[0_10px_24px_-12px_rgb(26_79_208/0.8)] disabled:opacity-60";

export function FormSolicitud({ colegios, inicialSlug }: { colegios: { slug: string; nombre: string }[]; inicialSlug: string | null }) {
  const [estado, accion, pendiente] = useActionState(solicitarRecuperacion, inicial);
  if (estado.ok) {
    return (
      <div role="status" className="anim-pop space-y-3 rounded-2xl border border-ok-line bg-ok-soft px-5 py-4 text-sm text-ink-soft">
        <p className="font-semibold text-ok">Revise su correo</p>
        <p>
          Si el documento tiene un correo registrado, le enviamos un enlace para crear una nueva contraseña. Vence en 30 minutos y sirve una sola vez. Revise
          también la carpeta de correo no deseado.
        </p>
        <p className="text-xs text-muted">
          ¿No tiene correo registrado? Los estudiantes pueden pedirle a su acudiente que lo registre en la secretaría, o solicitar allí una clave temporal.
        </p>
        <Link href="/login" className="inline-block font-semibold text-brand hover:underline">
          ← Volver al ingreso
        </Link>
      </div>
    );
  }
  return (
    <form action={accion} className="space-y-4">
      <label className="block text-sm font-medium text-ink">
        Institución
        <select name="slug" defaultValue={inicialSlug ?? ""} required className={`mt-1.5 ${campo}`}>
          <option value="" disabled>
            Seleccione su colegio
          </option>
          {colegios.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-ink">
        Número de documento
        <input
          name="documento"
          required
          maxLength={30}
          inputMode="numeric"
          autoComplete="username"
          placeholder="Sin puntos ni espacios"
          className={`mt-1.5 font-mono ${campo}`}
        />
      </label>
      {estado.error && (
        <p role="alert" className="rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-sm text-bad">
          {estado.error}
        </p>
      )}
      <button type="submit" disabled={pendiente} className={boton}>
        {pendiente ? "Enviando…" : "Enviarme el enlace"}
      </button>
    </form>
  );
}

export function FormNuevaClave({ slug, token }: { slug: string; token: string }) {
  const [estado, accion, pendiente] = useActionState(restablecerConEnlace, inicial);
  const [nueva, setNueva] = useState("");
  const reglas = [
    { ok: nueva.length >= 8, texto: "8 o más caracteres" },
    { ok: /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(nueva) && /\d/.test(nueva), texto: "Letras y números" },
  ];
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="c" value={slug} />
      <input type="hidden" name="t" value={token} />
      <label className="block text-sm font-medium text-ink">
        Nueva contraseña
        <input
          name="nueva"
          type="password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          required
          maxLength={72}
          autoComplete="new-password"
          className={`mt-1.5 ${campo}`}
        />
      </label>
      <ul className="flex flex-wrap gap-3 text-xs">
        {reglas.map((r) => (
          <li key={r.texto} className={r.ok ? "font-semibold text-ok" : "text-muted"}>
            {r.ok ? "✓" : "○"} {r.texto}
          </li>
        ))}
      </ul>
      <label className="block text-sm font-medium text-ink">
        Confirme la contraseña
        <input name="confirmacion" type="password" required maxLength={72} autoComplete="new-password" className={`mt-1.5 ${campo}`} />
      </label>
      {estado.error && (
        <p role="alert" className="rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-sm text-bad">
          {estado.error}
        </p>
      )}
      <button type="submit" disabled={pendiente} className={boton}>
        {pendiente ? "Guardando…" : "Guardar nueva contraseña"}
      </button>
    </form>
  );
}
