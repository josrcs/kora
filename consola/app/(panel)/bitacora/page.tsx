import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { institutions, operatorAudit, operators } from "@/db/schema";
import { requireOperador } from "@consola/lib/sesion";
import { tarjeta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Bitácora" };

const ACCION: Record<string, string> = {
  INGRESO: "Ingresó a la consola",
  SALIDA: "Salió de la consola",
  ACTIVAR_DOBLE_FACTOR: "Activó el doble factor",
  CAMBIAR_CLAVE: "Cambió su contraseña",
  CREAR_COLEGIO: "Creó el colegio",
  EDITAR_COLEGIO: "Editó los datos del colegio",
  CAMBIAR_PLAN: "Cambió el plan",
  SUSPENDER_COLEGIO: "Suspendió el colegio",
  REACTIVAR_COLEGIO: "Reactivó el colegio",
  CREAR_DIRECTIVO: "Creó una cuenta directiva",
  CLAVE_DIRECTIVO: "Generó clave temporal a un directivo",
  ACTIVAR_DIRECTIVO: "Activó una cuenta directiva",
  DESACTIVAR_DIRECTIVO: "Desactivó una cuenta directiva",
  CREAR_OPERADOR: "Creó un operador",
  CREAR_OPERADOR_SCRIPT: "Operador creado por script",
  ACTIVAR_OPERADOR: "Activó un operador",
  DESACTIVAR_OPERADOR: "Desactivó un operador",
  REINICIAR_ACCESO_OPERADOR: "Reinició el acceso de un operador",
};

export default function BitacoraPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await requireOperador();
  const filas = await db
    .select({
      id: operatorAudit.id,
      accion: operatorAudit.accion,
      detalle: operatorAudit.detalle,
      ip: operatorAudit.ip,
      fecha: operatorAudit.createdAt,
      operador: operators.nombre,
      colegio: institutions.nombre,
      colegioId: institutions.id,
    })
    .from(operatorAudit)
    .leftJoin(operators, eq(operators.id, operatorAudit.operatorId))
    .leftJoin(institutions, eq(institutions.id, operatorAudit.institutionId))
    .orderBy(desc(operatorAudit.createdAt))
    .limit(300);
  return (
    <section className={tarjeta}>
      <h1 className="font-display text-xl font-bold">Bitácora</h1>
      <p className="text-xs text-muted">Todo lo que hacen los operadores en la consola. No se puede editar ni borrar. Últimos 300 registros.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Fecha</th>
              <th className="py-1.5 pr-3 font-medium">Operador</th>
              <th className="py-1.5 pr-3 font-medium">Acción</th>
              <th className="py-1.5 pr-3 font-medium">Colegio</th>
              <th className="py-1.5 font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id} className="border-t border-line align-top">
                <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">
                  {f.fecha.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" })}
                  {f.ip && <span className="block font-mono text-[10px] text-muted">{f.ip}</span>}
                </td>
                <td className="py-1.5 pr-3">{f.operador ?? "—"}</td>
                <td className="py-1.5 pr-3 font-medium">{ACCION[f.accion] ?? f.accion}</td>
                <td className="py-1.5 pr-3">
                  {f.colegioId ? (
                    <Link href={`/colegios/${f.colegioId}`} className="text-brand hover:underline">
                      {f.colegio}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="max-w-md py-1.5 font-mono text-[10px] break-all text-muted">{f.detalle ? JSON.stringify(f.detalle) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
