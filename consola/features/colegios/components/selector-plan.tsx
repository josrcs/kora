"use client";

import { useState } from "react";
import { MODULOS, PLANES, planDeModulos, type ModuloId, type PlanId } from "@/lib/modulos";

/**
 * Plan del colegio: elegir un plan marca sus módulos; cambiar un módulo a mano
 * lo vuelve «Personalizado». Los módulos van en el formulario como `modulo`.
 */
export function SelectorPlan({ inicial }: { inicial: ModuloId[] }) {
  const [modulos, setModulos] = useState<Set<ModuloId>>(new Set(inicial));
  const plan = planDeModulos([...modulos]);
  const elegir = (p: PlanId) => p !== "PERSONALIZADO" && setModulos(new Set(PLANES[p].modulos));
  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-medium text-ink-soft">Plan</legend>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(PLANES) as PlanId[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => elegir(p)}
            aria-pressed={plan === p}
            disabled={p === "PERSONALIZADO"}
            className={`btn-kora rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              plan === p ? "border-petroleo bg-petroleo text-white" : "border-line-strong bg-surface text-ink-soft hover:border-cielo disabled:opacity-60"
            }`}
          >
            {PLANES[p].nombre}
            {p !== "PERSONALIZADO" && <span className="ml-1 font-normal opacity-75">{PLANES[p].modulos.length}</span>}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-muted">
        El núcleo siempre está: matrículas, personal, estructura del año, planilla, periodos, seguimiento, carga académica, consolidado, boletín y portal.
      </p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {MODULOS.map((m) => (
          <label key={m.id} className="flex items-start gap-2 rounded-lg border border-line px-2.5 py-2 hover:bg-canvas">
            <input
              type="checkbox"
              name="modulo"
              value={m.id}
              checked={modulos.has(m.id)}
              onChange={(e) =>
                setModulos((s) => {
                  const n = new Set(s);
                  if (e.target.checked) n.add(m.id);
                  else n.delete(m.id);
                  return n;
                })
              }
              className="mt-0.5 size-4 accent-brand"
            />
            <span>
              <span className="block text-[13px] font-medium">{m.nombre}</span>
              <span className="block text-[11px] leading-4 text-muted">{m.detalle}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
