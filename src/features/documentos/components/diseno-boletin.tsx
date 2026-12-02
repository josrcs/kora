"use client";

import { useState, useTransition } from "react";
import { btnPrimario, btnSecundario, campo, etiqueta, Resultado } from "@/components/formularios";
import { DISENO_BOLETIN_KORA, MARCADORES_FIRMA, PAPELES, SECCIONES_BOLETIN, type DisenoBoletin } from "../boletin";
import { guardarDisenoBoletin, restaurarDisenoBoletin, type EstadoDocumento } from "../actions";
import { aBase64Url } from "@/lib/texto";

const COLORES = ["#1e3a8a", "#123a9c", "#0f766e", "#166534", "#7c2d12", "#9f1239", "#4c1d95", "#0b1633"];

export function DisenoBoletinForm({ inicial, hayLogo }: { inicial: DisenoBoletin; hayLogo: boolean }) {
  const [d, setD] = useState<DisenoBoletin>(inicial);
  const [estado, setEstado] = useState<EstadoDocumento>({ ok: false, error: null });
  const [pendiente, iniciar] = useTransition();
  const cambiado = JSON.stringify(d) !== JSON.stringify(inicial);
  const esKora = JSON.stringify(d) === JSON.stringify(DISENO_BOLETIN_KORA);
  const set = <K extends keyof DisenoBoletin>(k: K, v: DisenoBoletin[K]) => setD((x) => ({ ...x, [k]: v }));

  const guardar = () => iniciar(async () => setEstado(await guardarDisenoBoletin(d)));
  const restaurar = () =>
    iniciar(async () => {
      const r = await restaurarDisenoBoletin();
      if (r.ok) setD(DISENO_BOLETIN_KORA);
      setEstado(r);
    });

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <h2 className="font-semibold tracking-tight">Encabezado y papel</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className={etiqueta}>
            Título del documento
            <input value={d.titulo} maxLength={40} onChange={(e) => set("titulo", e.target.value)} className={campo} />
          </label>
          <label className={etiqueta}>
            Tamaño del papel
            <select value={d.papel} onChange={(e) => set("papel", e.target.value as DisenoBoletin["papel"])} className={campo}>
              {Object.entries(PAPELES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend className={etiqueta}>Color institucional (franja, encabezado de la tabla y título)</legend>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {COLORES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set("color", c)}
                aria-label={`Color ${c}`}
                aria-pressed={d.color.toLowerCase() === c}
                className={`btn-kora size-7 rounded-full border-2 ${d.color.toLowerCase() === c ? "border-ink ring-2 ring-offset-1 ring-ink/20" : "border-white shadow-sm"}`}
                style={{ backgroundColor: c }}
              />
            ))}
            <label className="flex items-center gap-1.5 text-xs text-ink-soft">
              Otro
              <input
                type="color"
                value={d.color}
                onChange={(e) => set("color", e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border border-line-strong bg-surface"
              />
            </label>
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={d.usarLogo} onChange={(e) => set("usarLogo", e.target.checked)} className="size-4 accent-brand" />
          Usar el logo del colegio {hayLogo ? "" : <span className="text-xs text-muted">(aún no se ha subido: se muestran las iniciales)</span>}
        </label>
      </section>

      <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <h2 className="font-semibold tracking-tight">Qué muestra el boletín</h2>
        <p className="text-xs text-muted">Las notas del periodo y el desempeño siempre aparecen.</p>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {SECCIONES_BOLETIN.map((sec) => (
            <label key={sec.id} className="flex items-start gap-2 rounded-lg px-1 py-1 text-[13px] hover:bg-canvas">
              <input
                type="checkbox"
                checked={d.mostrar[sec.id]}
                onChange={(e) => set("mostrar", { ...d.mostrar, [sec.id]: e.target.checked })}
                className="mt-0.5 size-4 accent-brand"
              />
              {sec.texto}
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <div>
          <h2 className="font-semibold tracking-tight">Firmas</h2>
          <p className="text-xs text-muted">
            Hasta 3. En el nombre puede escribir un nombre fijo o {MARCADORES_FIRMA.join(", ")}: Kora pone el nombre correspondiente.
          </p>
        </div>
        {d.firmas.map((f, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <label className={etiqueta}>
              Cargo
              <input
                value={f.cargo}
                maxLength={60}
                onChange={(e) =>
                  set(
                    "firmas",
                    d.firmas.map((x, j) => (j === i ? { ...x, cargo: e.target.value } : x)),
                  )
                }
                className={campo}
              />
            </label>
            <label className={etiqueta}>
              Nombre (o en blanco para firmar a mano)
              <input
                value={f.nombre}
                maxLength={80}
                onChange={(e) =>
                  set(
                    "firmas",
                    d.firmas.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)),
                  )
                }
                className={campo}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                set(
                  "firmas",
                  d.firmas.filter((_, j) => j !== i),
                )
              }
              className="h-8 px-2 text-xs font-medium text-muted hover:text-bad"
            >
              Quitar
            </button>
          </div>
        ))}
        {d.firmas.length < 3 && (
          <button
            type="button"
            onClick={() => set("firmas", [...d.firmas, { cargo: "Coordinador(a) académico(a)", nombre: "{{coordinador}}" }])}
            className={btnSecundario}
          >
            + Agregar firma
          </button>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
        <label className={`${etiqueta} block`}>
          <span className="text-[15px] font-semibold text-ink">Mensaje al final del boletín</span>
          <span className="block font-normal text-muted">Opcional: un mensaje a las familias, horarios de atención, fecha de la próxima reunión…</span>
          <textarea
            value={d.mensaje}
            maxLength={800}
            rows={3}
            onChange={(e) => set("mensaje", e.target.value)}
            className={`${campo} h-auto py-1.5 leading-5`}
            placeholder="Señores padres de familia: los esperamos en la entrega de informes el viernes a las 7:00 a. m."
          />
        </label>
      </section>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/95 px-4 py-3 shadow-sm backdrop-blur">
        <button type="button" onClick={guardar} disabled={pendiente || !cambiado} className={btnPrimario}>
          {pendiente ? "Guardando…" : "Guardar diseño"}
        </button>
        <a
          href={`/coordinacion/boletin/vista-previa?diseno=${aBase64Url(d)}`}
          target="_blank"
          rel="noopener"
          className={`${btnSecundario} inline-flex items-center`}
        >
          Vista previa (PDF)
        </a>
        {!esKora && (
          <button type="button" onClick={restaurar} disabled={pendiente} className="h-8 px-2 text-xs font-medium text-muted hover:text-ink">
            Restaurar la plantilla de Kora
          </button>
        )}
        <span className="ml-auto text-xs text-muted">{cambiado ? "Hay cambios sin guardar" : "Sin cambios"}</span>
        <div className="w-full">
          <Resultado estado={estado} />
        </div>
      </div>
    </div>
  );
}
