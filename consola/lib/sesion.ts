import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify, SignJWT } from "jose";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { operators, type RolOperador } from "@/db/schema";

/**
 * Sesión de la consola: cookie propia (nunca la de los colegios), firmada con
 * CONSOLA_SESSION_SECRET (distinto de SESSION_SECRET). Dos etapas:
 *   - "clave": contraseña correcta, falta el código de 6 dígitos (10 minutos).
 *   - "lista": doble factor completo (4 horas).
 * El operador se relee de la base en cada petición: desactivarlo o cambiar su
 * clave (sube sesion_version) cierra sus sesiones de inmediato.
 */
const COOKIE = "kora_consola";
type Etapa = "clave" | "lista";
const DURACION: Record<Etapa, number> = { clave: 10 * 60, lista: 4 * 3600 };

export type Operador = {
  id: string;
  nombre: string;
  email: string;
  rol: RolOperador;
  etapa: Etapa;
  totpActivo: boolean;
  debeCambiarPassword: boolean;
};

function secreto() {
  const s = process.env.CONSOLA_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("CONSOLA_SESSION_SECRET debe tener al menos 32 caracteres");
  if (s === process.env.SESSION_SECRET) throw new Error("CONSOLA_SESSION_SECRET debe ser distinto de SESSION_SECRET");
  return new TextEncoder().encode(s);
}

export async function crearSesion(op: { id: string; sesionVersion: number }, etapa: Etapa) {
  const token = await new SignJWT({ sv: op.sesionVersion, et: etapa, aud: "consola" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(op.id)
    .setIssuedAt()
    .setExpirationTime(`${DURACION[etapa]}s`)
    .sign(secreto());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: DURACION[etapa],
  });
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE);
}

export const getOperador = cache(async (): Promise<Operador | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secreto(), { algorithms: ["HS256"] }));
  } catch {
    return null;
  }
  if (typeof payload.sub !== "string" || typeof payload.sv !== "number" || (payload.et !== "clave" && payload.et !== "lista") || payload.aud !== "consola")
    return null;
  const [op] = await db
    .select({
      id: operators.id,
      nombre: operators.nombre,
      email: operators.email,
      rol: operators.rol,
      activo: operators.activo,
      sesionVersion: operators.sesionVersion,
      totpActivo: operators.totpActivo,
      debeCambiarPassword: operators.debeCambiarPassword,
    })
    .from(operators)
    .where(eq(operators.id, payload.sub));
  if (!op || !op.activo || op.sesionVersion !== payload.sv) return null;
  return {
    id: op.id,
    nombre: op.nombre,
    email: op.email,
    rol: op.rol,
    etapa: payload.et,
    totpActivo: op.totpActivo,
    debeCambiarPassword: op.debeCambiarPassword,
  };
});

/** Para páginas del panel: doble factor completo, clave definitiva y, si se pide, rol de dueño. */
export async function requireOperador({ soloDueno = false }: { soloDueno?: boolean } = {}): Promise<Operador> {
  const op = await getOperador();
  if (!op) redirect("/login");
  if (op.etapa !== "lista") redirect(op.totpActivo ? "/verificar" : "/configurar-2fa");
  if (op.debeCambiarPassword) redirect("/cambiar-clave");
  if (soloDueno && op.rol !== "DUENO") redirect("/");
  return op;
}

/** Para acciones: el operador con todo completo (o null). */
export async function operadorParaAccion({ soloDueno = false }: { soloDueno?: boolean } = {}): Promise<Operador | null> {
  const op = await getOperador();
  if (!op || op.etapa !== "lista" || op.debeCambiarPassword) return null;
  if (soloDueno && op.rol !== "DUENO") return null;
  return op;
}
