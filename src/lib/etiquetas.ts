/**
 * Valores fijos del dominio y sus etiquetas en pantalla y en documentos.
 * Fuente única: cualquier lista de jornadas, tipos de documento, tipos de
 * anotación o situaciones (Ley 1620) se toma de aquí. Puro: sirve en cliente y servidor.
 */

/* Jornadas escolares (enum `jornada` de la base). */
export const JORNADAS = ["MANANA", "TARDE", "NOCHE", "UNICA", "FIN_DE_SEMANA"] as const;
export type Jornada = (typeof JORNADAS)[number];
export const JORNADA_LABEL: Record<Jornada, string> = {
  MANANA: "Mañana",
  TARDE: "Tarde",
  NOCHE: "Noche",
  UNICA: "Única",
  FIN_DE_SEMANA: "Fin de semana",
};

/* Tipos de documento de identidad (enum `tipo_documento` de la base). */
export const TIPOS_DOCUMENTO = ["RC", "TI", "CC", "CE", "NUIP", "PPT", "PA"] as const;
/** Abreviatura usual en boletines y certificados: "T.I.", "C.C."… */
export const TIPO_DOCUMENTO: Record<string, string> = {
  RC: "R.C.",
  TI: "T.I.",
  CC: "C.C.",
  CE: "C.E.",
  NUIP: "NUIP",
  PPT: "PPT",
  PA: "Pasaporte",
};

/* Observador del estudiante (enums `tipo_anotacion` y `situacion_ley1620`). */
export const TIPO_ANOTACION: Record<string, string> = {
  ACADEMICA: "Académica",
  DISCIPLINARIA: "Disciplinaria",
  CONVIVENCIA: "Convivencia",
  FELICITACION: "Felicitación",
  COMPROMISO: "Compromiso",
};

export const SITUACION: Record<string, string> = {
  TIPO_I: "Situación tipo I",
  TIPO_II: "Situación tipo II",
  TIPO_III: "Situación tipo III",
};
