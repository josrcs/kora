/**
 * Crea un operador de la consola de Kora (el primero debe ser el DUEÑO).
 *
 *   npm run consola:operador -- --email ana@kora.co --nombre "Ana Pérez" [--rol DUENO|INGENIERO]
 *
 * Imprime una clave temporal UNA sola vez. En el primer ingreso la consola pide
 * configurar el doble factor y cambiar la clave.
 */
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { Client } from "pg";

const schema = process.env.DB_SCHEMA || "public";
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error("DB_SCHEMA inválido");

function arg(nombre: string) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const email = arg("email")?.trim().toLowerCase();
const nombre = arg("nombre")?.trim();
const rol = (arg("rol") ?? "DUENO").toUpperCase();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !nombre || nombre.length < 3 || !["DUENO", "INGENIERO"].includes(rol)) {
  console.error('Uso: npm run consola:operador -- --email correo@dominio.co --nombre "Nombre Apellido" [--rol DUENO|INGENIERO]');
  process.exit(1);
}

const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const todos = letras + "23456789";
const clave = Array.from(
  { length: 14 },
  (_, i) => (i === 0 ? letras : i === 1 ? "23456789" : todos)[randomInt(i === 0 ? letras.length : i === 1 ? 8 : todos.length)],
).join("");

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL || undefined, options: `-c search_path=${schema}` });
  await c.connect();
  try {
    const hash = await bcrypt.hash(clave, Number(process.env.BCRYPT_ROUNDS) || 12);
    await c.query("INSERT INTO operators (email, nombre, password_hash, rol, debe_cambiar_password) VALUES ($1, $2, $3, $4, true)", [email, nombre, hash, rol]);
    await c.query("INSERT INTO operator_audit (accion, detalle) VALUES ('CREAR_OPERADOR_SCRIPT', $1)", [JSON.stringify({ email, rol })]);
    console.log(`Operador ${rol} creado: ${email}`);
    console.log(`Clave temporal (cópiela ahora, no se vuelve a mostrar): ${clave}`);
  } catch (e) {
    console.error(e instanceof Error && "code" in e && e.code === "23505" ? "Ya existe un operador con ese correo." : e);
    process.exitCode = 1;
  } finally {
    await c.end();
  }
})();
