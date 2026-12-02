import type { ReactNode } from "react";
import { SubNavPlan, type ItemPlan } from "@/components/sub-nav-plan";

const SECCIONES: ItemPlan[] = [
  { href: "/admin/matriculas", texto: "Matrículas" },
  { href: "/admin/personal", texto: "Personal" },
  { href: "/admin/grupos", texto: "Grupos" },
  { href: "/admin/estructura", texto: "Grados y asignaturas" },
  { href: "/admin/anios", texto: "Años y periodos" },
  { href: "/admin/promocion", texto: "Promoción de año", modulo: "comision" },
  { href: "/admin/certificados", texto: "Certificados", modulo: "certificados" },
  { href: "/admin/exportar", texto: "Exportar", modulo: "exportaciones" },
];

/** Encabezado estático de administración académica; cada página autoriza y carga detrás de <Suspense>. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="border-b border-line bg-surface px-4 pt-4 lg:px-6">
        <p className="text-xs text-muted">Administración académica</p>
        <div className="mt-2">
          <SubNavPlan items={SECCIONES} label="Administración" />
        </div>
      </div>
      {children}
    </>
  );
}
