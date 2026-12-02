"use server";

import { refresh } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { operators } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { claveTemporal, registrar } from "@consola/lib/db";
import { operadorParaAccion } from "@consola/lib/sesion";
import type { Estado } from "@consola/components/ui";

const SOLO_DUENO: Estado = { error: "Solo el dueño de la consola gestiona operadores." };

const nuevoSchema = z.object({
  nombre: z.string().trim().min(3, "Nombre: mínimo 3 caracteres.").max(120),
  email: z
    .email("Correo inválido.")
    .max(160)
    .transform((v) => v.toLowerCase()),
  rol: z.enum(["DUENO", "INGENIERO"]),
});

/** Nuevo operador con clave temporal (se muestra una vez); en su primer ingreso configura el doble factor y cambia la clave. */
export async function crearOperador(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion({ soloDueno: true });
  if (!op) return SOLO_DUENO;
  const p = nuevoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: p.error.issues[0].message };
  const clave = claveTemporal();
  try {
    await db.insert(operators).values({ ...p.data, passwordHash: await hashPassword(clave), debeCambiarPassword: true });
  } catch (err) {
    if (errorPostgres(err)?.code === "23505") return { error: "Ya existe un operador con ese correo." };
    throw err;
  }
  await registrar(op.id, "CREAR_OPERADOR", null, { email: p.data.email, rol: p.data.rol });
  refresh();
  return { ok: true, error: null, mensaje: "Operador creado.", secretos: [{ etiqueta: `${p.data.nombre} (${p.data.email})`, valor: clave }] };
}

const idSchema = z.object({ id: z.uuid() });

async function objetivo(formData: FormData, yo: string) {
  const p = idSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: "Operador inválido." } as const;
  if (p.data.id === yo) return { error: "No puede hacer esto sobre su propia cuenta." } as const;
  const [o] = await db.select({ id: operators.id, email: operators.email }).from(operators).where(eq(operators.id, p.data.id));
  return o ? ({ o } as const) : ({ error: "El operador no existe." } as const);
}

export async function cambiarEstadoOperador(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion({ soloDueno: true });
  if (!op) return SOLO_DUENO;
  const t = await objetivo(formData, op.id);
  if ("error" in t) return { error: t.error ?? null };
  const activo = formData.get("activo") === "si";
  await db
    .update(operators)
    .set({ activo, sesionVersion: sql`${operators.sesionVersion} + 1` })
    .where(eq(operators.id, t.o.id));
  await registrar(op.id, activo ? "ACTIVAR_OPERADOR" : "DESACTIVAR_OPERADOR", null, { email: t.o.email });
  refresh();
  return { ok: true, error: null, mensaje: activo ? "Operador activado." : "Operador desactivado: sus sesiones se cerraron." };
}

/** Perdió el celular: nueva clave temporal y doble factor por configurar de nuevo. */
export async function reiniciarAcceso(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion({ soloDueno: true });
  if (!op) return SOLO_DUENO;
  const t = await objetivo(formData, op.id);
  if ("error" in t) return { error: t.error ?? null };
  const clave = claveTemporal();
  await db
    .update(operators)
    .set({
      passwordHash: await hashPassword(clave),
      debeCambiarPassword: true,
      totpSecreto: null,
      totpActivo: false,
      totpUltimoPaso: null,
      sesionVersion: sql`${operators.sesionVersion} + 1`,
    })
    .where(eq(operators.id, t.o.id));
  await registrar(op.id, "REINICIAR_ACCESO_OPERADOR", null, { email: t.o.email });
  refresh();
  return {
    ok: true,
    error: null,
    mensaje: "Acceso reiniciado: deberá configurar de nuevo el doble factor.",
    secretos: [{ etiqueta: t.o.email, valor: clave }],
  };
}
