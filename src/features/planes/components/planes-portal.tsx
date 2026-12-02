import { diasEntre, fechaCorta, hoyISO, relativoDias } from "@/lib/fechas";
import type { PlanPortal } from "../server";
import { EstadoPlanChip } from "./estado-plan";

/** Planes de mejoramiento del estudiante, los pendientes primero (portal de estudiante y acudiente). */
export function PlanesPortal({ planes }: { planes: PlanPortal[] }) {
  if (planes.length === 0) {
    return <p className="max-w-xl rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-ok">No hay planes de mejoramiento este año.</p>;
  }
  const hoy = hoyISO();
  const pendientes = planes.filter((p) => p.estado === "ASIGNADO" || p.estado === "ENTREGADO");
  const cerrados = planes.filter((p) => p.estado === "APROBADO" || p.estado === "NO_APROBADO");
  const Tarjeta = ({ p }: { p: PlanPortal }) => {
    const dias = diasEntre(hoy, p.fechaEntrega);
    return (
      <li className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-semibold">{p.asignatura}</h3>
          <span className="text-xs text-muted">
            {p.periodo} · {p.docente}
          </span>
          <span className="ml-auto">
            <EstadoPlanChip estado={p.estado} />
          </span>
        </div>
        <p className="mt-2 text-[13px] leading-5 whitespace-pre-line">{p.actividades}</p>
        <p
          className={`mt-2 text-xs ${p.estado === "ASIGNADO" && dias < 0 ? "font-semibold text-bad" : p.estado === "ASIGNADO" && dias <= 3 ? "font-semibold text-warn" : "text-muted"}`}
        >
          Entrega: {fechaCorta(p.fechaEntrega, true)}
          {p.estado === "ASIGNADO" && ` · ${dias < 0 ? `venció ${relativoDias(dias)}` : relativoDias(dias)}`}
        </p>
        {p.observacion && <p className="mt-1.5 rounded-lg bg-canvas px-3 py-1.5 text-xs text-ink-soft">Docente: {p.observacion}</p>}
      </li>
    );
  };
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {pendientes.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-soft">Pendientes ({pendientes.length})</h2>
          <ul className="space-y-2">
            {pendientes.map((p) => (
              <Tarjeta key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}
      {cerrados.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-soft">Calificados</h2>
          <ul className="space-y-2">
            {cerrados.map((p) => (
              <Tarjeta key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}
      <p className="text-[11px] text-muted">
        Si el plan se aprueba, el docente registra la nota de recuperación (máximo la nota aprobatoria) y el boletín la muestra en lugar de la nota perdida.
      </p>
    </div>
  );
}
