"use server";

import { refresh } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db/client";
import { errorPostgres } from "@/db/errors";
import { institutions, performanceLevels, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { normalizarModulos, planDeModulos } from "@/lib/modulos";
import { nombreArchivo } from "@/lib/texto";
import { claveTemporal, conColegio, registrar } from "@consola/lib/db";
import { operadorParaAccion } from "@consola/lib/sesion";
import type { Estado } from "@consola/components/ui";
import { ROL_DIRECTIVO, ROLES_DIRECTIVOS, type RolDirectivo } from "./server";

const SIN_SESION: Estado = { error: "Su sesión de la consola expiró. Ingrese de nuevo." };
class Rechazo extends Error {}

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const texto = (campo: string, min: number, max: number) =>
  z.string().trim().min(min, `${campo}: mínimo ${min} caracteres.`).max(max, `${campo}: máximo ${max} caracteres.`);
const documento = z
  .string()
  .transform((v) => v.replace(/[.\s]/g, "").toUpperCase())
  .pipe(z.string().regex(/^[0-9A-Z-]{4,20}$/, "Documento inválido: de 4 a 20 letras, números o guiones."));
const email = z.union([z.literal(""), z.email("Correo inválido.").max(160)]).transform((v) => v.toLowerCase() || null);
const tipoDoc = z.enum(["CC", "CE", "PPT", "PA", "TI", "RC", "NUIP"]);

const datosSchema = z.object({
  nombre: texto("Nombre del colegio", 5, 160),
  codigoDane: z
    .string()
    .trim()
    .regex(/^\d{12}$/, "El código DANE tiene 12 dígitos."),
  nit: opcional(15),
  municipio: texto("Municipio", 2, 80),
  departamento: texto("Departamento", 2, 80),
  direccion: opcional(160),
  telefono: opcional(30),
  resolucion: opcional(200),
});

const planSchema = z.object({
  modulos: z.array(z.string()).transform((m) => normalizarModulos(m)),
  maxEstudiantes: z.union([z.literal(""), z.coerce.number().int().min(1, "El tope debe ser mayor que 0.").max(50000)]).transform((v) => (v === "" ? null : v)),
  contratoHasta: z.union([z.literal(""), z.iso.date({ error: "Fecha inválida." })]).transform((v) => v || null),
  notasInternas: opcional(2000),
});

const directivoSchema = z.object({
  rol: z.enum(ROLES_DIRECTIVOS),
  tipoDocumento: tipoDoc,
  documento,
  nombres: texto("Nombres", 2, 80),
  apellidos: texto("Apellidos", 2, 80),
  email,
});

/** Formulario → objeto, con los checkboxes `modulo` como lista. */
function leer(formData: FormData): Record<string, unknown> & { modulos: string[] } {
  return { ...Object.fromEntries(formData), modulos: formData.getAll("modulo").map(String) };
}

function fallo(err: unknown, que: string): Estado {
  if (err instanceof Rechazo) return { error: err.message };
  const pg = errorPostgres(err);
  if (pg?.code === "23505") {
    if (pg.constraint?.includes("dane")) return { error: "Ya existe un colegio con ese código DANE." };
    if (pg.constraint?.includes("slug")) return { error: "Ya existe un colegio con esa dirección corta. Cambie el nombre corto." };
    if (pg.constraint?.includes("documento")) return { error: "Ya hay una persona con ese documento en el colegio." };
    if (pg.constraint?.includes("email")) return { error: "Ese correo ya lo usa otra persona del colegio." };
    return { error: "Ya existe un registro con esos datos." };
  }
  if (pg?.code === "23514") return { error: pg.message };
  console.error(`[consola] ${que}`, err);
  return { error: "No se pudo guardar. Intente de nuevo." };
}

/** "IED Los Almendros" → "ied-los-almendros" (único). */
async function slugLibre(tx: Tx, base: string) {
  const s = nombreArchivo(base).slice(0, 50).replace(/-$/, "") || "colegio";
  for (let i = 1; ; i++) {
    const candidato = i === 1 ? s : `${s}-${i}`;
    const [e] = await tx.select({ id: institutions.id }).from(institutions).where(eq(institutions.slug, candidato));
    if (!e) return candidato;
  }
}

async function crearDirectivo(tx: Tx, institutionId: string, d: z.infer<typeof directivoSchema>) {
  const clave = claveTemporal();
  await tx.insert(users).values({
    institutionId,
    tipoDocumento: d.tipoDocumento,
    documentoIdentidad: d.documento,
    nombres: d.nombres,
    apellidos: d.apellidos,
    email: d.email,
    passwordHash: await hashPassword(clave),
    rol: d.rol,
    debeCambiarPassword: true,
  });
  return { etiqueta: `${ROL_DIRECTIVO[d.rol]} · ${d.nombres} ${d.apellidos} (${d.documento})`, valor: clave };
}

/**
 * Crea el colegio con su plan, la escala nacional (Decreto 1290) y las cuentas
 * directivas iniciales. Coordinación es obligatoria: es quien configura el año,
 * los grados, la carga y el personal desde Kora.
 */
export async function crearColegio(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const crudo = leer(formData);
  const datos = datosSchema.safeParse(crudo);
  if (!datos.success) return { error: datos.error.issues[0].message };
  const plan = planSchema.safeParse(crudo);
  if (!plan.success) return { error: plan.error.issues[0].message };
  const decimales = crudo.decimales === "2" ? 2 : 1;

  const directivos: z.infer<typeof directivoSchema>[] = [];
  for (const rol of ROLES_DIRECTIVOS) {
    const f = (k: string) => String(crudo[`${rol}_${k}`] ?? "");
    if (!f("documento") && rol !== "COORDINATOR") continue;
    const d = directivoSchema.safeParse({
      rol,
      tipoDocumento: f("tipoDocumento") || "CC",
      documento: f("documento"),
      nombres: f("nombres"),
      apellidos: f("apellidos"),
      email: f("email"),
    });
    if (!d.success) return { error: `${ROL_DIRECTIVO[rol]}: ${d.error.issues[0].message}` };
    directivos.push(d.data);
  }
  if (new Set(directivos.map((d) => d.documento)).size !== directivos.length) return { error: "Dos directivos no pueden tener el mismo documento." };

  let id = "";
  try {
    const secretos = await db.transaction(async (tx) => {
      const [col] = await tx
        .insert(institutions)
        .values({
          ...datos.data,
          slug: await slugLibre(tx, String(crudo.slug || datos.data.nombre)),
          escalaMin: 1,
          escalaMax: 5,
          notaAprobatoria: 3,
          decimalesNota: decimales,
          notaMaxRecuperacion: 3,
          plan: planDeModulos(plan.data.modulos),
          modulos: plan.data.modulos,
          maxEstudiantes: plan.data.maxEstudiantes,
          contratoHasta: plan.data.contratoHasta,
          notasInternas: plan.data.notasInternas,
        })
        .returning({ id: institutions.id });
      id = col.id;
      await tx.execute(sql`select set_config('app.institution_id', ${col.id}, true), set_config('app.user_id', '', true)`);
      // Escala nacional (Decreto 1290, art. 5); el colegio la puede ajustar después en su SIEE.
      await tx.insert(performanceLevels).values([
        { institutionId: col.id, desempeno: "BAJO", notaDesde: 1, notaHasta: decimales === 2 ? 2.99 : 2.9 },
        { institutionId: col.id, desempeno: "BASICO", notaDesde: 3, notaHasta: decimales === 2 ? 3.99 : 3.9 },
        { institutionId: col.id, desempeno: "ALTO", notaDesde: 4, notaHasta: decimales === 2 ? 4.59 : 4.5 },
        { institutionId: col.id, desempeno: "SUPERIOR", notaDesde: 4.6, notaHasta: 5 },
      ]);
      const s = [];
      for (const d of directivos) s.push(await crearDirectivo(tx, col.id, d));
      return s;
    });
    await registrar(op.id, "CREAR_COLEGIO", id, {
      nombre: datos.data.nombre,
      dane: datos.data.codigoDane,
      modulos: plan.data.modulos,
      directivos: directivos.map((d) => ({ rol: d.rol, documento: d.documento })),
    });
    refresh();
    return { ok: true, error: null, mensaje: `Colegio creado con ${directivos.length} cuenta(s) directiva(s).`, secretos };
  } catch (err) {
    return fallo(err, "crear colegio");
  }
}

const idColegio = z.object({ institutionId: z.uuid() });

export async function editarColegio(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const crudo = Object.fromEntries(formData);
  const ids = idColegio.safeParse(crudo);
  const d = datosSchema.safeParse(crudo);
  if (!ids.success) return { error: "Colegio inválido." };
  if (!d.success) return { error: d.error.issues[0].message };
  try {
    await db.update(institutions).set(d.data).where(eq(institutions.id, ids.data.institutionId));
    await registrar(op.id, "EDITAR_COLEGIO", ids.data.institutionId, d.data);
    refresh();
    return { ok: true, error: null, mensaje: "Datos actualizados." };
  } catch (err) {
    return fallo(err, "editar colegio");
  }
}

/** Plan contratado: módulos, tope de estudiantes, vigencia y notas internas. Surte efecto en la siguiente petición de cada usuario. */
export async function cambiarPlan(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const crudo = leer(formData);
  const ids = idColegio.safeParse(crudo);
  const p = planSchema.safeParse(crudo);
  if (!ids.success) return { error: "Colegio inválido." };
  if (!p.success) return { error: p.error.issues[0].message };
  const [antes] = await db
    .select({ modulos: institutions.modulos, max: institutions.maxEstudiantes })
    .from(institutions)
    .where(eq(institutions.id, ids.data.institutionId));
  if (!antes) return { error: "El colegio no existe." };
  await db
    .update(institutions)
    .set({
      plan: planDeModulos(p.data.modulos),
      modulos: p.data.modulos,
      maxEstudiantes: p.data.maxEstudiantes,
      contratoHasta: p.data.contratoHasta,
      notasInternas: p.data.notasInternas,
    })
    .where(eq(institutions.id, ids.data.institutionId));
  await registrar(op.id, "CAMBIAR_PLAN", ids.data.institutionId, {
    antes: { modulos: antes.modulos, max: antes.max },
    despues: { modulos: p.data.modulos, max: p.data.maxEstudiantes, contratoHasta: p.data.contratoHasta },
  });
  refresh();
  return { ok: true, error: null, mensaje: `Plan ${planDeModulos(p.data.modulos).toLowerCase()} guardado.` };
}

/** Suspender un colegio bloquea el ingreso de TODOS sus usuarios (no borra nada). */
export async function cambiarEstadoColegio(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const ids = idColegio.safeParse(Object.fromEntries(formData));
  if (!ids.success) return { error: "Colegio inválido." };
  const activo = formData.get("activo") === "si";
  await db.update(institutions).set({ activo }).where(eq(institutions.id, ids.data.institutionId));
  await registrar(op.id, activo ? "REACTIVAR_COLEGIO" : "SUSPENDER_COLEGIO", ids.data.institutionId);
  refresh();
  return {
    ok: true,
    error: null,
    mensaje: activo ? "Colegio reactivado: sus usuarios ya pueden ingresar." : "Colegio suspendido: nadie puede ingresar hasta reactivarlo.",
  };
}

export async function agregarDirectivo(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const crudo = Object.fromEntries(formData);
  const ids = idColegio.safeParse(crudo);
  const d = directivoSchema.safeParse(crudo);
  if (!ids.success) return { error: "Colegio inválido." };
  if (!d.success) return { error: d.error.issues[0].message };
  try {
    const secreto = await conColegio(ids.data.institutionId, (tx) => crearDirectivo(tx, ids.data.institutionId, d.data));
    await registrar(op.id, "CREAR_DIRECTIVO", ids.data.institutionId, { rol: d.data.rol, documento: d.data.documento });
    refresh();
    return { ok: true, error: null, mensaje: "Cuenta creada.", secretos: [secreto] };
  } catch (err) {
    return fallo(err, "agregar directivo");
  }
}

const directivoId = z.object({ institutionId: z.uuid(), userId: z.uuid() });

async function directivoDe(tx: Tx, institutionId: string, userId: string) {
  const [u] = await tx
    .select({ id: users.id, rol: users.rol, nombre: users.nombreCompleto, documento: users.documentoIdentidad })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.institutionId, institutionId)));
  if (!u || !(ROLES_DIRECTIVOS as readonly string[]).includes(u.rol)) throw new Rechazo("La cuenta no existe o no es directiva.");
  return { ...u, rol: u.rol as RolDirectivo };
}

