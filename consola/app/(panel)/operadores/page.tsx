import { Suspense } from "react";
import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { db } from "@/db/client";
import { operators } from "@/db/schema";
import { requireOperador } from "@consola/lib/sesion";
import { cambiarEstadoOperador, crearOperador, reiniciarAcceso } from "@consola/features/operadores/actions";
import { Confirmar } from "@consola/components/confirmar";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta, tarjeta } from "@consola/components/estilos";

export const metadata: Metadata = { title: "Operadores" };

export default function OperadoresPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const yo = await requireOperador({ soloDueno: true });
  const lista = await db
    .select({
      id: operators.id,
      nombre: operators.nombre,
      email: operators.email,
      rol: operators.rol,
      activo: operators.activo,
      totpActivo: operators.totpActivo,
      debeCambiarPassword: operators.debeCambiarPassword,
      ultimo: operators.ultimoAccesoAt,
    })
    .from(operators)
    .orderBy(asc(operators.nombre));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className={tarjeta}>
        <h1 className="font-display text-xl font-bold">Operadores de la consola</h1>
        <p className="text-xs text-muted">Usted y los ingenieros que trabajan con usted. Todos entran con contraseña y código de su celular.</p>
        <ul className="mt-3 divide-y divide-line">
          {lista.map((o) => (
            <li key={o.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2.5">
              <span className="min-w-56 flex-1">
                <span className={`font-semibold ${o.activo ? "" : "text-muted line-through"}`}>{o.nombre}</span>
                <span className="ml-2 text-[11px] font-semibold text-petroleo">{o.rol === "DUENO" ? "Dueño" : "Ingeniero(a)"}</span>
                {o.id === yo.id && <span className="ml-1 text-[11px] text-muted">(usted)</span>}
                <span className="block text-[11px] text-muted">
                  {o.email} · {o.totpActivo ? "doble factor activo" : "doble factor pendiente"}
                  {o.debeCambiarPassword && " · clave temporal"} · último ingreso:{" "}
                  {o.ultimo
                    ? o.ultimo.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" })
                    : "nunca"}
                </span>
              </span>
              {o.id !== yo.id && (
                <span className="flex flex-wrap items-start gap-1">
                  <Confirmar accion={reiniciarAcceso} campos={{ id: o.id }} texto="Reiniciar acceso" pregunta="¿Nueva clave y doble factor desde cero?" />
                  <Confirmar
                    accion={cambiarEstadoOperador}
                    campos={{ id: o.id, activo: o.activo ? "no" : "si" }}
                    texto={o.activo ? "Desactivar" : "Activar"}
                    pregunta={o.activo ? "¿Quitarle el acceso?" : "¿Devolverle el acceso?"}
                    peligro={o.activo}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className={tarjeta}>
        <h2 className="mb-3 font-semibold">Nuevo operador</h2>
        <Formulario accion={crearOperador} boton="Crear operador" limpiar>
          <label className={etiqueta}>
            Nombre
            <input name="nombre" required minLength={3} maxLength={120} className={campo} />
          </label>
          <label className={etiqueta}>
            Correo
            <input name="email" type="email" required maxLength={160} className={campo} />
          </label>
          <label className={etiqueta}>
            Rol
            <select name="rol" defaultValue="INGENIERO" className={campo}>
              <option value="INGENIERO">Ingeniero(a): colegios, planes y cuentas</option>
              <option value="DUENO">Dueño: además, gestiona operadores</option>
            </select>
          </label>
        </Formulario>
      </section>
    </div>
  );
}
