"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BotonConfirmado, FormAccion, Desplegable, btnSecundario, btnTexto, campo, etiqueta } from "@/components/formularios";
import type { OpcionAsignacion, OpcionPeriodo } from "@/features/planilla/types";
import { formatNota } from "@/lib/notas/calc";
import { diasEntre, fechaCorta, hoyISO, relativoDias } from "@/lib/fechas";
import { cambiarEstadoPlan, eliminarPlan, guardarPlan } from "../actions";
import type { FilaPlanDocente, PlanesDocente, PlanResumen } from "../server";
import { ESTADO_PLAN, EstadoPlanChip } from "./estado-plan";

/** Elegir asignación y periodo: navega con la URL para que el servidor cargue la lista. */
export function SelectorPlanes({
  asignaciones,
  periodos,
  asignacionId,
  periodoId,
}: {
  asignaciones: OpcionAsignacion[];
  periodos: OpcionPeriodo[];
  asignacionId: string;
  periodoId: string;
}) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const ir = (a: string, p: string) => iniciar(() => router.push(`/docente/planes?asignacion=${a}&periodo=${p}`));
  const grados = [...new Map(asignaciones.map((a) => [a.gradoCodigo, a.grado])).entries()];
  const muestraDocente = new Set(asignaciones.map((a) => a.docente)).size > 1;
  return (
    <div
      className={`flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4 shadow-tarjeta ${cargando ? "opacity-60" : ""}`}
      aria-busy={cargando}
    >
      <label className="min-w-64 flex-1 text-xs font-medium text-ink-soft">
        Asignatura y curso
        <select
          value={asignacionId}
          onChange={(e) => ir(e.target.value, periodoId)}
          className="mt-1 block h-10 w-full rounded-lg border border-line bg-surface px-2 text-[13px] font-medium text-ink"
        >
          {grados.map(([codigo, nombre]) => (
            <optgroup key={codigo} label={nombre}>
              {asignaciones
                .filter((a) => a.gradoCodigo === codigo)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.grupo} · {a.asignatura}
                    {muestraDocente ? ` · ${a.docente}` : ""}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="text-xs font-medium text-ink-soft">
        Periodo
        <nav aria-label="Periodo" className="mt-1 flex h-10 rounded-lg border border-line bg-canvas p-1">
          {periodos.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => ir(asignacionId, p.id)}
              aria-current={p.id === periodoId ? "page" : undefined}
              className={`btn-kora rounded-md px-3 text-sm font-semibold ${p.id === periodoId ? "bg-petroleo text-white" : "text-ink-soft hover:bg-surface"}`}
            >
              P{p.numero}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function sumarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function FormPlan({
  enrollmentId,
  assignmentId,
  periodId,
  plan,
  alGuardar,
}: {
  enrollmentId: string;
  assignmentId: string;
  periodId: string;
  plan: PlanResumen | null;
  alGuardar?: () => void;
}) {
  return (
    <FormAccion
      accion={async (prev, fd) => {
        const r = await guardarPlan(prev, fd);
        if (r.ok) alGuardar?.();
        return r;
      }}
      boton={plan ? "Guardar cambios" : "Asignar plan"}
      limpiarAlGuardar={false}
      className="rounded-xl border border-line bg-canvas p-3"
    >
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="periodId" value={periodId} />
      <label className={etiqueta}>
        Actividades de recuperación
        <textarea
          name="actividades"
          required
          minLength={10}
          maxLength={4000}
          rows={4}
          defaultValue={plan?.actividades ?? ""}
          placeholder={"1. Taller de 20 ejercicios de ecuaciones lineales (guía en fotocopiadora).\n2. Sustentación oral del taller.\n3. Evaluación escrita."}
          className={`${campo} h-auto py-1.5 leading-5`}
        />
      </label>
      <label className={`${etiqueta} max-w-48`}>
        Fecha de entrega
        <input type="date" name="fechaEntrega" required defaultValue={plan?.fechaEntrega ?? sumarDias(hoyISO(), 14)} className={campo} />
      </label>
    </FormAccion>
  );
}

function EntregaTexto({ plan }: { plan: PlanResumen }) {
  const dias = diasEntre(hoyISO(), plan.fechaEntrega);
  const pendiente = plan.estado === "ASIGNADO";
  return (
    <span className={pendiente && dias < 0 ? "font-semibold text-bad" : pendiente && dias <= 3 ? "font-semibold text-warn" : "text-ink-soft"}>
      Entrega: {fechaCorta(plan.fechaEntrega, true)}
      {pendiente && ` (${dias < 0 ? `vencido ${relativoDias(dias)}` : relativoDias(dias)})`}
    </span>
  );
}

function Fila({ f, asignacion, periodo, decimales }: { f: FilaPlanDocente; asignacion: OpcionAsignacion; periodo: OpcionPeriodo; decimales: 1 | 2 }) {
  const [editando, setEditando] = useState(false);
  const plan = f.plan;
  return (
    <li className="space-y-2 border-t border-line px-5 py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{f.nombre}</span>
        <span className="font-mono text-[11px] text-muted">{f.documento}</span>
        {f.nota !== null && (
          <span
            className={`rounded-md border px-1.5 py-px font-mono text-xs font-semibold ${f.enBajo && f.notaRecuperacion === null ? "border-bad-line bg-bad-soft text-bad" : "border-line bg-canvas text-ink-soft"}`}
          >
            {formatNota(f.nota, decimales)}
            {f.notaRecuperacion !== null && <span className="font-sans font-normal"> (recuperada)</span>}
          </span>
        )}
        {!f.enBajo && <span className="text-[11px] text-muted">no perdió el periodo</span>}
        {plan && <EstadoPlanChip estado={plan.estado} />}
        <span className="ml-auto flex items-center gap-1">
          {plan ? (
            <>
              <button type="button" onClick={() => setEditando(!editando)} className={btnTexto}>
                {editando ? "Cerrar" : "Editar"}
              </button>
              {(plan.estado === "ASIGNADO" || plan.estado === "ENTREGADO") && (
                <BotonConfirmado
                  accion={eliminarPlan}
                  campos={{ planId: plan.id }}
                  texto="Eliminar"
                  pregunta="¿Eliminar este plan?"
                  confirmar="Eliminar"
                  peligro
                />
              )}
            </>
          ) : (
            !editando && (
              <button type="button" onClick={() => setEditando(true)} className={btnSecundario}>
                Asignar plan
              </button>
            )
          )}
        </span>
      </div>

      {plan && !editando && (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="rounded-xl border border-line bg-canvas px-3 py-2 text-[13px]">
            <p className="leading-5 whitespace-pre-line text-ink">{plan.actividades}</p>
            <p className="mt-1.5 text-xs">
              <EntregaTexto plan={plan} />
            </p>
          </div>
          <FormAccion accion={cambiarEstadoPlan} boton="Registrar" limpiarAlGuardar={false} className="text-xs">
            <input type="hidden" name="planId" value={plan.id} />
            <label className={etiqueta}>
              Estado
              <select name="estado" defaultValue={plan.estado} className={campo}>
                {Object.entries(ESTADO_PLAN).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.texto}
                  </option>
                ))}
              </select>
            </label>
            <label className={etiqueta}>
              Observación (la ven el estudiante y el acudiente)
              <input name="observacion" maxLength={1000} defaultValue={plan.observacion ?? ""} className={campo} />
            </label>
          </FormAccion>
        </div>
      )}

      {editando && (
        <FormPlan enrollmentId={f.enrollmentId} assignmentId={asignacion.id} periodId={periodo.id} plan={plan} alGuardar={() => setEditando(false)} />
      )}
    </li>
  );
}

export function PlanesDocenteLista({ data, asignacion, periodo }: { data: PlanesDocente; asignacion: OpcionAsignacion; periodo: OpcionPeriodo }) {
  const [otro, setOtro] = useState("");
  const decimales = data.escala.decimales;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface shadow-sm">
        <h2 className="border-b border-line px-5 py-3 font-semibold tracking-tight">
          {asignacion.grupo} · {asignacion.asignatura} · {periodo.nombre}
        </h2>
        {data.filas.length === 0 ? (
          <p className="px-5 py-4 text-ink-soft">
            {periodo.cerrado ? "Ningún estudiante perdió esta asignatura en el periodo." : "Nadie tiene la definitiva en bajo todavía."} Si un estudiante va en
            riesgo, puede asignarle un plan abajo.
          </p>
        ) : (
          <ul>
            {data.filas.map((f) => (
              <Fila key={f.enrollmentId} f={f} asignacion={asignacion} periodo={periodo} decimales={decimales} />
            ))}
          </ul>
        )}
      </section>

      {data.otros.length > 0 && (
        <Desplegable titulo="Asignar un plan a otro estudiante (en riesgo, sin nota baja)">
          <label className={`${etiqueta} max-w-md`}>
            Estudiante
            <select value={otro} onChange={(e) => setOtro(e.target.value)} className={campo}>
              <option value="">Elija…</option>
              {data.otros.map((o) => (
                <option key={o.enrollmentId} value={o.enrollmentId}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </label>
          {otro && (
            <div className="mt-3">
              <FormPlan key={otro} enrollmentId={otro} assignmentId={asignacion.id} periodId={periodo.id} plan={null} alGuardar={() => setOtro("")} />
            </div>
          )}
        </Desplegable>
      )}
    </div>
  );
}
