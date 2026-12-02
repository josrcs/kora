import type { EstadoPlan } from "@/db/schema";

export const ESTADO_PLAN: Record<EstadoPlan, { texto: string; clase: string }> = {
  ASIGNADO: { texto: "Asignado", clase: "border-warn-line bg-warn-soft text-warn" },
  ENTREGADO: { texto: "Entregado, por calificar", clase: "border-cielo/40 bg-cielo-soft text-brand" },
  APROBADO: { texto: "Aprobado", clase: "border-ok-line bg-ok-soft text-ok" },
  NO_APROBADO: { texto: "No aprobado", clase: "border-bad-line bg-bad-soft text-bad" },
};

export function EstadoPlanChip({ estado }: { estado: EstadoPlan }) {
  const e = ESTADO_PLAN[estado];
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${e.clase}`}>{e.texto}</span>;
}
