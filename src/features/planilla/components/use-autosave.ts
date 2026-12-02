"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { guardarCambiosPlanilla } from "@/app/(app)/docente/planilla/actions";
import { claveBorrador, guardarBorrador, leerBorrador } from "../borrador";
import type { Cambio, GuardarResultado } from "../types";

/** Espera tras la última tecla antes de enviar. Corto para que se sienta inmediato, largo para agrupar una ráfaga. */
const DEBOUNCE_MS = 800;
const REINTENTO_MAX_MS = 30_000;
/** Sin señal no se reintenta en ráfaga: se espera el evento "online" y, por si el navegador no avisa, se prueba cada 30 s. */
const SONDEO_SIN_CONEXION_MS = 30_000;

export type EstadoGuardado =
  | { tipo: "inicial" }
  | { tipo: "pendiente" }
  | { tipo: "guardando" }
  | { tipo: "guardado"; en: number }
  | { tipo: "sinConexion"; pendientes: number; enEquipo: boolean }
  | { tipo: "error"; mensaje: string; reintentoEn: number | null }
  | { tipo: "bloqueado"; mensaje: string };

type Opciones = {
  usuarioId: string;
  assignmentId: string;
  periodId: string;
  /** false en solo lectura: no se restaura ni se guarda borrador. */
  editable: boolean;
  /** Módulo "planilla sin conexión" del plan: guardar lo pendiente en este equipo. */
  borradorLocal: boolean;
  onGuardado: (definitivas: Record<string, number | null>) => void;
  onBloqueo: (mensaje: string) => void;
  /** Cambios que quedaron en este equipo sin sincronizar (se aplican a la grilla y se reenvían). */
  onRestaurar: (cambios: Cambio[], guardadoEn: number) => void;
};

const sinRed = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * Cola de autoguardado silencioso, también sin conexión:
 *  - agrupa por celda (si la misma celda cambia 3 veces, se envía 1 vez);
 *  - un solo envío en vuelo a la vez; lo que llega mientras tanto va en el siguiente lote;
 *  - todo lo pendiente (incluido el lote en vuelo) se guarda en este equipo hasta que
 *    el servidor lo confirma: sobrevive a recargar o cerrar la pestaña sin señal;
 *  - sin señal, espera a que vuelva y sincroniza solo; con señal y error del servidor,
 *    reintenta con espera exponencial;
 *  - si el periodo se cerró o la sesión expiró, se bloquea y no reintenta
 *    (el borrador se conserva: no se pierde lo digitado);
 *  - guarda al ocultar la pestaña y avisa antes de cerrarla con cambios pendientes.
 */
