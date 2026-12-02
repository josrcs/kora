import "server-only";
import { after } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import nodemailer, { type Transporter } from "nodemailer";
import { withTenant, type Tx } from "@/db/client";
import { emailOutbox } from "@/db/schema";
import { esDemo } from "@/lib/demo";

/**
 * Correo saliente de Kora.
 *
 * Todo correo se guarda primero en `email_outbox` (constancia de qué se envió y
 * cuándo) y después de responder al usuario se envía por SMTP. Sin SMTP
 * configurado (desarrollo), queda con estado SIN_SMTP y se puede leer en /dev/correos.
 *
 * Variables: SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS, SMTP_FROM
 * ("Kora <no-responder@colegio.edu.co>") y SMTP_SECURE=1 para el puerto 465.
 */

/**
 * URL pública de Kora para los enlaces de los correos. Se toma SIEMPRE de la
 * configuración, nunca del encabezado Host de la petición: si no, un atacante
 * podría pedir un restablecimiento de clave con un Host falso y el enlace del
 * correo apuntaría a su sitio.
 */
export function appUrl(): string {
  const url = process.env.APP_URL?.replace(/\/+$/, "");
  if (url && /^https?:\/\/[^\s/]+/.test(url)) return url;
  if (process.env.NODE_ENV === "production") throw new Error("Falta APP_URL (URL pública de Kora) para los enlaces de los correos.");
  return "http://localhost:3100";
}

const limpiarLinea = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const emailValido = (s: string) => /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/.test(s);

export type Correo = { institutionId: string; userId?: string | null; para: string; asunto: string; texto: string; tipo: string };

/** Guarda correos en la bandeja de salida (en la misma transacción del cambio que los origina). */
export async function encolarCorreos(tx: Tx, correos: Correo[]) {
  const validos = correos.filter((c) => emailValido(c.para));
  if (!validos.length) return 0;
  for (let i = 0; i < validos.length; i += 500) {
    await tx.insert(emailOutbox).values(
      validos.slice(i, i + 500).map((c) => ({
        institutionId: c.institutionId,
        userId: c.userId ?? null,
        para: c.para.toLowerCase().slice(0, 160),
        asunto: limpiarLinea(c.asunto).slice(0, 200),
        texto: `${c.texto.trim()}\n\n—\nKora · Plataforma de gestión académica\nEste es un mensaje automático; por favor no lo responda.`,
        tipo: c.tipo,
      })),
    );
  }
  return validos.length;
}

let transporte: Transporter | null | undefined;
function smtp(): Transporter | null {
  if (transporte !== undefined) return transporte;
  const host = process.env.SMTP_HOST;
  // En la demostración pública nunca sale un correo: las direcciones son ficticias.
  if (!host || esDemo()) return (transporte = null);
  transporte = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "1",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    // Kora solo envía texto: se prohíbe que un mensaje lea archivos o URL del servidor.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return transporte;
}

const LOTE = 200;
/** Tiempo máximo de un despacho; lo que falte sale en el siguiente (cada nuevo correo vuelve a disparar el despacho). */
const PRESUPUESTO_MS = 50_000;

/** Envía los pendientes de un colegio por lotes (cada lote en su transacción) hasta vaciar la bandeja o agotar el tiempo. */
export async function despacharPendientes(institutionId: string) {
  const inicio = Date.now();
  while (Date.now() - inicio < PRESUPUESTO_MS) {
    const procesados = await despacharLote(institutionId);
    if (procesados < LOTE) break;
  }
}

async function despacharLote(institutionId: string): Promise<number> {
  const t = smtp();
  return withTenant({ institutionId, userId: "" }, async (tx) => {
    const lote = await tx
      .select({ id: emailOutbox.id, para: emailOutbox.para, asunto: emailOutbox.asunto, texto: emailOutbox.texto })
      .from(emailOutbox)
      .where(and(eq(emailOutbox.institutionId, institutionId), eq(emailOutbox.estado, "PENDIENTE")))
      .orderBy(asc(emailOutbox.createdAt))
      .limit(LOTE)
      .for("update", { skipLocked: true });
    for (const c of lote) {
      if (!t) {
        await tx.update(emailOutbox).set({ estado: "SIN_SMTP" }).where(eq(emailOutbox.id, c.id));
        continue;
      }
      try {
        await t.sendMail({ from: process.env.SMTP_FROM ?? process.env.SMTP_USER, to: c.para, subject: c.asunto, text: c.texto });
        await tx
          .update(emailOutbox)
          .set({ estado: "ENVIADO", enviadoAt: sql`now()`, intentos: sql`${emailOutbox.intentos} + 1` })
          .where(eq(emailOutbox.id, c.id));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await tx
          .update(emailOutbox)
          .set({ estado: "ERROR", error: msg.slice(0, 500), intentos: sql`${emailOutbox.intentos} + 1` })
          .where(eq(emailOutbox.id, c.id));
      }
    }
    return lote.length;
  });
}

/** Programa el envío para después de responder (el usuario no espera al servidor de correo). */
export function programarEnvio(institutionId: string) {
  after(async () => {
    try {
      await despacharPendientes(institutionId);
    } catch (err) {
      console.error("[correo] despacho", err);
    }
  });
}
