import { test } from "node:test";
import assert from "node:assert/strict";
import { contenidoSchema, marcadoresDesconocidos, PLANTILLAS_KORA, rellenar, segmentos } from "./plantillas";
import { disenoBoletinSchema, disenoDesde, DISENO_BOLETIN_KORA, nombreFirma } from "../documentos/boletin";
import { normalizarModulos, planDeModulos, PLANES } from "@/lib/modulos";

test("las plantillas de Kora son válidas", () => {
  for (const p of PLANTILLAS_KORA) assert.equal(contenidoSchema.safeParse(p.contenido).success, true, p.nombre);
});

test("rellena los datos automáticos y deja vacíos los que no tienen valor", () => {
  assert.equal(
    rellenar("Que {{estudiante}}, {{ documento }}, {{curso}}.", { estudiante: "Ana Pérez", documento: "T.I. No. 123" }),
    "Que Ana Pérez, T.I. No. 123, .",
  );
  assert.equal(rellenar("{{ESTUDIANTE}}", { estudiante: "Ana" }), "Ana");
});

test("detecta datos que no existen", () => {
  assert.deepEqual(marcadoresDesconocidos("{{estudiante}} {{nombre_papa}} {{grado}}"), ["nombre_papa"]);
  const p = contenidoSchema.safeParse({ ...PLANTILLAS_KORA[0].contenido, cuerpo: "Que {{alumno}} estudia aquí desde 2020." });
  assert.equal(p.success, false);
  assert.match(p.error!.issues[0].message, /alumno/);
});

test("negrita con **", () => {
  assert.deepEqual(segmentos("Que **Ana** cursó"), [
    { t: "Que ", b: false },
    { t: "Ana", b: true },
    { t: " cursó", b: false },
  ]);
  assert.deepEqual(segmentos("sin negrita"), [{ t: "sin negrita", b: false }]);
});

test("el diseño del boletín por defecto es el de Kora y tolera configuraciones viejas", () => {
  assert.equal(disenoBoletinSchema.safeParse(DISENO_BOLETIN_KORA).success, true);
  assert.deepEqual(disenoDesde(undefined), DISENO_BOLETIN_KORA);
  const viejo = disenoDesde({ titulo: "BOLETÍN", mostrar: { logros: false } });
  assert.equal(viejo.titulo, "BOLETÍN");
  assert.equal(viejo.mostrar.logros, false);
  assert.equal(viejo.mostrar.escala, true);
  assert.deepEqual(disenoDesde({ color: "rojo" }), DISENO_BOLETIN_KORA, "un valor inválido vuelve al de Kora");
  assert.equal(nombreFirma("{{director}}", { director: "Ana", rector: null, coordinador: null }), "Ana");
});

test("planes y módulos", () => {
  assert.equal(planDeModulos(PLANES.COMPLETO.modulos), "COMPLETO");
  assert.equal(planDeModulos(["correo", "avisos"]), "ESENCIAL");
  assert.equal(planDeModulos(["correo"]), "PERSONALIZADO");
  assert.deepEqual(normalizarModulos(["correo", "inventado", "avisos", "correo"]), ["avisos", "correo"]);
});
