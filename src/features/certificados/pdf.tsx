import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Style } from "@react-pdf/types";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { DESEMPENO_LABEL, formatNota } from "@/lib/grading/calc";
import { appUrl } from "@/lib/correo";
import { fechaHora } from "@/features/portal/formato";
import { DECISION_LABEL } from "@/features/comision/tipos";
import { rellenar, segmentos } from "./plantillas";
import type { DatosCertificado } from "./server";

const LOGO_KORA = { data: readFileSync(path.join(process.cwd(), "public", "kora-logo-pdf.png")), format: "png" as const };
const C = { ink: "#0f172a", soft: "#334155", muted: "#64748b", line: "#cbd5e1", lineSoft: "#e2e8f0", navy: "#1e3a8a", band: "#f1f5f9", bad: "#b91c1c" };
/** Carta en puntos (la hoja membreteada se estira a la página completa). */
const CARTA = { ancho: 612, alto: 792 };

export type ImagenPdf = { data: Buffer; format: "png" | "jpg" };

const s = StyleSheet.create({
  page: { paddingHorizontal: 54, fontFamily: "Helvetica", fontSize: 10, color: C.ink, lineHeight: 1.45 },
  fondo: { position: "absolute", top: 0, left: 0, width: CARTA.ancho, height: CARTA.alto },
  membrete: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 8, borderBottomWidth: 1.5, borderBottomColor: C.navy },
  sello: { width: 48, height: 48, borderWidth: 0.75, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  selloTexto: { fontFamily: "Helvetica-Bold", fontSize: 15, color: C.navy },
  colegio: { fontFamily: "Helvetica-Bold", fontSize: 11, textTransform: "uppercase" },
  pequeno: { fontSize: 7.5, color: C.muted, marginTop: 1.5, lineHeight: 1.3 },
  numero: { alignItems: "flex-end" },
  numeroTexto: { fontFamily: "Helvetica-Bold", fontSize: 8, color: C.navy, letterSpacing: 0.5 },
  titulo: { marginTop: 18, textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 13, letterSpacing: 1.2 },
  subtitulo: { textAlign: "center", fontSize: 8.5, color: C.muted, marginTop: 2 },
  parrafo: { marginTop: 10, textAlign: "justify" },
  hace: { marginTop: 10, textAlign: "center", fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  b: { fontFamily: "Helvetica-Bold" },
  tabla: { marginTop: 8, borderWidth: 0.75, borderColor: C.line, fontSize: 8.5, lineHeight: 1.2 },
  cabecera: { flexDirection: "row", backgroundColor: C.navy, color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 7.5 },
  area: { backgroundColor: C.band, paddingVertical: 2, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 7, color: C.soft, textTransform: "uppercase", borderTopWidth: 0.75, borderTopColor: C.line },
  fila: { flexDirection: "row", borderTopWidth: 0.5, borderTopColor: C.lineSoft },
  cAsig: { flex: 1, paddingVertical: 2.5, paddingHorizontal: 6 },
  cIh: { width: 34, paddingVertical: 2.5, textAlign: "center" },
  cNota: { width: 54, paddingVertical: 2.5, textAlign: "center" },
  cDes: { width: 74, paddingVertical: 2.5, textAlign: "center" },
  firmas: { flexDirection: "row", gap: 36, marginTop: 40, paddingHorizontal: 12 },
  firma: { flex: 1, borderTopWidth: 0.75, borderTopColor: C.ink, paddingTop: 3, alignItems: "center" },
  verificacion: { marginTop: 14, borderWidth: 0.75, borderColor: C.line, borderStyle: "dashed", padding: 8, fontSize: 8, color: C.soft, lineHeight: 1.35 },
  codigo: { fontFamily: "Courier-Bold", fontSize: 11, letterSpacing: 1.5, color: C.ink },
  pie: { position: "absolute", bottom: 24, left: 54, right: 54, flexDirection: "row", justifyContent: "space-between", alignItems: "center", fontSize: 6.5, color: C.muted, borderTopWidth: 0.5, borderTopColor: C.lineSoft, paddingTop: 4 },
});

const sinTildes = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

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

/** Texto de la plantilla con los datos reemplazados y **negrita**. Vacío = no se dibuja. */
function Parrafo({ texto, d, style }: { texto: string; d: DatosCertificado; style: Style | Style[] }) {
  const final = rellenar(texto, d.valores).trim();
  if (!final) return null;
  return (
    <Text style={style}>
      {segmentos(final).map((seg, i) =>
        seg.b ? (
          <Text key={i} style={s.b}>
            {seg.t}
          </Text>
        ) : (
          seg.t
        ),
      )}
    </Text>
  );
}

function CertificadoPdf({ d, logo, membrete: hoja }: { d: DatosCertificado; logo: ImagenPdf | null; membrete: ImagenPdf | null }) {
  const { membrete: m, plantilla } = d;
  const c = plantilla.contenido;
  const conHoja = c.usarMembrete && hoja !== null;
  const verificar = `${appUrl()}/verificar/${d.codigo}`;
  const n = d.notas;
  const decimales = n?.escala.decimales ?? 1;
  const firmas = c.firmas.map((f) => ({ cargo: rellenar(f.cargo, d.valores), nombre: rellenar(f.nombre, d.valores) }));

  return (
    <Document title={`${rellenar(c.titulo, d.valores)} ${d.numero} — ${d.estudiante.nombre}`} author={m.nombre} creator="Kora · Plataforma de Gestión Académica" language="es-CO">
      <Page size="LETTER" style={[s.page, { paddingTop: conHoja ? c.margenSuperior : 32, paddingBottom: conHoja ? c.margenInferior : 52 }]}>
        {conHoja ? (
          // Hoja membreteada del colegio como fondo de cada página (su encabezado y pie quedan en los márgenes).
          // eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt
          <Image src={hoja} style={s.fondo} fixed />
        ) : (
          <View style={s.membrete} fixed>
            {logo ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf no admite alt
              <Image src={logo} style={{ width: 48, height: 48, objectFit: "contain" }} />
            ) : m.logoUrl?.startsWith("https://") ? (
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
                {[!m.resolucion?.includes(m.codigoDane) && `DANE ${m.codigoDane}`, m.nit && `NIT ${m.nit}`, m.direccion, m.telefono, `${m.municipio}, ${m.departamento}`]
                  .filter(Boolean)
                  .join("  ·  ")}
              </Text>
            </View>
            <View style={s.numero}>
              <Text style={s.numeroTexto}>{plantilla.base === "CONSTANCIA" ? "CONSTANCIA" : "CERTIFICADO"}</Text>
              <Text style={[s.b, { fontSize: 10 }]}>No. {d.numero}</Text>
            </View>
          </View>
        )}

        <Text style={[s.titulo, conHoja ? { marginTop: 0 } : {}]}>{rellenar(c.titulo, d.valores)}</Text>
        {plantilla.base === "CERTIFICADO_NOTAS" && <Text style={s.subtitulo}>Año lectivo {d.anio} · Decreto 1290 de 2009</Text>}

        <Parrafo texto={c.encabezado} d={d} style={s.parrafo} />
        <Parrafo texto={c.verbo} d={d} style={s.hace} />
        <Parrafo texto={c.cuerpo} d={d} style={s.parrafo} />

        {n && (
          <>
            <View style={s.tabla}>
              <View style={s.cabecera} fixed>
                <Text style={s.cAsig}>ÁREA / ASIGNATURA</Text>
                <Text style={s.cIh}>IH</Text>
                <Text style={s.cNota}>VALORACIÓN</Text>
                <Text style={s.cDes}>DESEMPEÑO</Text>
              </View>
              {n.areas.map((a) => (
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
              {[...n.escala.niveles]
                .reverse()
                .map((x) => `${DESEMPENO_LABEL[x.desempeno]} ${formatNota(x.desde, decimales)}–${formatNota(x.hasta, decimales)}`)
                .join(" · ")}
              . Nota mínima aprobatoria {formatNota(n.escala.aprobatoria, decimales)}. IH: intensidad horaria semanal.
            </Text>
            {n.decision && (
              <Text style={s.parrafo}>
                Resultado del año según la comisión de evaluación y promoción: <Text style={s.b}>{DECISION_LABEL[n.decision].toUpperCase()}</Text>.
              </Text>
            )}
          </>
        )}

        <Parrafo texto={c.cierre} d={d} style={s.parrafo} />

        {/* Firmas y verificación siempre juntas en la misma página. */}
        <View wrap={false}>
          {firmas.length > 0 && (
            <View style={s.firmas}>
              {firmas.map((f, i) => (
                <View key={i} style={s.firma}>
                  <Text style={s.b}>{f.nombre || " "}</Text>
                  <Text style={s.pequeno}>{f.cargo}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={s.verificacion}>
            <Text>
              {conHoja ? `Documento No. ${d.numero}. ` : ""}Verifique la autenticidad de este documento en <Text style={s.b}>{verificar}</Text> o ingresando el
              código:
            </Text>
            <Text style={s.codigo}>{d.codigo.replace(/(.{5})/, "$1 ")}</Text>
          </View>
        </View>

        {!conHoja && (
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
        )}
      </Page>
    </Document>
  );
}

/** `logo` y `membrete`: imágenes del colegio (solo se usan si la plantilla y el plan las piden). */
export function renderCertificadoPdf(d: DatosCertificado, imagenes: { logo?: ImagenPdf | null; membrete?: ImagenPdf | null } = {}): Promise<Buffer> {
  return renderToBuffer(<CertificadoPdf d={d} logo={d.hayLogo ? (imagenes.logo ?? null) : null} membrete={d.hayMembrete ? (imagenes.membrete ?? null) : null} />);
}
