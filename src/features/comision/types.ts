import type { DecisionPromocion } from "@/db/schema";

export const DECISIONES: DecisionPromocion[] = ["PROMOVIDO", "PROMOVIDO_CON_PLAN", "NO_PROMOVIDO"];

export const DECISION_LABEL: Record<DecisionPromocion, string> = {
  PROMOVIDO: "Promovido",
  PROMOVIDO_CON_PLAN: "Promovido con plan de apoyo",
  NO_PROMOVIDO: "No promovido",
};

export const DECISION_ESTILO: Record<DecisionPromocion, string> = {
  PROMOVIDO: "border-ok-line bg-ok-soft text-ok",
  PROMOVIDO_CON_PLAN: "border-warn-line bg-warn-soft text-warn",
  NO_PROMOVIDO: "border-bad-line bg-bad-soft text-bad",
};

export type ResultadoEstudiante = {
  enrollmentId: string;
  nombre: string;
  documento: string;
  grupo: string;
  promedio: number | null;
  /** Asignaturas con acumulado anual por debajo de la nota aprobatoria. */
  perdidas: { asignatura: string; nota: number }[];
  sinNota: number;
  sugerencia: DecisionPromocion;
  decision: DecisionPromocion | null;
  observacion: string | null;
};

/** Sugerencia según el SIEE: 0 perdidas → promovido; hasta el máximo → con plan de apoyo; más → no promovido. */
export function sugerirDecision(perdidas: number, maxPerdidas: number): DecisionPromocion {
  if (perdidas === 0) return "PROMOVIDO";
  return perdidas <= maxPerdidas ? "PROMOVIDO_CON_PLAN" : "NO_PROMOVIDO";
}
