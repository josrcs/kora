import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db, withTenant } from "@/db/client";
import { institutions, passwordResets, users } from "@/db/schema";

/** Solo se guarda el hash SHA-256 del token: quien leyera la tabla no podría usar los enlaces. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function institucionActiva(slug: string) {
  const [inst] = await db
    .select({ id: institutions.id, nombre: institutions.nombre, slug: institutions.slug })
    .from(institutions)
    .where(and(eq(institutions.slug, slug), eq(institutions.activo, true)));
  return inst ?? null;
}

/** Busca un enlace vigente (sin usar y sin vencer). */
export async function enlaceVigente(slug: string, token: string) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
  const inst = await institucionActiva(slug);
  if (!inst) return null;
  const hash = hashToken(token);
  return withTenant({ institutionId: inst.id, userId: "" }, async (tx) => {
    const [r] = await tx
      .select({ id: passwordResets.id, userId: passwordResets.userId, nombres: users.nombres, documento: users.documentoIdentidad, activo: users.activo })
      .from(passwordResets)
      .innerJoin(users, eq(users.id, passwordResets.userId))
      .where(and(eq(passwordResets.tokenHash, hash), isNull(passwordResets.usadoAt), gt(passwordResets.expiraAt, sql`now()`)));
    return r && r.activo ? { ...r, institutionId: inst.id, colegio: inst.nombre } : null;
  });
}
