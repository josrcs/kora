"use client";

import { useState, useTransition } from "react";
import type { TipoCertificado } from "@/db/schema";
import { IconCheck } from "@/components/icons";
import { expedirCertificado } from "../actions";
import type { EstudianteBuscado } from "../server";

const ESTADO: Record<string, string> = { ACTIVA: "vigente", RETIRADA: "retirado(a)", TRASLADADA: "trasladado(a)" };

/** Tarjeta de un estudiante con sus matrículas y los botones para expedir (un clic = registro + descarga). */
export function TarjetaEstudiante({ e }: { e: EstudianteBuscado }) {
  const [destino, setDestino] = useState("");
  const [pendiente, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [res, setRes] = useState<{ ok: boolean; texto: string } | null>(null);

  const expedir = (enrollmentId: string, tipo: TipoCertificado) => {
    setEnCurso(`${enrollmentId}-${tipo}`);
    setRes(null);
    iniciar(async () => {
      const r = await expedirCertificado({ enrollmentId, tipo, destino });
      setEnCurso(null);
      if (!r.ok || !r.id) {
        setRes({ ok: false, texto: r.error ?? "No se pudo expedir." });
        return;
      }
      setRes({ ok: true, texto: `${tipo === "CONSTANCIA" ? "Constancia" : "Certificado"} No. ${r.numero} expedido. La descarga empieza en un momento.` });
      // Es un archivo (Route Handler), no una página: se descarga con un enlace temporal.
      const a = document.createElement("a");
      a.href = `/admin/certificados/pdf?id=${r.id}`;
      a.download = "";
      a.click();
    });
  };

  return (
    <li className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-semibold">{e.nombre}</h3>
        <span className="font-mono text-xs text-muted">
          {e.tipoDocumento} {e.documento}
        </span>
      </div>
      <label className="mt-3 block max-w-md text-xs font-medium text-ink-soft">
        Con destino a
        <input
          value={destino}
          onChange={(ev) => setDestino(ev.target.value)}
          maxLength={120}
          placeholder="A quien interese"
          className="mt-1 block h-8 w-full rounded-sm border border-line-strong bg-surface px-2 text-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
        />
      </label>
      {e.matriculas.length === 0 ? (
        <p className="mt-3 text-xs text-muted">No tiene matrículas registradas.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {e.matriculas.map((m) => {
            const constancia = m.anioActivo && m.estado === "ACTIVA";
            const certificado = m.periodosCerrados > 0;
            return (
              <li key={m.enrollmentId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                <span className="w-12 font-semibold tabular-nums">{m.anio}</span>
                <span className="min-w-40 flex-1 text-[13px]">
                  {m.grado} · {m.grupo} <span className="text-muted">· {ESTADO[m.estado]}</span>
                  {m.anioActivo && <span className="text-muted"> · año en curso ({m.periodosCerrados}/{m.periodos} periodos cerrados)</span>}
                </span>
                <span className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!constancia || pendiente}
                    title={constancia ? undefined : "Solo para matrícula vigente del año activo"}
                    onClick={() => expedir(m.enrollmentId, "CONSTANCIA")}
                    className="btn-kora h-8 rounded-lg border border-line-strong bg-surface px-3 text-xs font-semibold text-ink-soft hover:border-cielo hover:text-brand disabled:opacity-40"
                  >
                    {enCurso === `${m.enrollmentId}-CONSTANCIA` ? "Expidiendo…" : "Constancia de estudio"}
                  </button>
                  <button
                    type="button"
                    disabled={!certificado || pendiente}
                    title={certificado ? undefined : "El año no tiene periodos cerrados"}
                    onClick={() => expedir(m.enrollmentId, "CERTIFICADO_NOTAS")}
                    className="btn-kora h-8 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-40"
                  >
                    {enCurso === `${m.enrollmentId}-CERTIFICADO_NOTAS` ? "Expidiendo…" : "Certificado de estudios"}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {res && (
        <p role={res.ok ? "status" : "alert"} className={`mt-2 flex items-center gap-1.5 text-xs ${res.ok ? "text-ok" : "text-bad"}`}>
          {res.ok && <IconCheck className="size-3.5" />} {res.texto}
        </p>
      )}
    </li>
  );
}
