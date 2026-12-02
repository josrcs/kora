"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { academicYears, enrollments, issuedCertificates, periods } from "@/db/schema";
import { ROLES_ADMINISTRACION, sessionParaAccion } from "@/lib/auth/session";
import { hoyISO } from "@/lib/fechas";

export type EstadoExpedir = { ok: boolean; error: string | null; id?: string; numero?: string };

/** Sin 0/O ni 1/I/L: se dicta por teléfono sin confusiones. 31^10 ≈ 8×10^14 combinaciones. */
const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const nuevoCodigo = () => Array.from({ length: 10 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

const schema = z.object({
  enrollmentId: z.uuid(),
  tipo: z.enum(["CONSTANCIA", "CERTIFICADO_NOTAS"]),
  destino: z.string().trim().max(120, "Máximo 120 caracteres.").optional(),
});

/**
 * Expide un certificado: lo registra (consecutivo por colegio y año, código de
 * verificación) y devuelve su id para descargar el PDF. El registro es inmutable.
 */
export async function expedirCertificado(input: z.input<typeof schema>): Promise<EstadoExpedir> {
  const session = await sessionParaAccion(ROLES_ADMINISTRACION, "certificados");
  if (!session) return { ok: false, error: "Solo la secretaría o coordinación expiden certificados." };
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { enrollmentId, tipo } = p.data;
  const destino = p.data.destino || "A quien interese";
  const anioEmision = Number(hoyISO().slice(0, 4));

  try {
    return await withTenant(session, async (tx): Promise<EstadoExpedir> => {
      const [m] = await tx
        .select({ estado: enrollments.estado, activo: academicYears.activo, yearId: academicYears.id })
        .from(enrollments)
        .innerJoin(academicYears, eq(academicYears.id, enrollments.academicYearId))
        .where(and(eq(enrollments.id, enrollmentId), eq(enrollments.institutionId, session.institutionId)));
      if (!m) return { ok: false, error: "La matrícula no existe." };
      if (tipo === "CONSTANCIA" && !(m.activo && m.estado === "ACTIVA")) {
        return { ok: false, error: "La constancia de estudio es para estudiantes con matrícula vigente en el año activo. Para años anteriores expida el certificado de estudios." };
      }
      if (tipo === "CERTIFICADO_NOTAS") {
        const [c] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(periods)
          .where(and(eq(periods.academicYearId, m.yearId), eq(periods.cerrado, true)));
        if (!c.n) return { ok: false, error: "Ese año aún no tiene periodos cerrados: no hay valoraciones que certificar." };
      }

      // Consecutivo sin huecos ni repetidos aunque dos personas expidan a la vez.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('certificados:' || ${session.institutionId}), ${anioEmision})`);
      const [{ siguiente }] = await tx
        .select({ siguiente: sql<number>`coalesce(max(${issuedCertificates.consecutivo}), 0)::int + 1` })
        .from(issuedCertificates)
        .where(and(eq(issuedCertificates.institutionId, session.institutionId), eq(issuedCertificates.anioEmision, anioEmision)));

      const [cert] = await tx
        .insert(issuedCertificates)
        .values({ institutionId: session.institutionId, tipo, enrollmentId, anioEmision, consecutivo: siguiente, codigo: nuevoCodigo(), destino, emitidoPor: session.userId })
        .returning({ id: issuedCertificates.id });
      return { ok: true, error: null, id: cert.id, numero: `${anioEmision}-${String(siguiente).padStart(4, "0")}` };
    }).then((r) => {
      if (r.ok) refresh();
      return r;
    });
  } catch (err) {
    const pg = errorPostgres(err);
    if (pg?.code === "23514") return { ok: false, error: pg.message };
    console.error("[certificados] expedir", err);
    return { ok: false, error: "No se pudo expedir. Intente de nuevo." };
  }
}
