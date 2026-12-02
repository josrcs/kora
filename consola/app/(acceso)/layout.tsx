import type { ReactNode } from "react";

/** Pantallas de acceso a la consola: tarjeta centrada, sin menú. */
export default function AccesoLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-navy px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl bg-surface p-6 shadow-xl">
        <p className="font-display text-xl font-extrabold tracking-tight text-navy">
          KORA <span className="text-sm font-semibold text-cielo">Consola</span>
        </p>
        <p className="mt-0.5 text-[11px] text-muted">Solo para el equipo de Kora. Cada acción queda registrada.</p>
        <div className="mt-5">{children}</div>
      </div>
    </main>
  );
}
