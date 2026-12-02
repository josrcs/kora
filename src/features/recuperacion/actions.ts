"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { passwordResets, users } from "@/db/schema";
import { enlaceVigente, hashToken, institucionActiva } from "./server";
import { hashPassword, problemaPassword } from "@/lib/auth/password";
import { ipCliente } from "@/lib/http";
import { appUrl, encolarCorreos, programarEnvio } from "@/lib/correo";
import { normalizarDocumento } from "@/features/ingreso/server/login";

export type EstadoRecuperacion = { ok: boolean; error: string | null };

const VIGENCIA_MIN = 30;
const MAX_POR_CUENTA_HORA = 3;
const MAX_POR_IP_HORA = 10;
/** Siempre la misma respuesta, exista o no la cuenta: no revela quién tiene cuenta ni su correo. */
const RESPUESTA = { ok: true, error: null } as const;



const solicitudSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,60}$/, "Seleccione su institución."),
  documento: z.string().trim().min(4, "Digite su número de documento.").max(30),
});

/** Envía al correo registrado un enlace de un solo uso para restablecer la contraseña. */
export async function solicitarRecuperacion(_prev: EstadoRecuperacion, formData: FormData): Promise<EstadoRecuperacion> {
  const p = solicitudSchema.safeParse({ slug: formData.get("slug"), documento: formData.get("documento") });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const inst = await institucionActiva(p.data.slug);
  if (!inst) return { ok: false, error: "Seleccione su institución." };
  const ip = await ipCliente();
  const documento = normalizarDocumento(p.data.documento);

  const enviar = await withTenant({ institutionId: inst.id, userId: "" }, async (tx) => {
    const [u] = await tx
      .select({ id: users.id, nombres: users.nombres, email: users.email, activo: users.activo })
      .from(users)
      .where(and(eq(users.institutionId, inst.id), eq(users.documentoIdentidad, documento)));
    if (!u || !u.activo || !u.email) return false;

    const hace1h = sql`now() - interval '1 hour'`;
    const [{ porCuenta }] = await tx
      .select({ porCuenta: sql<number>`count(*)::int` })
      .from(passwordResets)
      .where(and(eq(passwordResets.userId, u.id), gt(passwordResets.createdAt, hace1h)));
    if (porCuenta >= MAX_POR_CUENTA_HORA) return false;
    if (ip) {
      const [{ porIp }] = await tx
        .select({ porIp: sql<number>`count(*)::int` })
        .from(passwordResets)
        .where(and(sql`${passwordResets.ip} = ${ip}::inet`, gt(passwordResets.createdAt, hace1h)));
      if (porIp >= MAX_POR_IP_HORA) return false;
    }

    const token = randomBytes(32).toString("base64url");
    await tx.insert(passwordResets).values({
      institutionId: inst.id,
      userId: u.id,
      tokenHash: hashToken(token),
      expiraAt: sql`now() + make_interval(mins => ${VIGENCIA_MIN})`,
      ip,
    });
    const enlace = `${appUrl()}/restablecer-clave?c=${encodeURIComponent(inst.slug)}&t=${token}`;
    await encolarCorreos(tx, [
      {
        institutionId: inst.id,
        userId: u.id,
        para: u.email,
        tipo: "RECUPERAR_CLAVE",
        asunto: "Restablecer su contraseña de Kora",
        texto: `Hola, ${u.nombres}:\n\nRecibimos una solicitud para restablecer su contraseña de Kora en ${inst.nombre}.\n\nAbra este enlace para crear una nueva (sirve una sola vez y vence en ${VIGENCIA_MIN} minutos):\n${enlace}\n\nSi usted no lo pidió, ignore este mensaje: su contraseña no cambia.`,
      },
    ]);
    return true;
  });
  if (enviar) programarEnvio(inst.id);
  return RESPUESTA;
}


const nuevaSchema = z.object({
  c: z.string().max(60),
  t: z.string().max(80),
  nueva: z.string().max(200),
  confirmacion: z.string().max(200),
});

/** Fija la nueva contraseña con un enlace vigente; lo invalida y cierra las sesiones abiertas. */
export async function restablecerConEnlace(_prev: EstadoRecuperacion, formData: FormData): Promise<EstadoRecuperacion> {
  const p = nuevaSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) return { ok: false, error: "Solicitud inválida." };
  const enlace = await enlaceVigente(p.data.c, p.data.t);
  if (!enlace) return { ok: false, error: "El enlace venció o ya se usó. Solicite uno nuevo." };
  const problema = problemaPassword(p.data.nueva, enlace.documento);
  if (problema) return { ok: false, error: problema };
  if (p.data.nueva !== p.data.confirmacion) return { ok: false, error: "La confirmación no coincide con la nueva contraseña." };

  const hash = await hashPassword(p.data.nueva);
  await withTenant({ institutionId: enlace.institutionId, userId: enlace.userId }, async (tx) => {
    const usados = await tx
      .update(passwordResets)
      .set({ usadoAt: sql`now()` })
      .where(and(eq(passwordResets.userId, enlace.userId), isNull(passwordResets.usadoAt)))
      .returning({ id: passwordResets.id });
    if (!usados.some((u) => u.id === enlace.id)) throw new Error("Enlace ya usado");
    await tx
      .update(users)
      .set({ passwordHash: hash, debeCambiarPassword: false, sesionVersion: sql`${users.sesionVersion} + 1` })
      .where(and(eq(users.id, enlace.userId), eq(users.institutionId, enlace.institutionId)));
  });
  redirect(`/login?colegio=${encodeURIComponent(p.data.c)}&clave=restablecida`);
}
