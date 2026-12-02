import { test } from "node:test";
import assert from "node:assert/strict";
import { base32, codigoEn, deBase32, nuevoSecreto, verificarCodigo } from "./totp";

// RFC 6238, apéndice B: secreto ASCII "12345678901234567890", SHA-1, 8 dígitos.
const SECRETO_RFC = base32(Buffer.from("12345678901234567890"));

test("vectores oficiales del RFC 6238 (SHA-1)", () => {
  const casos: [number, string][] = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ];
  for (const [t, esperado] of casos) assert.equal(codigoEn(SECRETO_RFC, Math.floor(t / 30), 8), esperado, `t=${t}`);
});

test("base32 ida y vuelta", () => {
  const s = nuevoSecreto();
  assert.equal(s.length, 32);
  assert.equal(base32(deBase32(s)), s);
});

test("acepta ±1 paso y rechaza códigos repetidos o viejos", () => {
  const s = nuevoSecreto();
  const ahora = 1_800_000_000_000;
  const paso = Math.floor(ahora / 30000);
  assert.equal(verificarCodigo(s, codigoEn(s, paso), null, ahora), paso);
  assert.equal(verificarCodigo(s, codigoEn(s, paso - 1), null, ahora), paso - 1);
  assert.equal(verificarCodigo(s, codigoEn(s, paso - 2), null, ahora), null, "dos pasos atrás ya no sirve");
  assert.equal(verificarCodigo(s, codigoEn(s, paso), paso, ahora), null, "el mismo código no sirve dos veces");
  assert.equal(verificarCodigo(s, "12345", null, ahora), null);
  assert.equal(verificarCodigo(s, "abcdef", null, ahora), null);
});