/** Clave temporal nueva para un directivo (olvidó la suya o no recibió la inicial). Cierra sus sesiones. */
export async function restablecerClaveDirectivo(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const ids = directivoId.safeParse(Object.fromEntries(formData));
  if (!ids.success) return { error: "Datos inválidos." };
  try {
    const clave = claveTemporal();
    const u = await conColegio(ids.data.institutionId, async (tx) => {
      const u = await directivoDe(tx, ids.data.institutionId, ids.data.userId);
      await tx
        .update(users)
        .set({ passwordHash: await hashPassword(clave), debeCambiarPassword: true, sesionVersion: sql`${users.sesionVersion} + 1` })
        .where(eq(users.id, u.id));
      return u;
    });
    await registrar(op.id, "CLAVE_DIRECTIVO", ids.data.institutionId, { rol: u.rol, documento: u.documento });
    refresh();
    return { ok: true, error: null, secretos: [{ etiqueta: `${ROL_DIRECTIVO[u.rol]} · ${u.nombre}`, valor: clave }] };
  } catch (err) {
    return fallo(err, "clave directivo");
  }
}

export async function cambiarEstadoDirectivo(_prev: Estado, formData: FormData): Promise<Estado> {
  const op = await operadorParaAccion();
  if (!op) return SIN_SESION;
  const ids = directivoId.safeParse(Object.fromEntries(formData));
  if (!ids.success) return { error: "Datos inválidos." };
  const activo = formData.get("activo") === "si";
  try {
    const u = await conColegio(ids.data.institutionId, async (tx) => {
      const u = await directivoDe(tx, ids.data.institutionId, ids.data.userId);
      if (!activo && u.rol === "COORDINATOR") {
        const [{ n }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(users)
          .where(and(eq(users.institutionId, ids.data.institutionId), eq(users.rol, "COORDINATOR"), eq(users.activo, true), ne(users.id, u.id)));
        if (n === 0) throw new Rechazo("Debe quedar al menos una cuenta de coordinación activa: es quien configura el colegio.");
      }
      await tx
        .update(users)
        .set({ activo, sesionVersion: sql`${users.sesionVersion} + 1` })
        .where(eq(users.id, u.id));
      return u;
    });
    await registrar(op.id, activo ? "ACTIVAR_DIRECTIVO" : "DESACTIVAR_DIRECTIVO", ids.data.institutionId, { rol: u.rol, documento: u.documento });
    refresh();
    return { ok: true, error: null, mensaje: activo ? "Cuenta activada." : "Cuenta desactivada." };
  } catch (err) {
    return fallo(err, "estado directivo");
  }
}
