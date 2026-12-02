import { z } from "zod";

/**
 * Plantillas de certificados. Puro (sin "server-only"): lo usan el editor,
 * la acción de expedir, el PDF y las pruebas.
 *
 * El texto admite **negrita** y datos automáticos entre llaves: {{estudiante}}.
 * Las dos plantillas de Kora reproducen el texto original y no se editan: se
 * duplican para crear una propia.
 */
export const MARCADORES = [
  { id: "estudiante", texto: "Nombre del estudiante" },
  { id: "documento", texto: "Tipo y número de documento (T.I. No. 1.045…)" },
  { id: "grado", texto: "Grado (9°)" },
  { id: "curso", texto: "Curso (9-A)" },
  { id: "jornada", texto: "Jornada" },
  { id: "anio", texto: "Año lectivo de la matrícula" },
  { id: "fecha_matricula", texto: "Fecha de matrícula" },
  { id: "colegio", texto: "Nombre del colegio" },
  { id: "dane", texto: "Código DANE" },
  { id: "municipio", texto: "Municipio" },
  { id: "departamento", texto: "Departamento" },
  { id: "fecha_expedicion", texto: "«a los 15 días del mes de marzo de 2026»" },
  { id: "destino_frase", texto: "«a quien interese» o «con destino a …»" },
  { id: "destino", texto: "Solo el destino que se escribe al expedir" },
  { id: "rector", texto: "Nombre de rectoría" },
  { id: "coordinador", texto: "Nombre de coordinación" },
  { id: "emisor", texto: "Quien expide el documento" },
  { id: "cargo_emisor", texto: "Cargo de quien expide" },
  { id: "cursa_o_curso", texto: "«cursa» (año en curso) o «cursó»" },
  { id: "alcance_valoraciones", texto: "«finales» o «acumuladas a la fecha (…)»" },
  { id: "nota_retiro", texto: "«, hasta su retiro el …» si el estudiante se retiró" },
] as const;
export type Marcador = (typeof MARCADORES)[number]["id"];

const IDS = new Set<string>(MARCADORES.map((m) => m.id));
const RE = /\{\{\s*([a-z_]+)\s*\}\}/gi;

const texto = (campo: string, max: number, min = 0) =>
  z
    .string()
    .trim()
    .min(min, `${campo}: escriba al menos ${min} caracteres.`)
    .max(max, `${campo}: máximo ${max} caracteres.`)
    .superRefine((t, ctx) => {
      const d = marcadoresDesconocidos(t);
      if (d.length) ctx.addIssue({ code: "custom", message: `${campo}: el dato {{${d[0]}}} no existe. Use uno de la lista.` });
    });

export const contenidoSchema = z.object({
  titulo: texto("Título", 80, 3),
  encabezado: texto("Encabezado", 600),
  verbo: texto("Palabra central", 40),
  cuerpo: texto("Cuerpo", 4000, 10),
  cierre: texto("Cierre", 800),
  firmas: z.array(z.object({ cargo: texto("Cargo de la firma", 60, 2), nombre: texto("Nombre de la firma", 80) })).max(3, "Máximo 3 firmas."),
  /** Usar la hoja membreteada del colegio como fondo (en vez del encabezado de Kora). */
  usarMembrete: z.boolean(),
  /** Espacio libre (en puntos) para el encabezado y el pie de la hoja membreteada. */
  margenSuperior: z.number().int().min(30, "Margen superior: mínimo 30.").max(320, "Margen superior: máximo 320."),
  margenInferior: z.number().int().min(30, "Margen inferior: mínimo 30.").max(260, "Margen inferior: máximo 260."),
});
export type ContenidoPlantilla = z.infer<typeof contenidoSchema>;

export const BASES = {
  CONSTANCIA: "Solo texto (constancia, buena conducta, paz y salvo…)",
  CERTIFICADO_NOTAS: "Texto con la tabla de valoraciones del año",
} as const;

export type PlantillaCompleta = {
  id: string;
  nombre: string;
  base: "CONSTANCIA" | "CERTIFICADO_NOTAS";
  /** Exige matrícula vigente del año activo. */
  soloVigentes: boolean;
  contenido: ContenidoPlantilla;
  propia: boolean;
  activo: boolean;
};

const ENCABEZADO = "El(la) suscrito(a) rector(a) de la **{{colegio}}**, con código DANE {{dane}}, en uso de sus facultades legales,";
const CIERRE = "La presente se expide {{destino_frase}}, en {{municipio}} ({{departamento}}), {{fecha_expedicion}}.";
const FIRMAS = [
  { cargo: "Rector(a)", nombre: "{{rector}}" },
  { cargo: "{{cargo_emisor}}", nombre: "{{emisor}}" },
];

/** Las plantillas originales de Kora (no se editan; se duplican). */
export const PLANTILLAS_KORA: PlantillaCompleta[] = [
  {
    id: "kora-constancia",
    nombre: "Constancia de estudio (Kora)",
    base: "CONSTANCIA",
    soloVigentes: true,
    propia: false,
    activo: true,
    contenido: {
      titulo: "CONSTANCIA DE ESTUDIO",
      encabezado: ENCABEZADO,
      verbo: "HACE CONSTAR",
      cuerpo:
        "Que **{{estudiante}}**, identificado(a) con {{documento}}, se encuentra matriculado(a) en esta institución en el grado **{{grado}}** (curso {{curso}}), jornada {{jornada}}, del año lectivo {{anio}}, y asiste regularmente a clases.",
      cierre: CIERRE,
      firmas: FIRMAS,
      usarMembrete: false,
      margenSuperior: 150,
      margenInferior: 110,
    },
  },
  {
    id: "kora-certificado",
    nombre: "Certificado de estudios (Kora)",
    base: "CERTIFICADO_NOTAS",
    soloVigentes: false,
    propia: false,
    activo: true,
    contenido: {
      titulo: "CERTIFICADO DE ESTUDIOS",
      encabezado: ENCABEZADO,
      verbo: "CERTIFICA",
      cuerpo:
        "Que **{{estudiante}}**, identificado(a) con {{documento}}, {{cursa_o_curso}} en esta institución el grado **{{grado}}** (curso {{curso}}, jornada {{jornada}}) del año lectivo {{anio}}{{nota_retiro}}, con las siguientes valoraciones {{alcance_valoraciones}}:",
      cierre: CIERRE,
      firmas: FIRMAS,
      usarMembrete: false,
      margenSuperior: 150,
      margenInferior: 110,
    },
  },
];

/** Plantilla de Kora para un certificado expedido antes de las plantillas (sin copia guardada). */
export const plantillaKoraDe = (tipo: "CONSTANCIA" | "CERTIFICADO_NOTAS") => PLANTILLAS_KORA.find((p) => p.base === tipo)!;

export function marcadoresDesconocidos(t: string): string[] {
  return [...t.matchAll(RE)].map((m) => m[1].toLowerCase()).filter((m) => !IDS.has(m));
}

/** Reemplaza los datos automáticos. Los que no tienen valor quedan vacíos. */
export function rellenar(t: string, valores: Partial<Record<Marcador, string | null>>): string {
  return t.replace(RE, (_, id: string) => valores[id.toLowerCase() as Marcador] ?? "");
}

/** "Que **Ana** cursó" → [{t: "Que "}, {t: "Ana", b: true}, {t: " cursó"}] */
export function segmentos(t: string): { t: string; b: boolean }[] {
  return t
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((p) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? { t: p.slice(2, -2), b: true } : { t: p, b: false }));
}
