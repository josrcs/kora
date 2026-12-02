"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { withTenant, type Tx } from "@/db/client";
import { users } from "@/db/schema";
import type { Session } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { claveTemporal, ejecutar, parsear, Rechazo } from "@/features/admin/server/comun";
import { type EstadoForm } from "@/features/admin/types";
import { TIPOS_DOCUMENTO } from "@/lib/etiquetas";
import { ROL_PERSONAL_LABEL, ROLES_PERSONAL, type RolPersonal } from "./types";

const documento = z
  .string()
  .transform((v) => v.replace(/[.\s]/g, "").toUpperCase())
  .pipe(z.string().regex(/^[0-9A-Z-]{4,20}$/, "Documento inválido: de 4 a 20 letras, números o guiones."));
const nombre = (campo: string) => z.string().trim().min(2, `${campo}: mínimo 2 caracteres.`).max(80, `${campo}: máximo 80 caracteres.`);
const email = z.union([z.literal(""), z.email("Correo electrónico inválido.").max(160)]).transform((v) => v.toLowerCase() || null);
const telefono = z
  .string()
  .trim()
  .regex(/^[0-9 +()-]{0,20}$/, "Teléfono inválido.")
  .transform((v) => v || null);

const datosSchema = z.object({
  nombres: nombre("Nombres"),
  apellidos: nombre("Apellidos"),
  email,
  telefono,
  rol: z.enum(ROLES_PERSONAL, { error: "Seleccione el rol." }),
});
const crearSchema = datosSchema.extend({ tipoDocumento: z.enum(TIPOS_DOCUMENTO), documento });
const editarSchema = datosSchema.extend({ id: z.uuid() });
const idSchema = z.object({ id: z.uuid() });

/** Solo coordinación crea, edita o desactiva cuentas de coordinación y rectoría. */
function exigirPermisoSobre(session: Session, rol: RolPersonal) {
  if ((rol === "COORDINATOR" || rol === "RECTOR") && session.rol !== "COORDINATOR") {
    throw new Rechazo(`Solo coordinación puede gestionar cuentas de ${ROL_PERSONAL_LABEL[rol].toLowerCase()}.`);
  }
}

async function miembro(tx: Tx, session: Session, id: string) {
  const [u] = await tx
    .select({ id: users.id, rol: users.rol, activo: users.activo, nombre: users.nombreCompleto, documento: users.documentoIdentidad })
    .from(users)
    .where(and(eq(users.id, id), eq(users.institutionId, session.institutionId)));
  if (!u || !(ROLES_PERSONAL as readonly string[]).includes(u.rol)) throw new Rechazo("La persona no existe o no es del personal.");
  return { ...u, rol: u.rol as RolPersonal, nombre: u.nombre ?? "" };
}

/** Debe quedar al menos una cuenta de coordinación activa (si no, nadie podría cerrar periodos ni gestionar el colegio). */
async function quedaCoordinacion(tx: Tx, institutionId: string, exceptoId: string) {
  const [{ n }] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.institutionId, institutionId), eq(users.rol, "COORDINATOR"), eq(users.activo, true), ne(users.id, exceptoId)));
  if (n === 0) throw new Rechazo("Debe quedar al menos una cuenta de coordinación activa.");
}

/** Crea una cuenta del personal con clave temporal (se muestra una sola vez). */
export async function crearMiembro(_prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return ejecutar(
    "crear personal",
    async (session) => {
      const d = parsear(crearSchema, formData);
      exigirPermisoSobre(session, d.rol);
      const clave = claveTemporal();
      await withTenant(session, async (tx) => {
        const [existe] = await tx
          .select({ rol: users.rol, nombre: users.nombreCompleto })
          .from(users)
          .where(and(eq(users.institutionId, session.institutionId), eq(users.documentoIdentidad, d.documento)));
        if (existe) throw new Rechazo(`El documento ${d.documento} ya está registrado (${existe.nombre}).`);
        await tx.insert(users).values({
          institutionId: session.institutionId,
          tipoDocumento: d.tipoDocumento,
          documentoIdentidad: d.documento,
          nombres: d.nombres,
          apellidos: d.apellidos,
          email: d.email,
          telefono: d.telefono,
          rol: d.rol,
          passwordHash: await hashPassword(clave),
          debeCambiarPassword: true,
        });
      });
      return {
        ok: true,
        error: null,
        mensaje: `Cuenta de ${ROL_PERSONAL_LABEL[d.rol].toLowerCase()} creada para ${d.nombres} ${d.apellidos}.`,
        secreto: [{ etiqueta: `${d.nombres} ${d.apellidos} (${d.documento})`, valor: clave }],
      };
    },
    { duplicado: "Ese documento ya está registrado." },
  );
}

