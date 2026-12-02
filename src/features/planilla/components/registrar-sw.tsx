"use client";

import { useEffect } from "react";

/**
 * Registra el service worker que permite abrir la planilla sin conexión
 * (public/sw.js). Solo en producción: en desarrollo los archivos de
 * /_next/static cambian sin cambiar de nombre y quedarían viejos en caché.
 */
export function RegistrarServiceWorker({ activo }: { activo: boolean }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Sin el módulo del plan (o en desarrollo) se quita cualquier registro previo.
    if (!activo || process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* sin service worker la planilla funciona igual con conexión */
    });
  }, [activo]);
  return null;
}
