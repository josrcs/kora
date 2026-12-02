import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { claveBorrador, guardarBorrador, leerBorrador } from "./borrador";
import type { Cambio } from "./types";

/** localStorage mínimo en memoria (Node no lo trae). */
class Memoria {
  datos = new Map<string, string>();
  bloqueado = false;
  getItem(k: string) {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.bloqueado) throw new Error("QuotaExceededError");
    this.datos.set(k, v);
  }
  removeItem(k: string) {
    this.datos.delete(k);
  }
}
const mem = new Memoria();
(globalThis as unknown as { localStorage: Memoria }).localStorage = mem;

const E1 = "8f6c1b52-2c44-4f8e-9a4f-6a4a4c1f0a01";
const A1 = "8f6c1b52-2c44-4f8e-9a4f-6a4a4c1f0a02";
const clave = claveBorrador("usuario-1", "asig-1", "per-1");

beforeEach(() => {
  mem.datos.clear();
  mem.bloqueado = false;
});

test("guarda y recupera los cambios pendientes", () => {
  const cambios = new Map<string, Cambio>([
    [`${E1}:${A1}`, { campo: "actividad", enrollmentId: E1, activityId: A1, valor: 4.5 }],
    [`${E1}:fallas`, { campo: "fallas", enrollmentId: E1, valor: 2 }],
  ]);
  assert.equal(guardarBorrador(clave, cambios, 1000), true);
  const b = leerBorrador(clave, 2000);
  assert.ok(b);
  assert.equal(b.guardadoEn, 1000);
  assert.deepEqual([...b.cambios], [...cambios]);
});

test("sin cambios, borra el borrador", () => {
  guardarBorrador(clave, new Map([[`${E1}:nota`, { campo: "nota", enrollmentId: E1, valor: 3 } as Cambio]]));
  guardarBorrador(clave, new Map());
  assert.equal(mem.getItem(clave), null);
  assert.equal(leerBorrador(clave), null);
});

test("descarta borradores vencidos (30 días) o con datos inválidos", () => {
  guardarBorrador(clave, new Map([[`${E1}:nota`, { campo: "nota", enrollmentId: E1, valor: 3 } as Cambio]]), 0);
  assert.equal(leerBorrador(clave, 31 * 24 * 3600 * 1000), null);
  assert.equal(mem.getItem(clave), null, "el vencido se elimina");

  mem.setItem(clave, JSON.stringify({ v: 1, guardadoEn: 1, cambios: [["x", { campo: "nota", enrollmentId: "no-es-uuid", valor: 3 }]] }));
  assert.equal(leerBorrador(clave, 2), null);
  mem.setItem(clave, "{no es json");
  assert.equal(leerBorrador(clave), null);
});

test("cada usuario y planilla tiene su propio borrador", () => {
  assert.notEqual(claveBorrador("u1", "a", "p"), claveBorrador("u2", "a", "p"));
  assert.notEqual(claveBorrador("u1", "a", "p1"), claveBorrador("u1", "a", "p2"));
});

test("si el navegador bloquea el almacenamiento, avisa sin lanzar error", () => {
  mem.bloqueado = true;
  assert.equal(guardarBorrador(clave, new Map([[`${E1}:nota`, { campo: "nota", enrollmentId: E1, valor: 3 } as Cambio]])), false);
});
