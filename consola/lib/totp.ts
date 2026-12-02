import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Doble factor por códigos de 6 dígitos (TOTP, RFC 6238), compatible con
 * Google Authenticator, Microsoft Authenticator, Authy, 1Password…
 * Sin dependencias: HMAC-SHA1 de node:crypto, pasos de 30 s.
 */
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PASO_S = 30;
const DIGITOS = 6;

export function base32(buf: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let out = "";
  for (const b of buf) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALFABETO[(valor << (5 - bits)) & 31];
  return out;
}

export function deBase32(s: string): Buffer {
  const limpio = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let valor = 0;
  const out: number[] = [];
  for (const c of limpio) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error("Secreto base32 inválido");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Secreto nuevo de 160 bits (el tamaño recomendado para SHA-1). */
export function nuevoSecreto(): string {
  return base32(randomBytes(20));
}

export function codigoEn(secreto: string, paso: number, digitos = DIGITOS): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const h = createHmac("sha1", deBase32(secreto)).update(contador).digest();
  const o = h[h.length - 1] & 0x0f;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digitos).padStart(digitos, "0");
}

export const pasoActual = (ahoraMs = Date.now()) => Math.floor(ahoraMs / 1000 / PASO_S);

/**
 * Verifica un código aceptando ±1 paso (relojes desfasados). Devuelve el paso
 * usado, o null. Rechaza un paso ya usado o anterior (`ultimoPaso`): un código
 * interceptado no sirve dos veces.
 */
export function verificarCodigo(secreto: string, codigo: string, ultimoPaso: number | null, ahoraMs = Date.now()): number | null {
  const limpio = codigo.replace(/\s/g, "");
  if (!/^\d{6}$/.test(limpio)) return null;
  const actual = pasoActual(ahoraMs);
  for (const p of [actual - 1, actual, actual + 1]) {
    if (ultimoPaso !== null && p <= ultimoPaso) continue;
    const esperado = Buffer.from(codigoEn(secreto, p));
    if (timingSafeEqual(esperado, Buffer.from(limpio))) return p;
  }
  return null;
}

/** Enlace otpauth:// que entienden las aplicaciones de autenticación. */
export function uriOtpauth(email: string, secreto: string): string {
  const etiqueta = encodeURIComponent(`Kora Consola:${email}`);
  return `otpauth://totp/${etiqueta}?secret=${secreto}&issuer=${encodeURIComponent("Kora Consola")}&algorithm=SHA1&digits=6&period=30`;
}
