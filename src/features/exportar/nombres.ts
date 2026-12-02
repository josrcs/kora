/**
 * Separa "apellidos" o "nombres" en primero y segundo, como los piden el SIMAT
 * y la mayoría de formatos oficiales. Las partículas se pegan a la palabra que
 * sigue: "De la Hoz Pérez" → ["De la Hoz", "Pérez"]; "María José" → ["María", "José"].
 */
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "san", "santa", "da", "das", "do", "dos", "van", "von", "di", "mc"]);

export function dividirEnDos(texto: string): [string, string] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const grupos: string[] = [];
  let pendiente: string[] = [];
  for (const p of palabras) {
    pendiente.push(p);
    if (!PARTICULAS.has(p.toLowerCase())) {
      grupos.push(pendiente.join(" "));
      pendiente = [];
    }
  }
  if (pendiente.length) {
    if (grupos.length) grupos[grupos.length - 1] += ` ${pendiente.join(" ")}`;
    else grupos.push(pendiente.join(" "));
  }
  if (grupos.length === 0) return ["", ""];
  return [grupos[0], grupos.slice(1).join(" ")];
}

/** Mayúsculas sin tildes (la ñ se conserva), como se digitan en el SIMAT. */
export function mayusculasSimat(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/(?!\u0303)[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toUpperCase();
}
