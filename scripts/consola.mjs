/**
 * Lanza la consola de operadores (aplicación Next en consola/) con las mismas
 * variables de la plataforma: carga .env.local si existe (desarrollo) y pasa
 * el entorno a Next y a sus procesos. En producción las variables vienen del
 * servidor y no hace falta archivo.
 *
 *   node scripts/consola.mjs dev consola --port 3300
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const hijo = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...process.argv.slice(2)], { stdio: "inherit", env: process.env });
for (const senal of ["SIGINT", "SIGTERM"]) process.on(senal, () => hijo.kill(senal));
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
