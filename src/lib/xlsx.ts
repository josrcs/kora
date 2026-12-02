import "server-only";
import { crc32, deflateRawSync } from "node:zlib";

/**
 * Generador mínimo de hojas de cálculo .xlsx (Office Open XML) sin dependencias.
 *
 * Se escribe a mano para no sumar una librería con historial de vulnerabilidades
 * a un sistema con datos de menores: solo produce lo que Kora necesita (varias
 * hojas, encabezado en negrilla y fijo, anchos de columna, texto y números).
 * Los textos van como "inline strings"; los números, como números (Excel puede
 * sumarlos). Un documento con ceros a la izquierda (un NUIP) debe ir como texto.
 * Validado abriéndolo con Microsoft Excel (sin "reparar el libro").
 */

export type Celda = string | number | null | undefined;
export type Hoja = {
  nombre: string;
  columnas: { titulo: string; ancho?: number }[];
  filas: Celda[][];
};

const escapar = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Caracteres de control que XML 1.0 no admite.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

function columna(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** CSV: evita la inyección de fórmulas al abrirlo en Excel (=, +, -, @ al inicio de un texto). */
function textoSeguro(s: string) {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function celdaXml(valor: Celda, ref: string, estilo = 0): string {
  const s = estilo ? ` s="${estilo}"` : "";
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number" && Number.isFinite(valor)) return `<c r="${ref}"${s}><v>${valor}</v></c>`;
  // Un inlineStr nunca se evalúa como fórmula: no hace falta el prefijo anti-inyección del CSV.
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(String(valor))}</t></is></c>`;
}

function hojaXml(h: Hoja): string {
  const anchos = h.columnas
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho ?? Math.min(48, Math.max(10, c.titulo.length + 2))}" customWidth="1"/>`)
    .join("");
  const filas = [h.columnas.map((c) => c.titulo), ...h.filas]
    .map((fila, r) => `<row r="${r + 1}">${fila.map((v, c) => celdaXml(v, `${columna(c)}${r + 1}`, r === 0 ? 1 : 0)).join("")}</row>`)
    .join("");
  const ultima = `${columna(Math.max(0, h.columnas.length - 1))}${h.filas.length + 1}`;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${anchos}</cols><sheetData>${filas}</sheetData>` +
    (h.filas.length ? `<autoFilter ref="A1:${ultima}"/>` : "") +
    `</worksheet>`
  );
}

/** Nombre de hoja válido para Excel: máx. 31 caracteres, sin : \ / ? * [ ] y único. */
function nombresHoja(hojas: Hoja[]): string[] {
  const usados = new Set<string>();
  return hojas.map((h) => {
    const base = h.nombre.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Hoja";
    let nombre = base;
    for (let i = 2; usados.has(nombre.toLowerCase()); i++) nombre = `${base.slice(0, 28)} ${i}`;
    usados.add(nombre.toLowerCase());
    return nombre;
  });
}

export function crearXlsx(hojas: Hoja[]): Buffer {
  const nombres = nombresHoja(hojas);
  const archivos: [string, string][] = [
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
        `</Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
        nombres.map((n, i) => `<sheet name="${escapar(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
        `</sheets>` +
        // Rango con nombre oculto que usa el autofiltro de cada hoja.
        `<definedNames>${hojas
          .map((h, i) =>
            h.filas.length
              ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${escapar(nombres[i]).replace(/'/g, "''")}'!$A$1:$${columna(Math.max(0, h.columnas.length - 1))}$${h.filas.length + 1}</definedName>`
              : "",
          )
          .join("")}</definedNames></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
        `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>` +
        `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123A9C"/><bgColor indexed="64"/></patternFill></fill></fills>` +
        `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>` +
        `</styleSheet>`,
    ],
    ...hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)]),
  ];
  return zip(archivos.map(([n, c]) => [n, Buffer.from(c, "utf8")]));
}

/** ZIP con compresión deflate (formato PKZIP básico, sin ZIP64: hojas de hasta decenas de MB). */
function zip(archivos: [string, Buffer][]): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let offset = 0;
  for (const [nombre, datos] of archivos) {
    const n = Buffer.from(nombre, "utf8");
    const comprimido = deflateRawSync(datos);
    const crc = crc32(datos);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(0, 10); // hora y fecha
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(n.length, 26);
    local.writeUInt16LE(0, 28);
    locales.push(local, n, comprimido);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 12);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(datos.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    centrales.push(central, n);
    offset += 30 + n.length + comprimido.length;
  }
  const directorio = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(directorio.length, 12);
  fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, directorio, fin]);
}

/** Nombre de archivo ASCII seguro: "Consolidado 9°-A" → "consolidado-9-a". */
export function nombreArchivo(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

export function respuestaXlsx(buffer: Buffer, archivo: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombreArchivo(archivo)}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** CSV con BOM UTF-8 (Excel lo abre con tildes) y separador elegido. */
export function crearCsv(filas: Celda[][], separador = ";"): Buffer {
  const celda = (v: Celda) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "number" ? String(v) : textoSeguro(v);
    return /["\r\n]/.test(s) || s.includes(separador) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return Buffer.from("﻿" + filas.map((f) => f.map(celda).join(separador)).join("\r\n") + "\r\n", "utf8");
}
