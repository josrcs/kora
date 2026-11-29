import "server-only";
import { headers } from "next/headers";
import { z } from "zod";

/**
 * IP del cliente, tomada de X-Forwarded-For / X-Real-IP. Esos encabezados los
 * puede escribir cualquiera, así que solo se usan si hay un proxy de confianza
 * que los sobrescribe (Vercel, Nginx, Cloudflare…): en producción hay que
 * activarlo con KORA_CONFIAR_PROXY=1. Sin eso, la IP es desconocida (null) y
 * el bloqueo por intentos fallidos se hace solo por documento.
 */
export async function ipCliente(): Promise<string | null> {
  if (process.env.NODE_ENV === "production" && process.env.KORA_CONFIAR_PROXY !== "1") return null;
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  return z.union([z.ipv4(), z.ipv6()]).safeParse(ip).success ? ip : null;
}
