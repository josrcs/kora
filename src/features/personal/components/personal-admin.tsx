"use client";

import { useMemo, useState } from "react";
import { TIPOS_DOCUMENTO } from "@/features/admin/types";
import { BotonConfirmado, campo, Desplegable, etiqueta, FormAccion } from "@/features/admin/components/ui";
import { cambiarEstadoMiembro, crearMiembro, editarMiembro, restablecerClaveMiembro } from "../actions";
import { ROL_PERSONAL_LABEL, type Miembro, type RolPersonal } from "../tipos";

const ROLES: RolPersonal[] = ["TEACHER", "COORDINATOR", "RECTOR", "ADMIN"];

const ESTILO_ROL: Record<RolPersonal, string> = {
  TEACHER: "border-cielo/30 bg-cielo-soft text-brand",
  COORDINATOR: "border-petroleo/25 bg-petroleo-soft text-petroleo",
  RECTOR: "border-navy/20 bg-navy text-white",
  ADMIN: "border-line-strong bg-canvas text-ink-soft",
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fecha = (d: Date | null) =>
  d ? new Date(d).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric" }) : "Nunca";

function SelectorRol({ valor, puedeDirectivos, name = "rol" }: { valor?: RolPersonal; puedeDirectivos: boolean; name?: string }) {
  return (
    <select name={name} defaultValue={valor ?? "TEACHER"} required className={campo}>
      {ROLES.filter((r) => puedeDirectivos || (r !== "COORDINATOR" && r !== "RECTOR") || r === valor).map((r) => (
        <option key={r} value={r} disabled={!puedeDirectivos && (r === "COORDINATOR" || r === "RECTOR")}>
          {ROL_PERSONAL_LABEL[r]}
        </option>
      ))}
    </select>
  );
}

function CamposDatos({ m, puedeDirectivos, esUnoMismo }: { m?: Miembro; puedeDirectivos: boolean; esUnoMismo?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className={etiqueta}>
        Nombres
        <input name="nombres" defaultValue={m?.nombres} required maxLength={80} className={campo} />
      </label>
      <label className={etiqueta}>
        Apellidos
        <input name="apellidos" defaultValue={m?.apellidos} required maxLength={80} className={campo} />
      </label>
      <label className={etiqueta}>
        Correo (para recuperar la clave)
        <input name="email" type="email" defaultValue={m?.email ?? ""} maxLength={160} className={campo} />
      </label>
      <label className={etiqueta}>
        Teléfono
        <input name="telefono" defaultValue={m?.telefono ?? ""} maxLength={20} className={campo} />
      </label>
      <label className={etiqueta}>
        Rol
        {esUnoMismo ? (
          <>
            <input type="hidden" name="rol" value={m?.rol} />
            <span className="mt-1 block h-8 rounded-sm border border-line bg-canvas px-2 leading-8 text-muted">
              {m && ROL_PERSONAL_LABEL[m.rol]} (no puede cambiar su propio rol)
            </span>
          </>
        ) : (
          <SelectorRol valor={m?.rol} puedeDirectivos={puedeDirectivos} />
        )}
      </label>
    </div>
  );
}

export function PersonalAdmin({ miembros, yoId, puedeDirectivos }: { miembros: Miembro[]; yoId: string; puedeDirectivos: boolean }) {
  const [filtro, setFiltro] = useState<RolPersonal | "TODOS">("TODOS");
  const [verInactivos, setVerInactivos] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<string | null>(null);

  const conteo = useMemo(() => {
    const c: Record<string, number> = { TODOS: 0 };
    for (const m of miembros.filter((x) => x.activo)) {
      c[m.rol] = (c[m.rol] ?? 0) + 1;
      c.TODOS++;
    }
    return c;
  }, [miembros]);

  const visibles = miembros.filter((m) => {
    if (!verInactivos && !m.activo) return false;
    if (filtro !== "TODOS" && m.rol !== filtro) return false;
    const q = sinTildes(busqueda.trim());
    return !q || sinTildes(`${m.nombres} ${m.apellidos} ${m.documento} ${m.email ?? ""}`).includes(q);
  });
  const inactivos = miembros.filter((m) => !m.activo).length;

  return (
    <div className="space-y-4">
      <Desplegable titulo="Nueva cuenta del personal">
        <FormAccion accion={crearMiembro} boton="Crear cuenta" pendienteTexto="Creando…">
          <div className="grid gap-3 sm:grid-cols-[7rem_12rem]">
            <label className={etiqueta}>
              Tipo
              <select name="tipoDocumento" defaultValue="CC" className={campo}>
                {TIPOS_DOCUMENTO.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className={etiqueta}>
              Documento
              <input name="documento" required maxLength={20} inputMode="numeric" className={`${campo} font-mono`} />
            </label>
          </div>
          <CamposDatos puedeDirectivos={puedeDirectivos} />
          <p className="text-xs text-muted">
            Se crea con una clave temporal que se muestra una sola vez. En su primer ingreso la persona debe aceptar la política de
            datos y cambiar la clave.
          </p>
        </FormAccion>
      </Desplegable>

      <div className="flex flex-wrap items-center gap-2">
        {(["TODOS", ...ROLES] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setFiltro(r)}
            aria-pressed={filtro === r}
            className={`btn-kora rounded-full border px-3 py-1 text-xs font-semibold ${
              filtro === r ? "border-petroleo bg-petroleo text-white" : "border-line-strong bg-surface text-ink-soft hover:border-cielo"
            }`}
          >
            {r === "TODOS" ? "Todos" : ROL_PERSONAL_LABEL[r]} <span className="opacity-70">{conteo[r] ?? 0}</span>
          </button>
        ))}
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, documento o correo…"
          aria-label="Buscar en el personal"
          className="ml-auto h-8 w-full rounded-lg border border-line bg-surface px-3 text-[13px] outline-none focus-visible:border-cielo focus-visible:ring-2 focus-visible:ring-cielo/20 sm:w-72"
        />
        {inactivos > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-ink-soft">
            <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} className="accent-brand" />
            Ver desactivados ({inactivos})
          </label>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-tarjeta">
        <table className="w-full min-w-[46rem] text-left">
          <thead className="bg-canvas text-xs text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Persona</th>
              <th className="px-3 py-2.5 font-medium">Rol</th>
              <th className="px-3 py-2.5 font-medium">Carga (año activo)</th>
              <th className="px-3 py-2.5 font-medium">Último ingreso</th>
              <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((m) => {
              const esUnoMismo = m.id === yoId;
              const protegido = !puedeDirectivos && (m.rol === "COORDINATOR" || m.rol === "RECTOR");
              return (
                <tr key={m.id} className={`border-t border-line align-top ${m.activo ? "" : "bg-canvas text-muted"}`}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">
                      {m.apellidos} {m.nombres}
                      {esUnoMismo && <span className="ml-1.5 text-[11px] font-medium text-brand">(usted)</span>}
                    </p>
                    <p className="font-mono text-[11px] text-muted">
                      {m.tipoDocumento} {m.documento}
                    </p>
                    {m.email && <p className="text-[11px] text-muted">{m.email}</p>}
                    {editando === m.id && (
                      <div className="mt-3 rounded-xl border border-line bg-canvas p-3">
                        <FormAccion accion={editarMiembro} boton="Guardar cambios" limpiarAlGuardar={false}>
                          <input type="hidden" name="id" value={m.id} />
                          <CamposDatos m={m} puedeDirectivos={puedeDirectivos} esUnoMismo={esUnoMismo} />
                        </FormAccion>
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ESTILO_ROL[m.rol]}`}>{ROL_PERSONAL_LABEL[m.rol]}</span>
                    {!m.activo && <span className="mt-1 block text-[11px] font-semibold text-bad">Desactivado</span>}
                    {m.activo && m.debeCambiarPassword && <span className="mt-1 block text-[11px] text-warn">Clave temporal</span>}
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-soft">
                    {m.asignaciones > 0 ? `${m.asignaciones} asignatura${m.asignaciones === 1 ? "" : "s"}` : "—"}
                    {m.direccion && <span className="block text-muted">Director de {m.direccion}</span>}
                  </td>
                  <td className="px-3 py-3 text-xs text-muted">{fecha(m.ultimoAcceso)}</td>
                  <td className="px-4 py-3">
                    {protegido ? (
                      <p className="text-right text-[11px] text-muted">Solo coordinación la gestiona</p>
                    ) : (
                      <div className="flex flex-wrap items-start justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditando(editando === m.id ? null : m.id)}
                          aria-expanded={editando === m.id}
                          className="h-8 rounded-sm border border-line-strong bg-surface px-3 text-xs font-medium text-ink-soft hover:border-cielo hover:text-brand"
                        >
                          {editando === m.id ? "Cerrar" : "Editar"}
                        </button>
                        {!esUnoMismo && m.activo && (
                          <BotonConfirmado
                            accion={restablecerClaveMiembro}
                            campos={{ id: m.id }}
                            texto="Nueva clave"
                            pregunta="¿Generar clave temporal y cerrar sus sesiones?"
                            confirmar="Generar"
                          />
                        )}
                        {!esUnoMismo && (
                          <BotonConfirmado
                            accion={cambiarEstadoMiembro}
                            campos={{ id: m.id }}
                            texto={m.activo ? "Desactivar" : "Reactivar"}
                            pregunta={
                              m.activo
                                ? m.asignaciones > 0
                                  ? `Tiene ${m.asignaciones} asignatura(s): reasígnelas en Carga académica. ¿Desactivar?`
                                  : "No podrá ingresar. Sus registros se conservan. ¿Desactivar?"
                                : "¿Reactivar la cuenta?"
                            }
                            confirmar={m.activo ? "Desactivar" : "Reactivar"}
                            peligro={m.activo}
                          />
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  No hay personas con ese filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
