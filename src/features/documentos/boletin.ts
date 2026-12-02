import { z } from "zod";

/**
 * Diseño del boletín que coordinación ajusta a su gusto. Los valores por
 * defecto reproducen EXACTAMENTE la plantilla original de Kora: un colegio
 * que nunca entra a «Diseño del boletín» sigue viendo el mismo documento.
 * Puro (sin "server-only"): lo usan el formulario, el PDF y la vista web.
 */
export const SECCIONES_BOLETIN = [
  { id: "docente", texto: "Nombre del docente bajo cada asignatura" },
  { id: "logros", texto: "Logros del periodo" },
  { id: "observaciones", texto: "Observaciones del docente" },
  { id: "intensidad", texto: "Intensidad horaria (IH)" },
  { id: "periodosAnteriores", texto: "Notas de los periodos anteriores" },
  { id: "fallas", texto: "Fallas por asignatura" },
  { id: "acumulado", texto: "Acumulado del año" },
  { id: "resumen", texto: "Resumen del periodo (promedio, asignaturas en bajo, fallas)" },
  { id: "convivencia", texto: "Nota de convivencia" },
  { id: "escala", texto: "Escala de valoración" },
] as const;
export type SeccionBoletin = (typeof SECCIONES_BOLETIN)[number]["id"];

export const PAPELES = { LETTER: "Carta", LEGAL: "Oficio", A4: "A4" } as const;

/** Datos que se pueden poner en el nombre de una firma. */
export const MARCADORES_FIRMA = ["{{director}}", "{{rector}}", "{{coordinador}}"] as const;

const firma = z.object({
  cargo: z.string().trim().min(2, "Escriba el cargo de cada firma.").max(60, "Cargo: máximo 60 caracteres."),
  nombre: z.string().trim().max(80, "Nombre: máximo 80 caracteres."),
});

export const disenoBoletinSchema = z.object({
  titulo: z.string().trim().min(2, "El título debe tener al menos 2 caracteres.").max(40, "Título: máximo 40 caracteres."),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido."),
  papel: z.enum(["LETTER", "LEGAL", "A4"]),
  /** Usar el logo que subió el colegio (si no hay, el sello con las iniciales). */
  usarLogo: z.boolean(),
  mostrar: z.object(Object.fromEntries(SECCIONES_BOLETIN.map((s) => [s.id, z.boolean()])) as Record<SeccionBoletin, z.ZodBoolean>),
  firmas: z.array(firma).max(3, "Máximo 3 firmas."),
  /** Texto libre al final (mensaje a las familias, horarios de atención…). */
  mensaje: z.string().trim().max(800, "Mensaje: máximo 800 caracteres."),
});
export type DisenoBoletin = z.infer<typeof disenoBoletinSchema>;

export const DISENO_BOLETIN_KORA: DisenoBoletin = {
  titulo: "INFORME ACADÉMICO",
  color: "#1e3a8a",
  papel: "LETTER",
  usarLogo: true,
  mostrar: Object.fromEntries(SECCIONES_BOLETIN.map((s) => [s.id, true])) as Record<SeccionBoletin, boolean>,
  firmas: [
    { cargo: "Director(a) de grupo", nombre: "{{director}}" },
    { cargo: "Rector(a)", nombre: "" },
  ],
  mensaje: "",
};

/** Lo guardado en la base, completado con los valores de Kora (tolera configuraciones viejas o incompletas). */
export function disenoDesde(guardado: unknown): DisenoBoletin {
  const g = (guardado && typeof guardado === "object" ? guardado : {}) as Partial<DisenoBoletin>;
  const mezcla = { ...DISENO_BOLETIN_KORA, ...g, mostrar: { ...DISENO_BOLETIN_KORA.mostrar, ...(g.mostrar ?? {}) } };
  const p = disenoBoletinSchema.safeParse(mezcla);
  return p.success ? p.data : DISENO_BOLETIN_KORA;
}

/** Reemplaza {{director}}, {{rector}} y {{coordinador}} en el nombre de una firma. */
export function nombreFirma(plantilla: string, nombres: { director: string | null; rector: string | null; coordinador: string | null }): string {
  return plantilla
    .replace(/\{\{\s*director\s*\}\}/gi, nombres.director ?? "")
    .replace(/\{\{\s*rector\s*\}\}/gi, nombres.rector ?? "")
    .replace(/\{\{\s*coordinador\s*\}\}/gi, nombres.coordinador ?? "")
    .trim();
}
