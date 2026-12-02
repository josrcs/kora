"use client";

import { useActionState, useState, useTransition } from "react";
import type { DecisionPromocion } from "@/db/schema";
import { formatNota } from "@/lib/notas/calc";
import { aplicarSugerencias, guardarActa, guardarCriterio, guardarDecision, type EstadoComision } from "../actions";
import { DECISION_ESTILO, DECISION_LABEL, DECISIONES, type ResultadoEstudiante } from "../types";

const inicial: EstadoComision = { ok: false, error: null };
const campo =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus-visible:border-cielo focus-visible:ring-2 focus-visible:ring-cielo/20";

function Fila({ e, decimales }: { e: ResultadoEstudiante; decimales: 1 | 2 }) {
  const [decision, setDecision] = useState<DecisionPromocion | null>(e.decision);
  const [obs, setObs] = useState(e.observacion ?? "");
  const [estado, setEstado] = useState<"idle" | "guardando" | "ok" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const guardar = (d: DecisionPromocion, o: string) => {
    setEstado("guardando");
    iniciar(async () => {
      const r = await guardarDecision({ enrollmentId: e.enrollmentId, decision: d, observacion: o });
      if (r.ok) {
        setEstado("ok");
        setTimeout(() => setEstado((s) => (s === "ok" ? "idle" : s)), 1500);
      } else {
        setEstado("error");
        setError(r.error);
      }
    });
  };
  const distinta = decision !== null && decision !== e.sugerencia;

  return (
    <tr className="border-t border-line align-top">
      <td className="px-4 py-2.5">
        <p className="font-medium text-ink">{e.nombre}</p>
        <p className="text-[11px] text-muted">
          {e.grupo} · {e.documento}
        </p>
      </td>
      <td className="px-3 py-2.5 text-center font-mono font-semibold">{e.promedio === null ? "—" : formatNota(Math.round(e.promedio * 10) / 10, decimales)}</td>
      <td className="px-3 py-2.5">
        {e.perdidas.length === 0 ? (
          <span className="text-xs text-ok">Ninguna</span>
        ) : (
          <ul className="space-y-0.5 text-xs">
            {e.perdidas.map((p) => (
              <li key={p.asignatura} className="text-bad">
                {p.asignatura} <span className="font-mono">({formatNota(p.nota, decimales)})</span>
              </li>
            ))}
          </ul>
        )}
        {e.sinNota > 0 && <p className="mt-0.5 text-[11px] text-warn">{e.sinNota} sin nota</p>}
      </td>
      <td className="px-3 py-2.5">
        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${DECISION_ESTILO[e.sugerencia]}`}>
          {DECISION_LABEL[e.sugerencia]}
        </span>
      </td>
      <td className="min-w-56 px-3 py-2.5">
        <select
          value={decision ?? ""}
          onChange={(ev) => {
            const d = ev.target.value as DecisionPromocion;
            setDecision(d);
            guardar(d, obs);
          }}
          aria-label={`Decisión de la comisión para ${e.nombre}`}
          className={`h-9 w-full rounded-lg border px-2 text-[13px] font-semibold ${decision ? DECISION_ESTILO[decision] : "border-dashed border-line-strong text-muted"}`}
        >
          <option value="" disabled>
            Sin decidir
          </option>
          {DECISIONES.map((d) => (
            <option key={d} value={d}>
              {DECISION_LABEL[d]}
            </option>
          ))}
        </select>
        {(distinta || obs) && (
          <input
            value={obs}
            onChange={(ev) => setObs(ev.target.value)}
            onBlur={() => decision && obs !== (e.observacion ?? "") && guardar(decision, obs)}
            maxLength={1000}
            placeholder={distinta ? "Motivo (distinta a la sugerencia)" : "Observación"}
            className="mt-1.5 h-8 w-full rounded-lg border border-line bg-surface px-2 text-xs outline-none focus-visible:border-cielo"
          />
        )}
        <p className="mt-1 h-4 text-[11px]" aria-live="polite">
          {estado === "guardando" && <span className="text-muted">Guardando…</span>}
          {estado === "ok" && <span className="font-semibold text-ok">✓ Guardado</span>}
          {estado === "error" && <span className="text-bad">{error}</span>}
        </p>
      </td>
    </tr>
  );
}

export function TablaComision({ estudiantes, decimales, gradeLevelId }: { estudiantes: ResultadoEstudiante[]; decimales: 1 | 2; gradeLevelId: string }) {
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const sinDecidir = estudiantes.filter((e) => !e.decision).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pendiente || sinDecidir === 0}
          onClick={() =>
            iniciar(async () => {
              const r = await aplicarSugerencias(gradeLevelId);
              setMensaje(r.ok ? (r.mensaje ?? null) : r.error);
            })
          }
          className="btn-kora h-9 rounded-xl bg-gradient-to-r from-petroleo to-brand px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pendiente ? "Aplicando…" : `Aplicar sugerencias a ${sinDecidir} sin decidir`}
        </button>
        {mensaje && <p className="text-xs font-semibold text-ok">{mensaje}</p>}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-tarjeta">
        <table className="w-full min-w-[52rem] text-left">
          <thead className="bg-canvas text-xs text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Estudiante</th>
              <th className="px-3 py-2.5 text-center font-medium">Promedio anual</th>
              <th className="px-3 py-2.5 font-medium">Asignaturas perdidas</th>
              <th className="px-3 py-2.5 font-medium">Sugerencia (SIEE)</th>
              <th className="px-3 py-2.5 font-medium">Decisión de la comisión</th>
            </tr>
          </thead>
          <tbody>
            {estudiantes.map((e) => (
              // La clave incluye la decisión guardada: si cambia en el servidor (p. ej. «Aplicar sugerencias»), la fila se actualiza.
              <Fila key={`${e.enrollmentId}:${e.decision ?? "-"}`} e={e} decimales={decimales} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FormActa({ gradeLevelId, acta }: { gradeLevelId: string; acta: { fecha: string; integrantes: string; observaciones: string | null } | null }) {
  const [estado, accion, pendiente] = useActionState(guardarActa, inicial);
  return (
    <form action={accion} className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-tarjeta">
      <input type="hidden" name="gradeLevelId" value={gradeLevelId} />
      <h2 className="font-display text-base font-bold">Acta de la comisión</h2>
      <label className="block space-y-1 text-xs font-medium text-ink-soft">
        Fecha de la reunión
        <input type="date" name="fecha" defaultValue={acta?.fecha ?? new Date().toISOString().slice(0, 10)} required className={campo} />
      </label>
      <label className="block space-y-1 text-xs font-medium text-ink-soft">
        Integrantes (rector o delegado, docentes y representante de los padres)
        <textarea name="integrantes" defaultValue={acta?.integrantes} required rows={3} maxLength={2000} className={`${campo} resize-y`} />
      </label>
      <label className="block space-y-1 text-xs font-medium text-ink-soft">
        Observaciones y recomendaciones
        <textarea name="observaciones" defaultValue={acta?.observaciones ?? ""} rows={3} maxLength={4000} className={`${campo} resize-y`} />
      </label>
      {estado.error && <p className="text-sm text-bad">{estado.error}</p>}
      {estado.ok && <p className="anim-pop text-sm font-semibold text-ok">{estado.mensaje}</p>}
      <button
        type="submit"
        disabled={pendiente}
        className="btn-kora h-9 rounded-xl bg-gradient-to-r from-petroleo to-brand px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pendiente ? "Guardando…" : acta ? "Actualizar acta" : "Guardar acta"}
      </button>
    </form>
  );
}

export function FormCriterio({ max }: { max: number }) {
  const [estado, accion, pendiente] = useActionState(guardarCriterio, inicial);
  return (
    <form action={accion} className="flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-4 shadow-tarjeta">
      <label className="text-xs font-medium text-ink-soft">
        Criterio del SIEE: se promueve con plan de apoyo hasta
        <span className="mt-1 flex items-center gap-2">
          <input
            type="number"
            name="max"
            min={0}
            max={10}
            defaultValue={max}
            className="h-9 w-20 rounded-lg border border-line bg-surface px-2 text-center font-mono"
          />
          <span className="text-[13px] text-ink">asignatura(s) perdida(s)</span>
        </span>
      </label>
      <button
        type="submit"
        disabled={pendiente}
        className="h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold text-ink-soft hover:border-cielo hover:text-brand"
      >
        {pendiente ? "…" : "Guardar criterio"}
      </button>
      {estado.error && <p className="w-full text-xs text-bad">{estado.error}</p>}
      {estado.ok && <p className="w-full text-xs font-semibold text-ok">{estado.mensaje}</p>}
    </form>
  );
}
