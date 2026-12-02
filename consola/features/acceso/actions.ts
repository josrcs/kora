"use server";

import { redirect } from "next/navigation";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { operatorLoginAttempts, operators } from "@/db/schema";
import { hashPassword, problemaPassword, verificarPassword } from "@/lib/auth/password";
import { ipCliente } from "@/lib/http";
import { crearSesion, cerrarSesion, getOperador } from "@consola/lib/sesion";
import { registrar } from "@consola/lib/db";
import { verificarCodigo } from "@consola/lib/totp";

export type EstadoAcceso = { error: string | null };

const VENTANA = sql`now() - interval '15 minutes'`;
const MAX_POR_CUENTA = 5;
const MAX_POR_IP = 20;

async function fallos(campo: "email" | "ip", valor: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(operatorLoginAttempts)
    .where(
      and(
        campo === "email" ? eq(operatorLoginAttempts.email, valor) : sql`${operatorLoginAttempts.ip} = ${valor}::inet`,
        eq(operatorLoginAttempts.exitoso, false),
        gt(operatorLoginAttempts.createdAt, VENTANA),
      ),
    );
  return n;
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().max(160), clave: z.string().min(1).max(200) });

/** Paso 1: correo y contraseña. Mensaje genérico ante error; bloqueo de 15 minutos tras 5 fallos. */
export async function iniciarSesion(_prev: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const p = loginSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Escriba su correo y su contraseña." };
  const { email, clave } = p.data;
  const ip = await ipCliente();
  if ((await fallos("email", email)) >= MAX_POR_CUENTA || (ip && (await fallos("ip", ip)) >= MAX_POR_IP)) {
    return { error: "Demasiados intentos fallidos. Espere 15 minutos." };
  }
  const [op] = await db
    .select({
      id: operators.id,
      hash: operators.passwordHash,
      activo: operators.activo,
      sesionVersion: operators.sesionVersion,
      totpActivo: operators.totpActivo,
    })
    .from(operators)
    .where(eq(operators.email, email));
  // bcrypt corre igual aunque el correo no exista (no revela qué cuentas hay).
  const ok = (await verificarPassword(clave, op?.hash)) && !!op?.activo;
  await db.insert(operatorLoginAttempts).values({ email, ip, exitoso: ok });
  if (!ok || !op) return { error: "Correo o contraseña incorrectos." };
  await crearSesion(op, "clave");
  redirect(op.totpActivo ? "/verificar" : "/configurar-2fa");
}

const codigoSchema = z.object({ codigo: z.string().trim().max(10) });

/** Paso 2: código de 6 dígitos de la aplicación de autenticación. */
export async function verificarSegundoFactor(_prev: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const op = await getOperador();
  if (!op || op.etapa !== "clave" || !op.totpActivo) redirect("/login");
  const marca = `${op.email}#2fa`;
  if ((await fallos("email", marca)) >= MAX_POR_CUENTA) {
    await cerrarSesion();
    return { error: "Demasiados códigos incorrectos. Vuelva a ingresar en 15 minutos." };
  }
  const p = codigoSchema.safeParse(Object.fromEntries(formData));
  const [fila] = await db
    .select({ secreto: operators.totpSecreto, ultimo: operators.totpUltimoPaso, sv: operators.sesionVersion })
    .from(operators)
    .where(eq(operators.id, op.id));
  const paso = p.success && fila?.secreto ? verificarCodigo(fila.secreto, p.data.codigo, fila.ultimo) : null;
  await db.insert(operatorLoginAttempts).values({ email: marca, ip: await ipCliente(), exitoso: paso !== null });
  if (paso === null) return { error: "Código incorrecto o vencido. Use el código que muestra ahora la aplicación." };
  await db.update(operators).set({ totpUltimoPaso: paso, ultimoAccesoAt: new Date() }).where(eq(operators.id, op.id));
  await crearSesion({ id: op.id, sesionVersion: fila.sv }, "lista");
  await registrar(op.id, "INGRESO", null);
  redirect(op.debeCambiarPassword ? "/cambiar-clave" : "/");
}

/** Primer ingreso: confirma que la aplicación de autenticación quedó configurada. */
export async function activarSegundoFactor(_prev: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const op = await getOperador();
  if (!op || op.etapa !== "clave" || op.totpActivo) redirect("/login");
  const p = codigoSchema.safeParse(Object.fromEntries(formData));
  const [fila] = await db.select({ secreto: operators.totpSecreto, sv: operators.sesionVersion }).from(operators).where(eq(operators.id, op.id));
  const paso = p.success && fila?.secreto ? verificarCodigo(fila.secreto, p.data.codigo, null) : null;
  if (paso === null) return { error: "El código no coincide. Revise que agregó la clave correcta en la aplicación y escriba el código actual." };
  await db.update(operators).set({ totpActivo: true, totpUltimoPaso: paso, ultimoAccesoAt: new Date() }).where(eq(operators.id, op.id));
  await crearSesion({ id: op.id, sesionVersion: fila.sv }, "lista");
  await registrar(op.id, "ACTIVAR_DOBLE_FACTOR", null);
  redirect(op.debeCambiarPassword ? "/cambiar-clave" : "/");
}

const claveSchema = z.object({ nueva: z.string().max(200), confirmar: z.string().max(200) });

export async function cambiarClave(_prev: EstadoAcceso, formData: FormData): Promise<EstadoAcceso> {
  const op = await getOperador();
  if (!op || op.etapa !== "lista") redirect("/login");
  const p = claveSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Datos inválidos." };
  if (p.data.nueva !== p.data.confirmar) return { error: "Las dos contraseñas no coinciden." };
  if (p.data.nueva.length < 12) return { error: "En la consola la contraseña debe tener al menos 12 caracteres." };
  const problema = problemaPassword(p.data.nueva, op.email.split("@")[0]);
  if (problema) return { error: problema };
  const [actual] = await db.select({ hash: operators.passwordHash }).from(operators).where(eq(operators.id, op.id));
  if (await verificarPassword(p.data.nueva, actual?.hash)) return { error: "La nueva contraseña debe ser distinta de la actual." };
  const [u] = await db
    .update(operators)
    .set({ passwordHash: await hashPassword(p.data.nueva), debeCambiarPassword: false, sesionVersion: sql`${operators.sesionVersion} + 1` })
    .where(eq(operators.id, op.id))
    .returning({ sv: operators.sesionVersion });
  // La versión nueva cierra las demás sesiones abiertas; esta continúa.
  await crearSesion({ id: op.id, sesionVersion: u.sv }, "lista");
  await registrar(op.id, "CAMBIAR_CLAVE", null);
  redirect("/");
}
