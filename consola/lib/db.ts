import "server-only";
import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, type Tx } from "@/db/client";
import { operatorAudit } from "@/db/schema";
import { ipCliente } from "@/lib/http";

/**
 * Transacción con el contexto de UN colegio (activa RLS sobre sus tablas). El
 * usuario de la app queda vacío: el cambio lo hace un operador de Kora y su
 * rastro queda en la bitácora de la consola (operator_audit).
 */
export function conColegio<T>(institutionId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.institution_id', ${institutionId}, true), set_config('app.user_id', '', true)`);
    return fn(tx);
  });
}

/** Deja constancia en la bitácora de la consola (inmutable). */
export async function registrar(operatorId: string | null, accion: string, institutionId: string | null, detalle: Record<string, unknown> | null = null) {
  await db.insert(operatorAudit).values({ operatorId, accion, institutionId, detalle, ip: await ipCliente() });
}

/** Clave temporal legible (sin 0/O ni 1/l), con letras y números: cumple la política de Kora. */
export function claveTemporal(): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digitos = "23456789";
  const todos = letras + digitos;
  const chars = [letras[randomInt(letras.length)], digitos[randomInt(digitos.length)]];
  while (chars.length < 12) chars.push(todos[randomInt(todos.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
