import type { NextConfig } from "next";

const produccion = process.env.NODE_ENV === "production";

/**
 * Política de seguridad de contenido (CSP). Solo se permite cargar código,
 * estilos, fuentes e imágenes del propio Kora. Next inyecta scripts en línea
 * para hidratar las páginas, por eso script-src necesita 'unsafe-inline'
 * (en desarrollo también 'unsafe-eval' y websockets para la recarga en vivo).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${produccion ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  // https: para el logo de cada colegio (institutions.logo_url); una imagen no puede ejecutar código.
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self'${produccion ? "" : " ws: wss:"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  ...(produccion ? ["upgrade-insecure-requests"] : []),
].join("; ");

const encabezadosSeguridad = [
  { key: "Content-Security-Policy", value: csp },
  // Nadie puede mostrar Kora dentro de un marco (evita el "clickjacking").
  { key: "X-Frame-Options", value: "DENY" },
  // El navegador no adivina tipos de archivo (evita ejecutar un archivo como script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Al salir de Kora no se envía la URL completa (puede contener ids de estudiantes).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Kora no usa cámara, micrófono, ubicación ni pagos.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // En producción, solo HTTPS durante 2 años (incluye subdominios).
  ...(produccion ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // No anunciar la tecnología del servidor ("X-Powered-By: Next.js").
  poweredByHeader: false,
  experimental: {
    // Logo y hoja membreteada del colegio: hasta 2 MB (la acción lo valida; 3 MB deja margen al formulario).
    serverActions: { bodySizeLimit: "3mb" },
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // La raíz lleva a /inicio, que reparte según el rol (o al ingreso si no hay sesión).
  async redirects() {
    return [{ source: "/", destination: "/inicio", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: encabezadosSeguridad },
      // Páginas con datos personales: que el navegador no las guarde en caché ni en el historial de un equipo compartido.
      {
        source: "/:seccion(portal|docente|coordinacion|convivencia|admin|rectoria|privacidad|autorizacion-datos|cambiar-clave)/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