/** Edita datos y rol. Nadie cambia su propio rol (evita quedarse sin acceso o escalar privilegios). */
export async function editarMiembro(_prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return ejecutar("editar personal", async (session) => {
    const d = parsear(editarSchema, formData);
    await withTenant(session, async (tx) => {
      const u = await miembro(tx, session, d.id);
      exigirPermisoSobre(session, u.rol);
      exigirPermisoSobre(session, d.rol);
      if (u.id === session.userId && d.rol !== u.rol) throw new Rechazo("No puede cambiar su propio rol.");
      if (u.rol === "COORDINATOR" && d.rol !== "COORDINATOR" && u.activo) await quedaCoordinacion(tx, session.institutionId, u.id);
      const cambiaRol = d.rol !== u.rol;
      await tx
        .update(users)
        .set({
          nombres: d.nombres,
          apellidos: d.apellidos,
          email: d.email,
          telefono: d.telefono,
          rol: d.rol,
          // Cambiar el rol cierra sus sesiones: el menú y los permisos se recalculan al volver a entrar.
          ...(cambiaRol ? { sesionVersion: sql`${users.sesionVersion} + 1` } : {}),
        })
        .where(and(eq(users.id, u.id), eq(users.institutionId, session.institutionId)));
    });
    return "Datos actualizados.";
  });
}

/** Desactiva o reactiva una cuenta. Desactivar cierra sus sesiones; conserva notas, asistencia y autoría. */
export async function cambiarEstadoMiembro(_prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return ejecutar("activar/desactivar personal", async (session) => {
    const { id } = parsear(idSchema, formData);
    return withTenant(session, async (tx) => {
      const u = await miembro(tx, session, id);
      exigirPermisoSobre(session, u.rol);
      if (u.id === session.userId) throw new Rechazo("No puede desactivar su propia cuenta.");
      if (u.activo && u.rol === "COORDINATOR") await quedaCoordinacion(tx, session.institutionId, u.id);
      await tx
        .update(users)
        .set({ activo: !u.activo, sesionVersion: sql`${users.sesionVersion} + 1` })
        .where(and(eq(users.id, u.id), eq(users.institutionId, session.institutionId)));
      return u.activo
        ? `${u.nombre} desactivado: ya no puede ingresar. Sus notas y registros se conservan.`
        : `${u.nombre} reactivado.`;
    });
  });
}

/** Nueva clave temporal para una persona del personal; cierra sus sesiones abiertas. */
export async function restablecerClaveMiembro(_prev: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return ejecutar("restablecer clave del personal", async (session) => {
    const { id } = parsear(idSchema, formData);
    const clave = claveTemporal();
    const hash = await hashPassword(clave);
    const u = await withTenant(session, async (tx) => {
      const m = await miembro(tx, session, id);
      exigirPermisoSobre(session, m.rol);
      if (m.id === session.userId) throw new Rechazo("Para cambiar su propia clave use «Contraseña» en la parte superior.");
      await tx
        .update(users)
        .set({ passwordHash: hash, debeCambiarPassword: true, sesionVersion: sql`${users.sesionVersion} + 1` })
        .where(and(eq(users.id, m.id), eq(users.institutionId, session.institutionId)));
      return m;
    });
    return {
      ok: true,
      error: null,
      mensaje: "Clave restablecida; las sesiones abiertas de esa cuenta se cerraron.",
      secreto: [{ etiqueta: `${u.nombre} (${u.documento})`, valor: clave }],
    };
  });
}
