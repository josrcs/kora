import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { DESEMPENO_LABEL, formatNota } from "@/lib/grading/calc";
import { appUrl } from "@/lib/correo";
import { TIPO_DOCUMENTO, fechaHora } from "@/features/portal/formato";
import { DECISION_LABEL } from "@/features/comision/tipos";
import type { DatosCertificado } from "./server";

const LOGO_KORA = {
  data: readFileSync(path.join(process.cwd(), "public", "kora-logo-pdf.png")),
  format: "png" as const,
};
const C = {
  ink: "#0f172a",
  soft: "#334155",
  muted: "#64748b",
  line: "#cbd5e1",
  lineSoft: "#e2e8f0",
  navy: "#1e3a8a",
  band: "#f1f5f9",
  bad: "#b91c1c",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 52,
    paddingHorizontal: 54,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: C.ink,
    lineHeight: 1.45,
  },
  membrete: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: C.navy,
  },
  sello: {
    width: 48,
    height: 48,
    borderWidth: 0.75,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  selloTexto: { fontFamily: "Helvetica-Bold", fontSize: 15, color: C.navy },
  colegio: {
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
    textTransform: "uppercase",
  },
  pequeno: { fontSize: 7.5, color: C.muted, marginTop: 1.5, lineHeight: 1.3 },
  numero: { alignItems: "flex-end" },
  numeroTexto: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    color: C.navy,
    letterSpacing: 0.5,
  },
  titulo: {
    marginTop: 18,
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    fontSize: 13,
    letterSpacing: 1.2,
  },
  subtitulo: {
    textAlign: "center",
    fontSize: 8.5,
    color: C.muted,
    marginTop: 2,
  },
  parrafo: { marginTop: 10, textAlign: "justify" },
  hace: {
    marginTop: 10,
    textAlign: "center",
    fontFamily: "Helvetica-Bold",
    letterSpacing: 1,
  },
  b: { fontFamily: "Helvetica-Bold" },
  tabla: {
    marginTop: 8,
    borderWidth: 0.75,
    borderColor: C.line,
    fontSize: 8.5,
    lineHeight: 1.2,
  },
  cabecera: {
    flexDirection: "row",
    backgroundColor: C.navy,
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
    fontSize: 7.5,
  },
  area: {
    backgroundColor: C.band,
    paddingVertical: 2,
    paddingHorizontal: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    color: C.soft,
    textTransform: "uppercase",
    borderTopWidth: 0.75,
    borderTopColor: C.line,
  },
  fila: {
    flexDirection: "row",
    borderTopWidth: 0.5,
    borderTopColor: C.lineSoft,
  },
  cAsig: { flex: 1, paddingVertical: 2.5, paddingHorizontal: 6 },
  cIh: { width: 34, paddingVertical: 2.5, textAlign: "center" },
  cNota: { width: 54, paddingVertical: 2.5, textAlign: "center" },
  cDes: { width: 74, paddingVertical: 2.5, textAlign: "center" },
  firmas: {
    flexDirection: "row",
    gap: 48,
    marginTop: 40,
    paddingHorizontal: 12,
  },
  firma: {
    flex: 1,
    borderTopWidth: 0.75,
    borderTopColor: C.ink,
    paddingTop: 3,
    alignItems: "center",
  },
  verificacion: {
    marginTop: 14,
    borderWidth: 0.75,
    borderColor: C.line,
    borderStyle: "dashed",
    padding: 8,
    fontSize: 8,
    color: C.soft,
    lineHeight: 1.35,
  },
  codigo: {
    fontFamily: "Courier-Bold",
    fontSize: 11,
    letterSpacing: 1.5,
    color: C.ink,
  },
  pie: {
    position: "absolute",
    bottom: 24,
    left: 54,
    right: 54,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 6.5,
    color: C.muted,
    borderTopWidth: 0.5,
    borderTopColor: C.lineSoft,
    paddingTop: 4,
  },
});

const JORNADA: Record<string, string> = {
  MANANA: "mañana",
  TARDE: "tarde",
  NOCHE: "noche",
  UNICA: "única",
  FIN_DE_SEMANA: "fin de semana",
};

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

