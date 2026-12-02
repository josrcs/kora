"use server";

import { z } from "zod";
import { tieneModulo } from "@/lib/auth/session";
import { withTenant } from "@/db/client";
import { academicYears, enrollments } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { ejecutar, parsear, Rechazo } from "@/features/admin/server/comun";
import type { EstadoForm } from "@/features/admin/types";
import { planPromocion } from "./server";

const schema = z.object({ anioDestinoId: z.uuid({ error: "Seleccione el año destino." }), confirmar: z.literal("on", { error: "Marque la confirmación." }) });

/**
 * Matricula en el año destino a todos los estudiantes con decisión de la
 * comisión: promovidos al grado siguiente, no promovidos al mismo grado.
 * Exige todos los periodos del año cerrados (el acumulado debe ser definitivo).
 * Es idempotente: quien ya tiene matrícula en el año destino no se toca.
 */
export async function ejecutarPromocion(_prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return ejecutar("promoción de año", async (session) => {
    if (!tieneModulo(session, "comision")) throw new Rechazo("El plan del colegio no incluye la comisión y promoción.");
    const d = parsear(schema, formData);
    return withTenant(session, async (tx) => {
      const plan = await planPromocion(tx, session.institutionId, d.anioDestinoId);
      if (!plan || !plan.anioDestino || plan.anioDestino.id !== d.anioDestinoId) throw new Rechazo("El año destino no existe.");
      if (plan.periodosAbiertos.length) {
        throw new Rechazo(`Primero cierre todos los periodos de ${plan.anioOrigen.anio} (abiertos: ${plan.periodosAbiertos.join(", ")}).`);
      }
      const [destino] = await tx
        .select({ inicio: academicYears.fechaInicio })
        .from(academicYears)
        .where(and(eq(academicYears.id, plan.anioDestino.id), eq(academicYears.institutionId, session.institutionId)));
      const aMover = plan.movimientos.filter((m) => m.destinoId);
      if (!aMover.length) throw new Rechazo("No hay estudiantes para matricular (revise las decisiones de la comisión y los grupos del año destino).");
      await tx.insert(enrollments).values(
        aMover.map((m) => ({
          institutionId: session.institutionId,
          academicYearId: plan.anioDestino!.id,
          groupId: m.destinoId!,
          studentId: m.studentId,
          fechaMatricula: destino?.inicio ?? new Date().toISOString().slice(0, 10),
        })),
      );
      const r = plan.resumen;
      return `Promoción a ${plan.anioDestino.anio} hecha: ${r.PROMOVIDO} promovidos, ${r.REPITE} repiten grado${r.GRADUADO ? `, ${r.GRADUADO} graduados` : ""}.${
        r.SIN_DECISION ? ` ${r.SIN_DECISION} sin decisión de la comisión quedaron pendientes.` : ""
      }`;
    });
  });
}