export function useAutosave({ usuarioId, assignmentId, periodId, editable, borradorLocal, onGuardado, onBloqueo, onRestaurar }: Opciones) {
  const [estado, setEstado] = useState<EstadoGuardado>({ tipo: "inicial" });

  const pendientes = useRef(new Map<string, Cambio>());
  const lote = useRef(new Map<string, Cambio>());
  const enVuelo = useRef(false);
  const bloqueado = useRef(false);
  const intentos = useRef(0);
  const enEquipo = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const clave = claveBorrador(usuarioId, assignmentId, periodId);
  const callbacks = useRef({ onGuardado, onBloqueo, onRestaurar });
  useEffect(() => {
    callbacks.current = { onGuardado, onBloqueo, onRestaurar };
  });

  /** Lo que aún no confirma el servidor: el lote en vuelo + lo encolado después (gana lo más reciente). */
  const persistir = useCallback(() => {
    if (!borradorLocal) {
      enEquipo.current = false;
      return;
    }
    enEquipo.current = guardarBorrador(clave, new Map([...lote.current, ...pendientes.current]));
  }, [clave, borradorLocal]);

  const marcarSinConexion = useCallback(() => {
    const n = new Set([...lote.current.keys(), ...pendientes.current.keys()]).size;
    setEstado({ tipo: "sinConexion", pendientes: n, enEquipo: enEquipo.current });
  }, []);

  const enviar = useCallback(async () => {
    if (bloqueado.current || pendientes.current.size === 0) return;
    if (sinRed()) {
      marcarSinConexion();
      programar(SONDEO_SIN_CONEXION_MS);
      return;
    }

    lote.current = new Map(pendientes.current);
    pendientes.current.clear();
    enVuelo.current = true;
    setEstado({ tipo: "guardando" });

    let res: GuardarResultado;
    try {
      res = await guardarCambiosPlanilla({ assignmentId, periodId, cambios: [...lote.current.values()] });
    } catch {
      res = { ok: false, codigo: "ERROR", error: "Sin conexión con el servidor." };
    } finally {
      enVuelo.current = false;
    }

    if (res.ok) {
      lote.current = new Map();
      persistir();
      intentos.current = 0;
      callbacks.current.onGuardado(res.definitivas);
      if (pendientes.current.size > 0) {
        setEstado({ tipo: "pendiente" });
        programar(DEBOUNCE_MS);
      } else {
        setEstado({ tipo: "guardado", en: Date.now() });
      }
      return;
    }

    // Devolver a la cola lo que no fue reemplazado por una edición más reciente.
    for (const [k, cambio] of lote.current) {
      if (!pendientes.current.has(k)) pendientes.current.set(k, cambio);
    }
    lote.current = new Map();
    persistir();

    if (res.codigo === "PERIODO_CERRADO" || res.codigo === "SIN_PERMISO" || res.codigo === "SIN_SESION") {
      bloqueado.current = true;
      setEstado({ tipo: "bloqueado", mensaje: res.error });
      callbacks.current.onBloqueo(res.error);
      return;
    }
    if (res.codigo === "VALIDACION") {
      // Reintentar el mismo dato inválido no sirve: se espera a que el docente corrija o reintente.
      setEstado({ tipo: "error", mensaje: res.error, reintentoEn: null });
      return;
    }
    if (sinRed()) {
      marcarSinConexion();
      programar(SONDEO_SIN_CONEXION_MS);
      return;
    }

    intentos.current += 1;
    const espera = Math.min(REINTENTO_MAX_MS, 2000 * 2 ** (intentos.current - 1));
    setEstado({ tipo: "error", mensaje: res.error, reintentoEn: Date.now() + espera });
    programar(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `programar` es estable (solo usa refs)
  }, [assignmentId, periodId, persistir, marcarSinConexion]);

  /** Envía ya lo pendiente; la promesa resuelve cuando la cola quedó vacía (o falló). */
  const guardarAhora = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    cola.current = cola.current.then(enviar);
    return cola.current;
  }, [enviar]);

  function programar(ms: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void guardarAhora(), ms);
  }

  const encolar = useCallback(
    (k: string, cambio: Cambio) => {
      if (bloqueado.current) return;
      pendientes.current.set(k, cambio);
      persistir();
      if (sinRed()) {
        marcarSinConexion();
        return;
      }
      setEstado((e) => (e.tipo === "guardando" ? e : { tipo: "pendiente" }));
      if (!enVuelo.current) programar(DEBOUNCE_MS);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `programar` es estable
    [guardarAhora, persistir, marcarSinConexion],
  );

  const hayPendientes = useCallback(() => pendientes.current.size > 0 || enVuelo.current, []);

  // Al abrir la planilla: recuperar lo que quedó en este equipo sin sincronizar y reenviarlo.
  useEffect(() => {
    if (!editable || !borradorLocal) return;
    const b = leerBorrador(clave);
    if (!b) return;
    for (const [k, c] of b.cambios) pendientes.current.set(k, c);
    callbacks.current.onRestaurar([...b.cambios.values()], b.guardadoEn);
    if (sinRed()) marcarSinConexion();
    else void guardarAhora();
  }, [clave, editable, borradorLocal, guardarAhora, marcarSinConexion]);

  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === "hidden") void guardarAhora();
    };
    const antesDeSalir = (e: BeforeUnloadEvent) => {
      // Si quedó guardado en el equipo no se pierde al cerrar; aun así se avisa si nunca llegó al servidor.
      if (pendientes.current.size > 0 || enVuelo.current) e.preventDefault();
    };
    const alConectar = () => {
      intentos.current = 0;
      void guardarAhora();
    };
    const alDesconectar = () => {
      if (pendientes.current.size > 0 || enVuelo.current) marcarSinConexion();
    };
    document.addEventListener("visibilitychange", alOcultar);
    window.addEventListener("beforeunload", antesDeSalir);
    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alDesconectar);
    return () => {
      document.removeEventListener("visibilitychange", alOcultar);
      window.removeEventListener("beforeunload", antesDeSalir);
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
      clearTimeout(timer.current);
    };
  }, [guardarAhora, marcarSinConexion]);

  return { estado, encolar, guardarAhora, hayPendientes };
}
