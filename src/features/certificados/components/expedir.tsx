"use client";

import { useState, useTransition } from "react";
import { IconCheck } from "@/components/icons";
import { expedirCertificado } from "../actions/expedir";
import type { EstudianteBuscado } from "../server";

const ESTADO: Record<string, string> = { ACTIVA: "vigente", RETIRADA: "retirado(a)", TRASLADADA: "trasladado(a)" };

export type OpcionPlantilla = { id: string; nombre: string; base: "CONSTANCIA" | "CERTIFICADO_NOTAS"; soloVigentes: boolean };

/** Por qué no se puede expedir ese documento para esa matrícula (o null si sí). */
function impedimento(p: OpcionPlantilla, m: EstudianteBuscado["matriculas"][number]) {
  if (p.soloVigentes && !(m.anioActivo && m.estado === "ACTIVA")) return "Solo para matrícula vigente del año activo";
  if (p.base === "CERTIFICADO_NOTAS" && m.periodosCerrados === 0) return "El año no tiene periodos cerrados";
  return null;
}

/** Tarjeta de un estudiante: elegir el documento y expedirlo por matrícula (un clic = registro + descarga). */
export function TarjetaEstudiante({ e, plantillas }: { e: EstudianteBuscado; plantillas: OpcionPlantilla[] }) {
  const [destino, setDestino] = useState("");
  const [plantillaId, setPlantillaId] = useState(plantillas[0]?.id ?? "");
  const [pendiente, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [res, setRes] = useState<{ ok: boolean; texto: string } | null>(null);
  const plantilla = plantillas.find((p) => p.id === plantillaId) ?? plantillas[0];

  const expedir = (enrollmentId: string) => {
    setEnCurso(enrollmentId);
    setRes(null);
    iniciar(async () => {
      const r = await expedirCertificado({ enrollmentId, plantillaId: plantilla.id, destino });
      setEnCurso(null);
      if (!r.ok || !r.id) {
        setRes({ ok: false, texto: r.error ?? "No se pudo expedir." });
        return;
      }
      setRes({ ok: true, texto: `${plantilla.nombre} No. ${r.numero} expedido. La descarga empieza en un momento.` });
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
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-ink-soft">
          Documento
          <select
            value={plantilla?.id}
            onChange={(ev) => setPlantillaId(ev.target.value)}
            className="mt-1 block h-8 w-full rounded-sm border border-line-strong bg-surface px-2 text-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
          >
            {plantillas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-ink-soft">
          Con destino a
          <input
            value={destino}
            onChange={(ev) => setDestino(ev.target.value)}
            maxLength={120}
            placeholder="A quien interese"
            className="mt-1 block h-8 w-full rounded-sm border border-line-strong bg-surface px-2 text-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
          />
        </label>
      </div>
      {e.matriculas.length === 0 ? (
        <p className="mt-3 text-xs text-muted">No tiene matrículas registradas.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {e.matriculas.map((m) => {
            const motivo = plantilla ? impedimento(plantilla, m) : "Sin plantillas";
            return (
              <li key={m.enrollmentId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                <span className="w-12 font-semibold tabular-nums">{m.anio}</span>
                <span className="min-w-40 flex-1 text-[13px]">
                  {m.grado} · {m.grupo} <span className="text-muted">· {ESTADO[m.estado]}</span>
                  {m.anioActivo && (
                    <span className="text-muted">
                      {" "}
                      · año en curso ({m.periodosCerrados}/{m.periodos} periodos cerrados)
                    </span>
                  )}
                  {motivo && <span className="block text-[11px] text-muted">{motivo}</span>}
                </span>
                <button
                  type="button"
                  disabled={!!motivo || pendiente}
                  onClick={() => expedir(m.enrollmentId)}
                  className="btn-kora h-8 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-40"
                >
                  {enCurso === m.enrollmentId ? "Expidiendo…" : "Expedir"}
                </button>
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
