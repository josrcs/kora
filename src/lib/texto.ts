/**
 * Utilidades de texto compartidas. Puro: sirve en cliente y servidor
 * (salvo `desdeBase64Url`, que usa Buffer y es solo del servidor).
 */

/** "Peña Ñáñez" → "pena nanez": minúsculas sin tildes, para buscar y comparar. */
export function sinTildes(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/** Palabras que no cuentan para las iniciales de un colegio. */
const SIN_INICIAL = /\b(Institución|Educativa|Distrital|Departamental|Técnica|Industrial|Colegio|IED|IE|de|del|la|las|los|y)\b/gi;

/** Sello de un colegio sin logo: "Institución Educativa Distrital Los Almendros" → "A". */
export function inicialesColegio(nombre: string): string {
  return (
    nombre
      .replace(SIN_INICIAL, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("") || "IE"
  );
}

/** Nombre de archivo ASCII seguro: "Consolidado 9°-A" → "consolidado-9-a". */
export function nombreArchivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/** Cualquier valor JSON → base64url (para pasar un borrador por la URL, p. ej. a una vista previa). */
export function aBase64Url(valor: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(valor));
  let binario = "";
  bytes.forEach((b) => (binario += String.fromCharCode(b)));
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Inverso de `aBase64Url` (solo servidor). Lanza si el texto no es JSON válido. */
export function desdeBase64Url(texto: string): unknown {
  return JSON.parse(Buffer.from(texto, "base64url").toString("utf8"));
}
