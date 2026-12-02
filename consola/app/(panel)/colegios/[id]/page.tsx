import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireOperador } from "@consola/lib/sesion";
import { detalleColegio, ROL_DIRECTIVO, ROLES_DIRECTIVOS } from "@consola/features/colegios/server";
import {
  agregarDirectivo,
  cambiarEstadoColegio,
  cambiarEstadoDirectivo,
  cambiarPlan,
  editarColegio,
  restablecerClaveDirectivo,
} from "@consola/features/colegios/actions";
import { SelectorPlan } from "@consola/features/colegios/components/selector-plan";
import { Confirmar } from "@consola/components/confirmar";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta, tarjeta } from "@consola/components/estilos";
import { PLANES, type PlanId } from "@/lib/modulos";

export const metadata: Metadata = { title: "Colegio" };

export default function ColegioPage({ params }: PageProps<"/colegios/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const fechaHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" })
    : "Nunca";

async function Contenido({ params }: Pick<PageProps<"/colegios/[id]">, "params">) {
  await requireOperador();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const d = await detalleColegio(id.data);
  if (!d) notFound();
  const { colegio: c, directivos, cifras } = d;
  const oculto = <input type="hidden" name="institutionId" value={c.id} />;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs">
          <Link href="/" className="font-semibold text-brand hover:underline">
            ← Colegios
          </Link>
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-xl font-bold">{c.nombre}</h1>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.activo ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
            {c.activo ? "Activo" : "Suspendido"}
          </span>
          <span className="rounded-full border border-petroleo/30 bg-petroleo-soft px-2 py-0.5 text-[11px] font-semibold text-petroleo">
            Plan {PLANES[c.plan as PlanId]?.nombre ?? c.plan}
          </span>
        </div>
        <p className="text-xs text-muted">
          {c.municipio}, {c.departamento} · DANE <span className="font-mono">{c.codigoDane}</span> · ingreso en Kora:{" "}
          <span className="font-mono">{c.slug}</span>
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-sm sm:grid-cols-4">
        {[
          ["Estudiantes activos", `${cifras.estudiantes.toLocaleString("es-CO")}${c.maxEstudiantes ? ` / ${c.maxEstudiantes.toLocaleString("es-CO")}` : ""}`],
          ["Docentes", String(cifras.docentes)],
          ["Directivos activos", String(cifras.directivos)],
          ["Último ingreso de alguien", fechaHora(cifras.ultimoAcceso)],
        ].map(([t, v]) => (
          <div key={t} className="bg-surface px-4 py-3">
            <dt className="text-[11px] text-muted">{t}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <section className={tarjeta}>
            <h2 className="mb-3 font-semibold">Plan y módulos</h2>
            <Formulario accion={cambiarPlan} boton="Guardar plan">
              {oculto}
              <SelectorPlan inicial={c.modulos} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={etiqueta}>
                  Tope de estudiantes (vacío = sin tope)
                  <input name="maxEstudiantes" type="number" min={1} max={50000} defaultValue={c.maxEstudiantes ?? ""} className={campo} />
                </label>
                <label className={etiqueta}>
                  Contrato vigente hasta
                  <input name="contratoHasta" type="date" defaultValue={c.contratoHasta ?? ""} className={campo} />
                </label>
                <label className={`${etiqueta} sm:col-span-2`}>
                  Notas internas (no las ve el colegio)
                  <textarea name="notasInternas" maxLength={2000} rows={2} defaultValue={c.notasInternas ?? ""} className={`${campo} h-auto py-1.5`} />
                </label>
              </div>
              <p className="text-[11px] text-muted">Los cambios se aplican en la siguiente página que abra cada usuario del colegio.</p>
            </Formulario>
          </section>

          <section className={tarjeta}>
            <h2 className="mb-3 font-semibold">Cuentas directivas</h2>
            {directivos.length === 0 ? (
              <p className="text-ink-soft">Este colegio no tiene directivos. Cree al menos una cuenta de coordinación.</p>
            ) : (
              <ul className="divide-y divide-line">
                {directivos.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2.5">
                    <span className="min-w-56 flex-1">
                      <span className={`font-semibold ${u.activo ? "" : "text-muted line-through"}`}>
                        {u.nombres} {u.apellidos}
                      </span>
                      <span className="ml-2 text-[11px] font-semibold text-petroleo">{ROL_DIRECTIVO[u.rol]}</span>
                      <span className="block text-[11px] text-muted">
                        {u.tipoDocumento} <span className="font-mono">{u.documento}</span>
                        {u.email && ` · ${u.email}`} · último ingreso: {fechaHora(u.ultimoAcceso)}
                        {u.debeCambiarPassword && " · con clave temporal"}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-start gap-1">
                      <Confirmar
                        accion={restablecerClaveDirectivo}
                        campos={{ institutionId: c.id, userId: u.id }}
                        texto="Nueva clave"
                        pregunta="¿Generar una clave temporal?"
                      />
                      <Confirmar
                        accion={cambiarEstadoDirectivo}
                        campos={{ institutionId: c.id, userId: u.id, activo: u.activo ? "no" : "si" }}
                        texto={u.activo ? "Desactivar" : "Activar"}
                        pregunta={u.activo ? "¿Desactivar la cuenta?" : "¿Activar la cuenta?"}
                        peligro={u.activo}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-3 rounded-xl border border-dashed border-line-strong">
              <summary className="cursor-pointer px-3 py-2 text-[13px] font-semibold text-brand">+ Agregar cuenta directiva</summary>
              <div className="border-t border-line px-3 py-3">
                <Formulario accion={agregarDirectivo} boton="Crear cuenta" limpiar>
                  {oculto}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className={etiqueta}>
                      Cargo
                      <select name="rol" className={campo}>
                        {ROLES_DIRECTIVOS.map((r) => (
                          <option key={r} value={r}>
                            {ROL_DIRECTIVO[r]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={etiqueta}>
                      Tipo de documento
                      <select name="tipoDocumento" className={campo}>
                        <option value="CC">Cédula de ciudadanía</option>
                        <option value="CE">Cédula de extranjería</option>
                        <option value="PPT">PPT</option>
                        <option value="PA">Pasaporte</option>
                      </select>
                    </label>
                    <label className={etiqueta}>
                      Documento
                      <input name="documento" required maxLength={20} className={`${campo} font-mono`} />
                    </label>
                    <label className={etiqueta}>
                      Nombres
                      <input name="nombres" required maxLength={80} className={campo} />
                    </label>
                    <label className={etiqueta}>
                      Apellidos
                      <input name="apellidos" required maxLength={80} className={campo} />
                    </label>
                    <label className={etiqueta}>
                      Correo
                      <input name="email" type="email" maxLength={160} className={campo} />
                    </label>
                  </div>
                </Formulario>
              </div>
            </details>
          </section>
        </div>

        <aside className="space-y-5">
          <section className={tarjeta}>
            <h2 className="mb-3 font-semibold">Datos del colegio</h2>
            <Formulario accion={editarColegio} boton="Guardar datos">
              {oculto}
              <label className={etiqueta}>
                Nombre oficial
                <input name="nombre" required defaultValue={c.nombre} maxLength={160} className={campo} />
              </label>
              <label className={etiqueta}>
                Código DANE
                <input name="codigoDane" required pattern="\d{12}" defaultValue={c.codigoDane} maxLength={12} className={`${campo} font-mono`} />
              </label>
              <label className={etiqueta}>
                NIT
                <input name="nit" defaultValue={c.nit ?? ""} maxLength={15} className={campo} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className={etiqueta}>
                  Municipio
                  <input name="municipio" required defaultValue={c.municipio} maxLength={80} className={campo} />
                </label>
                <label className={etiqueta}>
                  Departamento
                  <input name="departamento" required defaultValue={c.departamento} maxLength={80} className={campo} />
                </label>
              </div>
              <label className={etiqueta}>
                Dirección
                <input name="direccion" defaultValue={c.direccion ?? ""} maxLength={160} className={campo} />
              </label>
              <label className={etiqueta}>
                Teléfono
                <input name="telefono" defaultValue={c.telefono ?? ""} maxLength={30} className={campo} />
              </label>
              <label className={etiqueta}>
                Resolución de aprobación
                <input name="resolucion" defaultValue={c.resolucion ?? ""} maxLength={200} className={campo} />
              </label>
            </Formulario>
          </section>

          <section className={`${tarjeta} ${c.activo ? "" : "border-bad-line"}`}>
            <h2 className="font-semibold">{c.activo ? "Suspender el colegio" : "Colegio suspendido"}</h2>
            <p className="mt-1 text-xs text-muted">
              {c.activo
                ? "Bloquea el ingreso de todos sus usuarios (por ejemplo, por falta de pago). No borra ningún dato."
                : "Nadie del colegio puede ingresar. Al reactivarlo, todo queda como estaba."}
            </p>
            <div className="mt-2">
              <Confirmar
                accion={cambiarEstadoColegio}
                campos={{ institutionId: c.id, activo: c.activo ? "no" : "si" }}
                texto={c.activo ? "Suspender" : "Reactivar"}
                pregunta={c.activo ? "¿Bloquear el ingreso de todo el colegio?" : "¿Reactivar el colegio?"}
                peligro={c.activo}
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
