import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireOperador } from "@consola/lib/sesion";
import { crearColegio } from "@consola/features/colegios/actions";
import { SelectorPlan } from "@consola/features/colegios/components/selector-plan";
import { Formulario } from "@consola/components/ui";
import { campo, etiqueta, tarjeta } from "@consola/components/estilos";
import { PLANES } from "@/lib/modulos";
import { ROL_DIRECTIVO, ROLES_DIRECTIVOS } from "@consola/features/colegios/server";

export const metadata: Metadata = { title: "Nuevo colegio" };

export default function NuevoColegioPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <Contenido />
    </Suspense>
  );
}

const TIPOS = [
  ["CC", "Cédula de ciudadanía"],
  ["CE", "Cédula de extranjería"],
  ["PPT", "PPT"],
  ["PA", "Pasaporte"],
] as const;

async function Contenido() {
  await requireOperador();
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <p className="text-xs">
          <Link href="/" className="font-semibold text-brand hover:underline">
            ← Colegios
          </Link>
        </p>
        <h1 className="mt-1 font-display text-xl font-bold">Nuevo colegio</h1>
        <p className="text-xs text-muted">
          Cree el colegio con el plan contratado y las cuentas de sus directivos. Coordinación configura después el año lectivo, los grados, la
          carga académica y el personal desde Kora.
        </p>
      </div>
      <Formulario accion={crearColegio} boton="Crear colegio y cuentas" pendiente="Creando…">
        <section className={`${tarjeta} space-y-3`}>
          <h2 className="font-semibold">Datos del colegio</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={`${etiqueta} sm:col-span-2`}>
              Nombre oficial
              <input name="nombre" required minLength={5} maxLength={160} className={campo} placeholder="Institución Educativa Distrital …" />
            </label>
            <label className={etiqueta}>
              Código DANE (12 dígitos)
              <input name="codigoDane" required pattern="\d{12}" inputMode="numeric" maxLength={12} className={`${campo} font-mono`} />
            </label>
            <label className={etiqueta}>
              NIT
              <input name="nit" maxLength={15} className={campo} />
            </label>
            <label className={etiqueta}>
              Municipio
              <input name="municipio" required maxLength={80} className={campo} />
            </label>
            <label className={etiqueta}>
              Departamento
              <input name="departamento" required maxLength={80} className={campo} />
            </label>
            <label className={etiqueta}>
              Dirección
              <input name="direccion" maxLength={160} className={campo} />
            </label>
            <label className={etiqueta}>
              Teléfono
              <input name="telefono" maxLength={30} className={campo} />
            </label>
            <label className={`${etiqueta} sm:col-span-2`}>
              Resolución de aprobación (aparece en boletines y certificados)
              <input name="resolucion" maxLength={200} className={campo} placeholder="Aprobada por Resolución N.° … de …" />
            </label>
            <label className={etiqueta}>
              Nombre corto para la dirección (opcional)
              <input name="slug" maxLength={50} pattern="[a-z0-9-]*" className={`${campo} font-mono`} placeholder="ied-los-almendros" />
            </label>
            <label className={etiqueta}>
              Decimales de la nota
              <select name="decimales" defaultValue="1" className={campo}>
                <option value="1">Uno (3.5)</option>
                <option value="2">Dos (3.55)</option>
              </select>
            </label>
          </div>
          <p className="text-[11px] text-muted">Escala nacional 1.0 a 5.0, aprueba con 3.0 (Decreto 1290). El colegio la ajusta en su SIEE.</p>
        </section>

        <section className={`${tarjeta} space-y-3`}>
          <h2 className="font-semibold">Plan contratado</h2>
          <SelectorPlan inicial={PLANES.ESTANDAR.modulos} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={etiqueta}>
              Tope de estudiantes (vacío = sin tope)
              <input name="maxEstudiantes" type="number" min={1} max={50000} className={campo} />
            </label>
            <label className={etiqueta}>
              Contrato vigente hasta
              <input name="contratoHasta" type="date" className={campo} />
            </label>
            <label className={`${etiqueta} sm:col-span-2`}>
              Notas internas (precio, condiciones, contacto comercial; no las ve el colegio)
              <textarea name="notasInternas" maxLength={2000} rows={2} className={`${campo} h-auto py-1.5`} />
            </label>
          </div>
        </section>

        <section className={`${tarjeta} space-y-4`}>
          <div>
            <h2 className="font-semibold">Cuentas directivas</h2>
            <p className="text-xs text-muted">Coordinación es obligatoria. Rectoría y secretaría se pueden crear ahora o después.</p>
          </div>
          {ROLES_DIRECTIVOS.map((rol) => (
            <fieldset key={rol} className="grid gap-2 rounded-xl border border-line px-3 pt-1 pb-3 sm:grid-cols-6">
              <legend className="px-1 text-xs font-semibold text-ink">
                {ROL_DIRECTIVO[rol]} {rol === "COORDINATOR" ? <span className="text-bad">*</span> : <span className="font-normal text-muted">(opcional)</span>}
              </legend>
              <label className={`${etiqueta} sm:col-span-2`}>
                Tipo
                <select name={`${rol}_tipoDocumento`} defaultValue="CC" className={campo}>
                  {TIPOS.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${etiqueta} sm:col-span-2`}>
                Documento
                <input name={`${rol}_documento`} required={rol === "COORDINATOR"} maxLength={20} className={`${campo} font-mono`} />
              </label>
              <label className={`${etiqueta} sm:col-span-2`}>
                Correo
                <input name={`${rol}_email`} type="email" maxLength={160} className={campo} />
              </label>
              <label className={`${etiqueta} sm:col-span-3`}>
                Nombres
                <input name={`${rol}_nombres`} required={rol === "COORDINATOR"} maxLength={80} className={campo} />
              </label>
              <label className={`${etiqueta} sm:col-span-3`}>
                Apellidos
                <input name={`${rol}_apellidos`} required={rol === "COORDINATOR"} maxLength={80} className={campo} />
              </label>
            </fieldset>
          ))}
        </section>
      </Formulario>
    </div>
  );
}
