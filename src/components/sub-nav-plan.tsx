import { Suspense } from "react";
import { getSession } from "@/lib/auth/session";
import type { ModuloId } from "@/lib/modulos";
import { SubNav } from "./sub-nav";

export type ItemPlan = { href: string; texto: string; exacta?: boolean; modulo?: ModuloId };

/**
 * Pestañas de sección que muestran solo los módulos del plan del colegio.
 * El encabezado sigue siendo estático: mientras llega la sesión se muestran
 * solo las pestañas del núcleo (siempre disponibles).
 */
export function SubNavPlan({ items, label }: { items: ItemPlan[]; label: string }) {
  return (
    <Suspense fallback={<SubNav items={items.filter((i) => !i.modulo)} label={label} />}>
      <Filtrada items={items} label={label} />
    </Suspense>
  );
}

async function Filtrada({ items, label }: { items: ItemPlan[]; label: string }) {
  const session = await getSession();
  const visibles = items.filter((i) => !i.modulo || (session?.modulos.includes(i.modulo) ?? false));
  return <SubNav items={visibles} label={label} />;
}