function iniciales(nombre: string) {
  return (
    nombre
      .replace(/\b(Institución|Educativa|Distrital|Departamental|Técnica|Colegio|IED|IE|de|del|la|las|los|y)\b/gi, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "IE"
  );
}

/** "a los un (1) día del mes de diciembre de 2026" → forma usual de los certificados colombianos. */
function fechaExpedicion(iso: string) {
  const f = new Date(iso);
  const dia = Number(
    f.toLocaleDateString("en-US", {
      day: "numeric",
      timeZone: "America/Bogota",
    }),
  );
  const mes = f.toLocaleDateString("es-CO", {
    month: "long",
    timeZone: "America/Bogota",
  });
  const anio = f.toLocaleDateString("en-US", {
    year: "numeric",
    timeZone: "America/Bogota",
  });
  return `${dia === 1 ? "al primer día" : `a los ${dia} días`} del mes de ${mes} de ${anio}`;
}

function CertificadoPdf({ d }: { d: DatosCertificado }) {
  const { membrete: m, estudiante: e } = d;
  const esConstancia = d.tipo === "CONSTANCIA";
  const doc = `${TIPO_DOCUMENTO[e.tipoDocumento] ?? e.tipoDocumento} No. ${e.documento}`;
  const verificar = `${appUrl()}/verificar/${d.codigo}`;
  const n = d.notas;
  const decimales = n?.escala.decimales ?? 1;
  const enCurso = n ? n.periodosCerrados.length < n.periodosTotales : false;

  return (
    <Document
      title={`${esConstancia ? "Constancia de estudio" : "Certificado de estudios"} ${d.numero} — ${e.nombre}`}
      author={m.nombre}
      creator="Kora · Plataforma de Gestión Académica"
      language="es-CO"
    >
      <Page size="LETTER" style={s.page}>
        <View style={s.membrete} fixed>
          {m.logoUrl?.startsWith("https://") ? (
            // eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt
            <Image src={m.logoUrl} style={{ width: 48, height: 48, objectFit: "contain" }} />
          ) : (
            <View style={s.sello}>
              <Text style={s.selloTexto}>{iniciales(m.nombre)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={s.colegio}>{m.nombre}</Text>
            {m.resolucion && <Text style={s.pequeno}>{m.resolucion}</Text>}
            <Text style={s.pequeno}>
              {[
                !m.resolucion?.includes(m.codigoDane) && `DANE ${m.codigoDane}`,
                m.nit && `NIT ${m.nit}`,
                m.direccion,
                m.telefono,
                `${m.municipio}, ${m.departamento}`,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </Text>
          </View>
          <View style={s.numero}>
            <Text style={s.numeroTexto}>{esConstancia ? "CONSTANCIA" : "CERTIFICADO"}</Text>
            <Text style={[s.b, { fontSize: 10 }]}>No. {d.numero}</Text>
          </View>
        </View>

        <Text style={s.titulo}>{esConstancia ? "CONSTANCIA DE ESTUDIO" : "CERTIFICADO DE ESTUDIOS"}</Text>
        {!esConstancia && <Text style={s.subtitulo}>Año lectivo {d.anio} · Decreto 1290 de 2009</Text>}

        <Text style={s.parrafo}>
          {d.rector ? (
            <>
              El(la) suscrito(a) rector(a) de la <Text style={s.b}>{m.nombre}</Text>
            </>
          ) : (
            <>
              La <Text style={s.b}>{m.nombre}</Text>
            </>
          )}
          , con código DANE {m.codigoDane}, en uso de sus facultades legales,
        </Text>
        <Text style={s.hace}>{esConstancia ? "HACE CONSTAR" : "CERTIFICA"}</Text>

        {esConstancia ? (
          <Text style={s.parrafo}>
            Que <Text style={s.b}>{e.nombre.toUpperCase()}</Text>, identificado(a) con {doc}, se encuentra matriculado(a) en esta institución en el grado{" "}
            <Text style={s.b}>{e.grado}</Text> (curso {e.grupo}), jornada {JORNADA[e.jornada] ?? e.jornada.toLowerCase()}, del año lectivo {d.anio}, y asiste
            regularmente a clases.
          </Text>
        ) : (
          <>
            <Text style={s.parrafo}>
              Que <Text style={s.b}>{e.nombre.toUpperCase()}</Text>, identificado(a) con {doc}, {enCurso ? "cursa" : "cursó"} en esta institución el grado{" "}
              <Text style={s.b}>{e.grado}</Text> (curso {e.grupo}, jornada {JORNADA[e.jornada] ?? e.jornada.toLowerCase()}) del año lectivo {d.anio}
              {e.estado === "RETIRADA" && e.fechaRetiro ? `, hasta su retiro el ${e.fechaRetiro}` : ""}, con las siguientes valoraciones
              {enCurso ? ` acumuladas a la fecha (${n!.periodosCerrados.map((p) => p.nombre).join(", ")} de ${n!.periodosTotales} periodos)` : " finales"}:
            </Text>
            <View style={s.tabla}>
              <View style={s.cabecera} fixed>
                <Text style={s.cAsig}>ÁREA / ASIGNATURA</Text>
                <Text style={s.cIh}>IH</Text>
                <Text style={s.cNota}>VALORACIÓN</Text>
                <Text style={s.cDes}>DESEMPEÑO</Text>
              </View>
              {n!.areas.map((a) => (
                <View key={a.nombre}>
                  {/* Área con una sola asignatura: una fila (el área en pequeño si se llama distinto). */}
                  {a.filas.length > 1 && (
                    <Text style={s.area} minPresenceAhead={24}>
                      {a.nombre}
                    </Text>
                  )}
                  {a.filas.map((f) => (
                    <View key={f.asignatura} style={s.fila} wrap={false}>
                      <Text style={s.cAsig}>
                        {f.asignatura}
                        {a.filas.length === 1 && sinTildes(a.nombre) !== sinTildes(f.asignatura) && (
                          <Text style={{ fontSize: 6.5, color: C.muted }}>{`   ${a.nombre.toUpperCase()}`}</Text>
                        )}
                      </Text>
                      <Text style={[s.cIh, { color: C.muted }]}>{f.intensidadHoraria}</Text>
                      <Text style={[s.cNota, s.b]}>{f.nota === null ? "—" : formatNota(f.nota, decimales)}</Text>
                      <Text style={[s.cDes, f.desempeno === "BAJO" ? { color: C.bad, fontFamily: "Helvetica-Bold" } : {}]}>
                        {f.desempeno ? DESEMPENO_LABEL[f.desempeno] : "Sin valoración"}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
            <Text style={[s.pequeno, { marginTop: 4 }]}>
              Escala de valoración institucional (Decreto 1290 de 2009, art. 5):{" "}
              {[...n!.escala.niveles]
                .reverse()
                .map((x) => `${DESEMPENO_LABEL[x.desempeno]} ${formatNota(x.desde, decimales)}–${formatNota(x.hasta, decimales)}`)
                .join(" · ")}
              . Nota mínima aprobatoria {formatNota(n!.escala.aprobatoria, decimales)}. IH: intensidad horaria semanal.
            </Text>
            {n!.decision && (
              <Text style={s.parrafo}>
                Resultado del año según la comisión de evaluación y promoción: <Text style={s.b}>{DECISION_LABEL[n!.decision].toUpperCase()}</Text>.
              </Text>
            )}
          </>
        )}

        <Text style={s.parrafo}>
          {/^a quien interese$/i.test(d.destino.trim()) ? (
            "La presente se expide a quien interese"
          ) : (
            <>
              La presente se expide con destino a <Text style={s.b}>{d.destino}</Text>
            </>
          )}
          , en {m.municipio} ({m.departamento}), {fechaExpedicion(d.expedido)}.
        </Text>

        {/* Firmas y verificación siempre juntas en la misma página. */}
        <View wrap={false}>
          <View style={s.firmas}>
            <View style={s.firma}>
              <Text style={s.b}>{d.rector ?? " "}</Text>
              <Text style={s.pequeno}>Rector(a)</Text>
            </View>
            <View style={s.firma}>
              <Text style={s.b}>{d.emisor.nombre}</Text>
              <Text style={s.pequeno}>
                {d.emisor.rol === "ADMIN" ? "Secretaría académica" : d.emisor.rol === "RECTOR" ? "Rectoría" : "Coordinación académica"}
              </Text>
            </View>
          </View>

          <View style={s.verificacion}>
            <Text>
              Verifique la autenticidad de este documento en <Text style={s.b}>{verificar}</Text> o ingresando el código:
            </Text>
            <Text style={s.codigo}>{d.codigo.replace(/(.{5})/, "$1 ")}</Text>
          </View>
        </View>

        <View style={s.pie} fixed>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt */}
            <Image src={LOGO_KORA} style={{ width: 46, height: 14, objectFit: "contain" }} />
            <Text>
              No. {d.numero} · Expedido el {fechaHora(d.expedido)}
            </Text>
          </View>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderCertificadoPdf(d: DatosCertificado): Promise<Buffer> {
  return renderToBuffer(<CertificadoPdf d={d} />);
}
