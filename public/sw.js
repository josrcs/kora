/*
 * Kora · service worker de la planilla sin conexión.
 *
 * Objetivo único: que un docente pueda ABRIR (o recargar) su planilla en un
 * salón sin señal. Las notas que digite se guardan en el equipo y se envían
 * solas cuando vuelva la conexión (ver features/planilla/borrador.ts).
 *
 *  - /docente/planilla: red primero; si no hay red, la última copia de ESA
 *    planilla (misma URL) que se abrió en este equipo.
 *  - /_next/static: caché primero (archivos con hash, inmutables).
 *  - Todo lo demás pasa directo a la red, sin tocarlo.
 *  - Privacidad (computadores compartidos): al navegar a /login (a donde lleva
 *    "Salir") se borran las copias de planillas. Nunca se guardan respuestas
 *    de otras páginas ni peticiones que no sean GET.
 */
const VERSION = "v1";
const PLANILLAS = `kora-planillas-${VERSION}`;
const ESTATICOS = `kora-estaticos-${VERSION}`;
const MAX_ESTATICOS = 300;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const nombre of await caches.keys()) {
        if (nombre.startsWith("kora-") && nombre !== PLANILLAS && nombre !== ESTATICOS) await caches.delete(nombre);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "kora:limpiar") event.waitUntil(caches.delete(PLANILLAS));
});

const esPlanilla = (url) => url.pathname === "/docente/planilla";

function paginaSinConexion() {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión · Kora</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f7fc;color:#0b1633;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{max-width:28rem;background:#fff;border:1px solid #e1e7f2;border-radius:16px;padding:24px}h1{font-size:18px;margin:0 0 8px}p{color:#2e3b5c;font-size:14px;line-height:1.5;margin:0 0 12px}a{color:#1a4fd0;font-weight:600}</style></head>
<body><main><h1>Sin conexión</h1><p>Esta página no está disponible sin internet.</p><p>Las planillas que ya abrió en este equipo sí funcionan sin señal: lo que califique se guarda aquí y se envía solo cuando vuelva la conexión.</p><p><a href="/docente/planilla">Ir a la planilla</a></p></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

async function recortar(nombre, max) {
  const cache = await caches.open(nombre);
  const claves = await cache.keys();
  for (let i = 0; i < claves.length - max; i++) await cache.delete(claves[i]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Salir / ingreso: borrar las planillas guardadas de quien estuvo antes.
  if (request.mode === "navigate" && url.pathname === "/login") {
    event.waitUntil(caches.delete(PLANILLAS));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ESTATICOS);
        const guardado = await cache.match(request);
        if (guardado) return guardado;
        const res = await fetch(request);
        if (res.ok) {
          await cache.put(request, res.clone());
          event.waitUntil(recortar(ESTATICOS, MAX_ESTATICOS));
        }
        return res;
      })(),
    );
    return;
  }

  if (request.mode !== "navigate") return;

  if (esPlanilla(url)) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request);
          // Solo copias completas de la planilla (no redirecciones al ingreso ni errores).
          if (res.ok && !res.redirected && res.headers.get("content-type")?.includes("text/html")) {
            const cache = await caches.open(PLANILLAS);
            event.waitUntil(cache.put(request, res.clone()).then(() => recortar(PLANILLAS, 60)));
          }
          return res;
        } catch {
          const cache = await caches.open(PLANILLAS);
          return (await cache.match(request)) ?? (await cache.match(request, { ignoreSearch: true })) ?? paginaSinConexion();
        }
      })(),
    );
    return;
  }

  // Otras páginas: directo a la red; sin red, una página que explica qué sí funciona.
  event.respondWith(fetch(request).catch(() => paginaSinConexion()));
});
