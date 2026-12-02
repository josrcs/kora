/**
 * Módulos de Kora que se contratan por colegio, y los planes que los agrupan.
 * Puro (sin "server-only"): lo usan la plataforma, la consola y las pruebas.
 *
 * El NÚCLEO no se puede quitar: matrículas, personal, estructura del año,
 * planilla, periodos, seguimiento, carga académica, consolidado, boletín y portal.
 */
export const MODULOS = [
  { id: "asistencia", nombre: "Asistencia diaria y ausentes", detalle: "Lista por clase, fallas automáticas en la planilla y reporte de ausentes del día." },
  { id: "convivencia", nombre: "Convivencia", detalle: "Observador del estudiante, procesos disciplinarios y nota de convivencia." },
  { id: "avisos", nombre: "Avisos y comunicados", detalle: "Comunicados por grado o curso con acuse de lectura." },
  { id: "correo", nombre: "Correos a las familias", detalle: "Aviso por correo del boletín, inasistencias, anotaciones y planes." },
  { id: "corte", nombre: "Corte preventivo", detalle: "Foto de notas a mitad de periodo e informe preventivo para las familias." },
  { id: "planes", nombre: "Planes de mejoramiento", detalle: "Actividades de recuperación con fecha de entrega, visibles en el portal." },
  { id: "comision", nombre: "Comisión y promoción", detalle: "Comisión de evaluación (Decreto 1290) y promoción masiva al año siguiente." },
  { id: "certificados", nombre: "Certificados y constancias", detalle: "PDF con consecutivo y verificación en línea." },
  { id: "exportaciones", nombre: "Exportar a SIMAT y Excel", detalle: "Cruce con el SIMAT, matrículas y consolidados en Excel." },
  { id: "rectoria", nombre: "Panel de rectoría", detalle: "Resultados por curso para rectoría." },
  { id: "sin_conexion", nombre: "Planilla sin conexión", detalle: "Calificar sin señal y sincronizar al volver la conexión." },
  { id: "documentos", nombre: "Diseño de boletín y certificados", detalle: "Boletín a gusto del colegio, plantillas de certificados y hoja membreteada." },
] as const;

export type ModuloId = (typeof MODULOS)[number]["id"];
export const IDS_MODULOS = MODULOS.map((m) => m.id) as ModuloId[];

export const PLANES = {
  ESENCIAL: { nombre: "Esencial", modulos: ["avisos", "correo"] as ModuloId[] },
  ESTANDAR: { nombre: "Estándar", modulos: ["asistencia", "convivencia", "avisos", "correo", "corte", "comision", "certificados", "rectoria"] as ModuloId[] },
  COMPLETO: { nombre: "Completo", modulos: IDS_MODULOS },
  PERSONALIZADO: { nombre: "Personalizado", modulos: [] as ModuloId[] },
} as const;
export type PlanId = keyof typeof PLANES;

export const NOMBRE_MODULO = Object.fromEntries(MODULOS.map((m) => [m.id, m.nombre])) as Record<ModuloId, string>;

/** Deja solo módulos conocidos, sin repetir, en el orden del catálogo. */
export function normalizarModulos(lista: readonly string[]): ModuloId[] {
  const set = new Set(lista);
  return IDS_MODULOS.filter((m) => set.has(m));
}

/** El plan que corresponde a una selección: si coincide con un plan, ese; si no, PERSONALIZADO. */
export function planDeModulos(modulos: readonly string[]): PlanId {
  const sel = normalizarModulos(modulos).join(",");
  for (const p of ["ESENCIAL", "ESTANDAR", "COMPLETO"] as const) {
    if (normalizarModulos(PLANES[p].modulos).join(",") === sel) return p;
  }
  return "PERSONALIZADO";
}
