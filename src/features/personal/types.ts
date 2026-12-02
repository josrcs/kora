import type { Rol } from "@/db/schema";

export const ROLES_PERSONAL = ["ADMIN", "RECTOR", "COORDINATOR", "TEACHER"] as const satisfies readonly Rol[];
export type RolPersonal = (typeof ROLES_PERSONAL)[number];

export const ROL_PERSONAL_LABEL: Record<RolPersonal, string> = {
  ADMIN: "Secretaría",
  RECTOR: "Rectoría",
  COORDINATOR: "Coordinación",
  TEACHER: "Docente",
};

export type Miembro = {
  id: string;
  tipoDocumento: string;
  documento: string;
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  rol: RolPersonal;
  activo: boolean;
  debeCambiarPassword: boolean;
  ultimoAcceso: Date | null;
  /** Asignaturas (año activo) y grupos que dirige. */
  asignaciones: number;
  direccion: string | null;
};
