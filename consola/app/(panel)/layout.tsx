import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { requireOperador } from "@consola/lib/sesion";

/** Marco del panel: menú y operador; cada página se autoriza de nuevo. */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-navy text-slate-200">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-5 px-4">
          <Link href="/" className="font-display text-lg font-extrabold tracking-tight text-white">
            KORA <span className="text-xs font-semibold text-cielo">Consola</span>
          </Link>
          <Suspense fallback={<span className="flex-1" />}>
            <Menu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

async function Menu() {
  const op = await requireOperador();
  const enlaces = [
    { href: "/", texto: "Colegios" },
    ...(op.rol === "DUENO" ? [{ href: "/operadores", texto: "Operadores" }] : []),
    { href: "/bitacora", texto: "Bitácora" },
  ];
  return (
    <>
      <nav aria-label="Consola" className="flex flex-1 gap-4 text-[13px]">
        {enlaces.map((e) => (
          <Link key={e.href} href={e.href} className="font-medium text-slate-300 hover:text-white">
            {e.texto}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-3 text-xs">
        <span className="hidden text-right leading-4 sm:block">
          <span className="block font-semibold text-white">{op.nombre}</span>
          <span className="text-slate-400">{op.rol === "DUENO" ? "Dueño" : "Ingeniero(a)"}</span>
        </span>
        <Link href="/cambiar-clave" className="text-slate-300 hover:text-white">
          Contraseña
        </Link>
        <form action="/salir" method="post">
          <button type="submit" className="btn-kora rounded-lg border border-white/20 px-3 py-1.5 font-semibold text-white hover:bg-white/10">
            Salir
          </button>
        </form>
      </div>
    </>
  );
}
