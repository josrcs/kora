import { test } from "node:test";
import assert from "node:assert/strict";
import { dividirEnDos, mayusculasSimat } from "./nombres";

test("separa apellidos simples y compuestos con partículas", () => {
  assert.deepEqual(dividirEnDos("Castro Polo"), ["Castro", "Polo"]);
  assert.deepEqual(dividirEnDos("De la Hoz Pérez"), ["De la Hoz", "Pérez"]);
  assert.deepEqual(dividirEnDos("Pérez De la Hoz"), ["Pérez", "De la Hoz"]);
  assert.deepEqual(dividirEnDos("Mendoza"), ["Mendoza", ""]);
  assert.deepEqual(dividirEnDos("  Ospino   Barrios "), ["Ospino", "Barrios"]);
});

test("separa nombres y agrupa del tercero en adelante en el segundo", () => {
  assert.deepEqual(dividirEnDos("María José"), ["María", "José"]);
  assert.deepEqual(dividirEnDos("Juan David Andrés"), ["Juan", "David Andrés"]);
  assert.deepEqual(dividirEnDos(""), ["", ""]);
  assert.deepEqual(dividirEnDos("de"), ["de", ""]);
});

test("mayúsculas sin tildes, conservando la ñ", () => {
  assert.equal(mayusculasSimat("Peña Ñáñez José"), "PEÑA ÑAÑEZ JOSE");
  assert.equal(mayusculasSimat("Güiza"), "GUIZA");
});
