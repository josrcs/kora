import path from "node:path";
import type { NextConfig } from "next";

/**
 * Consola de operadores de Kora: una aplicación APARTE de la plataforma de los
 * colegios (otro servidor, otro dominio, otra cookie y otro secreto). Comparte
 * con ella el código del esquema y la base de datos (../src).
 *
 * Variables: en producción, las del servidor; en desarrollo, los scripts
 * consola:* cargan ../.env.local con node --env-file (la misma base de datos).
 */
const raiz = path.resolve(__dirname, "..");

const produccion = process.env.NODE_ENV === "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${produccion ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${produccion ? "" : " ws: wss:"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(produccion ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  turbopack: {
    // La raíz es el repositorio: la consola importa ../src (esquema, base, módulos).
    root: raiz,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // Nadie debe encontrar la consola en un buscador.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
          ...(produccion ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
