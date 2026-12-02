import { inicialesColegio } from "@/lib/texto";

/** Logo del colegio o, si no tiene, sus iniciales: "IED Los Almendros" → "A". */
export function SelloInstitucion({ nombre, logoUrl }: { nombre: string; logoUrl: string | null }) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- logo del propio colegio, tamaño fijo
    return <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-sm border border-line object-contain" />;
  }
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-sm border border-line bg-brand-soft font-semibold text-brand">
      {inicialesColegio(nombre)}
    </span>
  );
}
