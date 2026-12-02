import { DesempenoBadge } from "@/components/desempeno-badge";
import { DESEMPENO_LABEL, formatNota, reprueba } from "@/lib/notas/calc";
import { SelloInstitucion } from "@/components/sello-institucion";
import { fechaLarga } from "@/lib/fechas";
import { TIPO_DOCUMENTO } from "@/lib/etiquetas";
import type { BoletinData } from "../types";
import { nombreFirma } from "@/features/documentos/boletin";

/** El boletín en pantalla: misma información y orden que el PDF, con apariencia de documento. */
export function BoletinDocumento({ data }: { data: BoletinData }) {
  const { membrete, estudiante, periodo, escala, resumen, diseno } = data;
  const d = escala.decimales;
  const ver = diseno.mostrar;
  const periodosPublicados = ver.periodosAnteriores ? data.periodosPublicados : data.periodosPublicados.filter((p) => p.id === periodo.id);
  const firmas = diseno.firmas.map((f) => ({ cargo: f.cargo, nombre: nombreFirma(f.nombre, { director: estudiante.director, ...data.directivos }) }));

  return (
    <article className="mx-auto max-w-5xl rounded-sm border border-line bg-surface">
      {/* Membrete */}
      <header className="flex items-start gap-4 border-b-2 px-6 py-5" style={{ borderBottomColor: diseno.color }}>
        <SelloInstitucion nombre={membrete.nombre} logoUrl={data.logoPropio ? "/archivos/logo" : membrete.logoUrl} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold uppercase tracking-tight">{membrete.nombre}</p>
          {membrete.resolucion && <p className="text-xs text-muted">{membrete.resolucion}</p>}
          <p className="text-xs text-muted">
            {[membrete.direccion, membrete.telefono, `${membrete.municipio}, ${membrete.departamento}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: diseno.color }}>
            {diseno.titulo}
          </p>
          <p className="font-semibold">{periodo.nombre}</p>
          <p className="text-xs text-muted">Año lectivo {data.anio}</p>
        </div>
      </header>

      {/* Datos del estudiante */}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 border-b border-line px-6 py-4 sm:grid-cols-4">
        <Dato etiqueta="Estudiante" valor={estudiante.nombre} ancho />
        <Dato etiqueta="Documento" valor={`${TIPO_DOCUMENTO[estudiante.tipoDocumento] ?? estudiante.tipoDocumento} ${estudiante.documento}`} />
        <Dato etiqueta="Grado y grupo" valor={`${estudiante.grado} · ${estudiante.grupo}`} />
        <Dato etiqueta="Jornada" valor={estudiante.jornada} />
        <Dato etiqueta="Director(a) de grupo" valor={estudiante.director ?? "—"} ancho />
        <Dato etiqueta="Periodo" valor={`${periodo.porcentaje}% del año · ${fechaLarga(periodo.fechaInicio)} – ${fechaLarga(periodo.fechaFin)}`} ancho />
      </dl>

      {/* Calificaciones */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-[13px]">
          <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wider text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="px-6 py-2 text-left font-medium">
                Asignatura
              </th>
              {ver.intensidad && (
                <th scope="col" className="w-12 px-2 py-2 text-center font-medium" title="Intensidad horaria semanal">
                  IH
                </th>
              )}
              {periodosPublicados.map((p) => (
                <th key={p.id} scope="col" className="w-12 px-2 py-2 text-center font-medium" title={p.nombre}>
                  P{p.numero}
                </th>
              ))}
              <th scope="col" className="w-24 px-2 py-2 text-center font-medium">
                Desempeño
              </th>
              {ver.fallas && (
                <th scope="col" className="w-14 px-2 py-2 text-center font-medium" title="Horas de inasistencia en el periodo">
                  Fallas
                </th>
              )}
              {ver.acumulado && (
                <th scope="col" className="w-16 px-2 py-2 pr-6 text-center font-medium" title="Ponderado de los periodos publicados">
                  Acum.
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {data.areas.map((area) => (
              <AreaFilas key={area.nombre} area={area} data={data} periodosPublicados={periodosPublicados} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Resumen y escala */}
      <div className="grid gap-4 border-t border-line px-6 py-4 sm:grid-cols-2">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
          {ver.resumen && (
            <>
              <dt className="text-muted">Promedio del periodo</dt>
              <dd className="font-mono font-semibold tabular-nums">{resumen.promedio === null ? "—" : formatNota(resumen.promedio, 2)}</dd>
              <dt className="text-muted">Asignaturas en desempeño bajo</dt>
              <dd className={`font-mono font-semibold tabular-nums ${resumen.enBajo ? "text-bad" : ""}`}>{resumen.enBajo}</dd>
              <dt className="text-muted">Fallas del periodo (horas)</dt>
              <dd className="font-mono font-semibold tabular-nums">{resumen.fallas}</dd>
            </>
          )}
          {ver.convivencia && (
            <>
              <dt className="font-medium text-brand">Nota de convivencia</dt>
              <dd className={`font-mono font-semibold tabular-nums ${data.convivencia.desempeno === "BAJO" ? "text-bad" : "text-brand"}`}>
                {data.convivencia.nota === null ? "—" : formatNota(data.convivencia.nota, d)}
                {data.convivencia.desempeno && <span className="ml-1.5 font-sans text-xs font-medium">({DESEMPENO_LABEL[data.convivencia.desempeno]})</span>}
              </dd>
              {data.convivencia.observacion && <dd className="col-span-2 text-xs text-ink-soft">Convivencia: {data.convivencia.observacion}</dd>}
            </>
          )}
          {resumen.sinNota > 0 && (
            <>
              <dt className="text-muted">Asignaturas sin calificación</dt>
              <dd className="font-mono font-semibold tabular-nums text-warn">{resumen.sinNota}</dd>
            </>
          )}
        </dl>
        {ver.escala && (
          <div className="text-xs leading-5 text-muted">
            <p className="font-medium text-ink-soft">Escala de valoración (Decreto 1290 de 2009)</p>
            <p>
              {[...escala.niveles]
                .reverse()
                .map((n) => `${DESEMPENO_LABEL[n.desempeno]} ${formatNota(n.desde, d)}–${formatNota(n.hasta, d)}`)
                .join(" · ")}
            </p>
            <p>Nota mínima aprobatoria: {formatNota(escala.aprobatoria, d)}</p>
          </div>
        )}
      </div>

      {diseno.mensaje && (
        <p className="mx-6 mb-4 border-l-2 pl-3 text-xs leading-5 whitespace-pre-line text-ink-soft" style={{ borderLeftColor: diseno.color }}>
          {diseno.mensaje}
        </p>
      )}
      {firmas.length > 0 && (
        <div className="grid gap-6 border-t border-line px-6 pt-10 pb-5 sm:grid-cols-3">
          {firmas.map((f, i) => (
            <div key={i} className="border-t border-ink pt-1 text-center text-xs">
              <p className="font-semibold">{f.nombre || " "}</p>
              <p className="text-muted">{f.cargo}</p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

function AreaFilas({
  area,
  data,
  periodosPublicados,
}: {
  area: BoletinData["areas"][number];
  data: BoletinData;
  periodosPublicados: BoletinData["periodosPublicados"];
}) {
  const { escala, periodo } = data;
  const ver = data.diseno.mostrar;
  const d = escala.decimales;
  const columnas = periodosPublicados.length + 2 + Number(ver.intensidad) + Number(ver.fallas) + Number(ver.acumulado);
  return (
    <>
      <tr className="border-b border-line bg-slate-50/60">
        <th colSpan={columnas} scope="rowgroup" className="px-6 py-1.5 text-left text-[11px] font-medium uppercase tracking-wider text-ink-soft">
          {area.nombre}
        </th>
      </tr>
      {area.filas.map((f) => (
        <tr key={f.asignatura} className="border-b border-line align-top">
          <td className="px-6 py-2.5">
            <p className="font-medium">{f.asignatura}</p>
            {ver.docente && <p className="text-xs text-muted">{f.docente}</p>}
            {ver.logros && f.logros.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-xs leading-5 text-ink-soft">
                {f.logros.map((l) => (
                  <li key={l.codigo} className="flex gap-2">
                    <span className="w-6 shrink-0 font-mono text-muted">{l.codigo}</span>
                    <span>{l.descripcion}</span>
                  </li>
                ))}
              </ul>
            )}
            {ver.observaciones && f.observacion && <p className="mt-1.5 text-xs text-ink-soft italic">Observación: {f.observacion}</p>}
          </td>
          {ver.intensidad && <td className="px-2 py-2.5 text-center font-mono text-muted tabular-nums">{f.intensidadHoraria}</td>}
          {periodosPublicados.map((p) => {
            const n = f.notas[p.id];
            const actual = p.id === periodo.id;
            return (
              <td
                key={p.id}
                className={`px-2 py-2.5 text-center font-mono tabular-nums ${actual ? "font-semibold" : "text-ink-soft"} ${
                  n !== null && reprueba(n, escala) ? "text-bad" : ""
                }`}
              >
                {n === null ? "—" : formatNota(n, d)}
              </td>
            );
          })}
          <td className="px-2 py-2.5 text-center">
            {f.nota === null ? <span className="text-xs text-warn">Sin nota</span> : <DesempenoBadge desempeno={f.desempeno} />}
          </td>
          {ver.fallas && <td className="px-2 py-2.5 text-center font-mono tabular-nums">{f.fallas || "—"}</td>}
          {ver.acumulado && (
            <td className={`px-2 py-2.5 pr-6 text-center font-mono tabular-nums ${f.acumulado !== null && reprueba(f.acumulado, escala) ? "text-bad" : ""}`}>
              {f.acumulado === null ? "—" : formatNota(f.acumulado, d)}
            </td>
          )}
        </tr>
      ))}
    </>
  );
}

function Dato({ etiqueta, valor, ancho }: { etiqueta: string; valor: string; ancho?: boolean }) {
  return (
    <div className={ancho ? "col-span-2" : ""}>
      <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{etiqueta}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}
