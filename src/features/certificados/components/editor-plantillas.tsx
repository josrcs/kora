"use client";

import { useRef, useState, useTransition } from "react";
import { BotonConfirmado, btnPrimario, btnSecundario, btnTexto, campo, etiqueta, Resultado } from "@/components/formularios";
import { BASES, MARCADORES, marcadoresDesconocidos, type ContenidoPlantilla, type PlantillaCompleta } from "../plantillas";
import { cambiarActivaPlantilla, eliminarPlantilla, guardarPlantilla, type EstadoPlantilla } from "../actions/plantillas";
import { aBase64Url } from "@/lib/texto";

type Borrador = { id?: string; nombre: string; base: PlantillaCompleta["base"]; soloVigentes: boolean; contenido: ContenidoPlantilla };
type CampoTexto = "titulo" | "encabezado" | "verbo" | "cuerpo" | "cierre";

export function EditorPlantillas({ plantillas, hayMembrete }: { plantillas: PlantillaCompleta[]; hayMembrete: boolean }) {
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [estado, setEstado] = useState<EstadoPlantilla>({ ok: false, error: null });
  const [pendiente, iniciar] = useTransition();
  // Último campo de texto con el foco y su cursor: ahí se insertan los datos automáticos.
  const foco = useRef<{ campo: CampoTexto | `firma-${number}-${"cargo" | "nombre"}`; el: HTMLInputElement | HTMLTextAreaElement } | null>(null);

  const abrir = (p: PlantillaCompleta, duplicar: boolean) => {
    setEstado({ ok: false, error: null });
    setBorrador({
      id: duplicar ? undefined : p.id,
      nombre: duplicar ? p.nombre.replace(/\s*\(Kora\)$/, "") + (p.propia ? " (copia)" : "") : p.nombre,
      base: p.base,
      soloVigentes: p.soloVigentes,
      contenido: structuredClone(p.contenido),
    });
  };

  const setC = <K extends keyof ContenidoPlantilla>(k: K, v: ContenidoPlantilla[K]) =>
    setBorrador((b) => (b ? { ...b, contenido: { ...b.contenido, [k]: v } } : b));

  const insertar = (marcador: string) => {
    const f = foco.current;
    if (!f || !borrador) return;
    const { el } = f;
    const ini = el.selectionStart ?? el.value.length;
    const fin = el.selectionEnd ?? ini;
    const nuevo = el.value.slice(0, ini) + `{{${marcador}}}` + el.value.slice(fin);
    if (f.campo.startsWith("firma-")) {
      const [, i, k] = f.campo.split("-");
      setC(
        "firmas",
        borrador.contenido.firmas.map((x, j) => (j === Number(i) ? { ...x, [k]: nuevo } : x)),
      );
    } else {
      setC(f.campo as CampoTexto, nuevo);
    }
    requestAnimationFrame(() => {
      el.focus();
      const pos = ini + marcador.length + 4;
      el.setSelectionRange(pos, pos);
    });
  };

  const guardar = () =>
    borrador &&
    iniciar(async () => {
      const r = await guardarPlantilla(borrador);
      setEstado(r);
      if (r.ok && r.id) setBorrador((b) => (b ? { ...b, id: r.id } : b));
    });

  /** Recuerda el último campo con el foco (marcado con data-campo) para insertar ahí los datos automáticos. */
  const alEnfocar = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.target;
    if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.dataset.campo) {
      foco.current = { campo: el.dataset.campo as CampoTexto, el };
    }
  };

  const desconocidos = borrador
    ? [
        ...new Set(
          [
            borrador.contenido.titulo,
            borrador.contenido.encabezado,
            borrador.contenido.verbo,
            borrador.contenido.cuerpo,
            borrador.contenido.cierre,
            ...borrador.contenido.firmas.flatMap((f) => [f.cargo, f.nombre]),
          ].flatMap(marcadoresDesconocidos),
        ),
      ]
    : [];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface shadow-sm">
        <h2 className="border-b border-line px-5 py-3 font-semibold tracking-tight">Plantillas</h2>
        <ul className="divide-y divide-line">
          {plantillas.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 ${borrador?.id === p.id ? "bg-brand-soft/50" : ""}`}>
              <span className="min-w-48 flex-1">
                <span className={`font-medium ${p.activo ? "" : "text-muted line-through"}`}>{p.nombre}</span>
                <span className="block text-[11px] text-muted">
                  {p.base === "CERTIFICADO_NOTAS" ? "Con tabla de valoraciones" : "Solo texto"}
                  {p.soloVigentes && " · solo matrícula vigente"}
                  {!p.propia && " · original de Kora (no se edita)"}
                  {!p.activo && " · desactivada"}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1">
                {p.propia ? (
                  <>
                    <button type="button" onClick={() => abrir(p, false)} className={btnSecundario}>
                      Editar
                    </button>
                    <BotonConfirmado
                      accion={cambiarActivaPlantilla}
                      campos={{ id: p.id, activo: p.activo ? "no" : "si" }}
                      texto={p.activo ? "Desactivar" : "Activar"}
                      pregunta={p.activo ? "¿No ofrecerla al expedir?" : "¿Ofrecerla al expedir?"}
                      confirmar={p.activo ? "Desactivar" : "Activar"}
                    />
                    <BotonConfirmado
                      accion={eliminarPlantilla}
                      campos={{ id: p.id }}
                      texto="Eliminar"
                      pregunta="¿Eliminar la plantilla?"
                      confirmar="Eliminar"
                      peligro
                    />
                  </>
                ) : null}
                <button type="button" onClick={() => abrir(p, true)} className={btnTexto}>
                  Duplicar
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {borrador && (
        <section onFocus={alEnfocar} className="space-y-3 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold tracking-tight">{borrador.id ? "Editar plantilla" : "Nueva plantilla"}</h2>
            <button type="button" onClick={() => setBorrador(null)} className={btnTexto}>
              Cerrar
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={etiqueta}>
              Nombre de la plantilla
              <input
                value={borrador.nombre}
                maxLength={80}
                onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })}
                className={campo}
                placeholder="Constancia de buena conducta"
              />
            </label>
            <label className={etiqueta}>
              Tipo
              <select value={borrador.base} onChange={(e) => setBorrador({ ...borrador, base: e.target.value as Borrador["base"] })} className={campo}>
                {Object.entries(BASES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={borrador.soloVigentes}
              onChange={(e) => setBorrador({ ...borrador, soloVigentes: e.target.checked })}
              className="size-4 accent-brand"
            />
            Solo para estudiantes con matrícula vigente este año
          </label>

          <div className="rounded-xl border border-line bg-canvas px-3 py-2">
            <p className="text-[11px] font-medium text-ink-soft">
              Datos automáticos: haga clic en un campo y luego en el dato para insertarlo. Use **asteriscos dobles** para la negrita.
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {MARCADORES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.texto}
                  // mousedown: insertar sin quitarle el foco al campo
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertar(m.id);
                  }}
                  className="rounded-md border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-soft hover:border-cielo hover:text-brand"
                >
                  {`{{${m.id}}}`}
                </button>
              ))}
            </div>
          </div>

          <label className={etiqueta}>
            Título
            <input value={borrador.contenido.titulo} maxLength={80} onChange={(e) => setC("titulo", e.target.value)} data-campo="titulo" className={campo} />
          </label>
          <label className={etiqueta}>
            Encabezado (quién certifica)
            <textarea
              value={borrador.contenido.encabezado}
              maxLength={600}
              rows={2}
              onChange={(e) => setC("encabezado", e.target.value)}
              data-campo="encabezado"
              className={`${campo} h-auto py-1.5 leading-5`}
            />
          </label>
          <label className={`${etiqueta} max-w-xs`}>
            Palabra central (HACE CONSTAR, CERTIFICA…)
            <input value={borrador.contenido.verbo} maxLength={40} onChange={(e) => setC("verbo", e.target.value)} data-campo="verbo" className={campo} />
          </label>
          <label className={etiqueta}>
            Cuerpo{" "}
            {borrador.base === "CERTIFICADO_NOTAS" && <span className="font-normal text-muted">(la tabla de valoraciones va después de este texto)</span>}
            <textarea
              value={borrador.contenido.cuerpo}
              maxLength={4000}
              rows={6}
              onChange={(e) => setC("cuerpo", e.target.value)}
              data-campo="cuerpo"
              className={`${campo} h-auto py-1.5 leading-5`}
            />
          </label>
          <label className={etiqueta}>
            Cierre
            <textarea
              value={borrador.contenido.cierre}
              maxLength={800}
              rows={2}
              onChange={(e) => setC("cierre", e.target.value)}
              data-campo="cierre"
              className={`${campo} h-auto py-1.5 leading-5`}
            />
          </label>

          <fieldset className="space-y-2">
            <legend className={etiqueta}>Firmas (hasta 3)</legend>
            {borrador.contenido.firmas.map((f, i) => (
              <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  aria-label={`Cargo de la firma ${i + 1}`}
                  value={f.cargo}
                  maxLength={60}
                  onChange={(e) =>
                    setC(
                      "firmas",
                      borrador.contenido.firmas.map((x, j) => (j === i ? { ...x, cargo: e.target.value } : x)),
                    )
                  }
                  data-campo={`firma-${i}-cargo`}
                  className={campo}
                  placeholder="Cargo"
                />
                <input
                  aria-label={`Nombre de la firma ${i + 1}`}
                  value={f.nombre}
                  maxLength={80}
                  onChange={(e) =>
                    setC(
                      "firmas",
                      borrador.contenido.firmas.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)),
                    )
                  }
                  data-campo={`firma-${i}-nombre`}
                  className={campo}
                  placeholder="Nombre o {{rector}}"
                />
                <button
                  type="button"
                  onClick={() =>
                    setC(
                      "firmas",
                      borrador.contenido.firmas.filter((_, j) => j !== i),
                    )
                  }
                  className={`${btnTexto} hover:text-bad`}
                >
                  Quitar
                </button>
              </div>
            ))}
            {borrador.contenido.firmas.length < 3 && (
              <button
                type="button"
                onClick={() => setC("firmas", [...borrador.contenido.firmas, { cargo: "Secretaría académica", nombre: "{{emisor}}" }])}
                className={btnSecundario}
              >
                + Agregar firma
              </button>
            )}
          </fieldset>

          <fieldset className="space-y-2 rounded-xl border border-line px-3 py-2.5">
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={borrador.contenido.usarMembrete}
                disabled={!hayMembrete}
                onChange={(e) => setC("usarMembrete", e.target.checked)}
                className="size-4 accent-brand"
              />
              Usar la hoja membreteada del colegio como fondo {!hayMembrete && <span className="text-xs text-muted">(súbala primero, a la derecha)</span>}
            </label>
            {borrador.contenido.usarMembrete && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={etiqueta}>
                  Espacio para el encabezado de la hoja (puntos)
                  <input
                    type="number"
                    min={30}
                    max={320}
                    value={borrador.contenido.margenSuperior}
                    onChange={(e) => setC("margenSuperior", Number(e.target.value))}
                    className={campo}
                  />
                </label>
                <label className={etiqueta}>
                  Espacio para el pie de la hoja (puntos)
                  <input
                    type="number"
                    min={30}
                    max={260}
                    value={borrador.contenido.margenInferior}
                    onChange={(e) => setC("margenInferior", Number(e.target.value))}
                    className={campo}
                  />
                </label>
                <p className="text-[11px] text-muted sm:col-span-2">
                  72 puntos = 1 pulgada (2,54 cm). Ajústelos con la vista previa hasta que el texto no pise el membrete.
                </p>
              </div>
            )}
          </fieldset>

          {desconocidos.length > 0 && (
            <p role="alert" className="text-xs text-bad">
              Estos datos no existen: {desconocidos.map((d) => `{{${d}}}`).join(", ")}. Use los de la lista.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={guardar} disabled={pendiente || desconocidos.length > 0} className={btnPrimario}>
              {pendiente ? "Guardando…" : borrador.id ? "Guardar cambios" : "Crear plantilla"}
            </button>
            <a
              href={`/admin/certificados/plantillas/vista-previa?p=${aBase64Url({ nombre: borrador.nombre, base: borrador.base, contenido: borrador.contenido })}`}
              target="_blank"
              rel="noopener"
              className={`${btnSecundario} inline-flex items-center`}
            >
              Vista previa (PDF)
            </a>
          </div>
          <Resultado estado={estado} />
        </section>
      )}
    </div>
  );
}
