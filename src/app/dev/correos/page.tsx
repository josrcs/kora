import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db/client";
import { emailOutbox } from "@/db/schema";

export const metadata: Metadata = { title: "Correos (desarrollo)", robots: { index: false } };

/**
 * SOLO DESARROLLO: bandeja de salida de correos para probar sin un servidor SMTP.
 * En producción esta página no existe (404): mostraría correos de todos los usuarios.
 */
export default function CorreosDevPage() {
  return (
    <Suspense fallback={null}>
      <Bandeja />
    </Suspense>
  );
}

async function Bandeja() {
  await connection();
  if (process.env.NODE_ENV === "production") notFound();
  const correos = await db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(60);
  return (
    <main className="mx-auto max-w-3xl space-y-3 px-4 py-8">
      <p className="rounded-xl border border-warn-line bg-warn-soft px-4 py-2 text-xs text-warn">
        Página de desarrollo: correos guardados en la bandeja de salida (sin SMTP configurado no se envían). No existe en producción.
      </p>
      <h1 className="text-xl font-bold">Correos salientes ({correos.length})</h1>
      {correos.map((c) => (
        <article key={c.id} className="rounded-2xl border border-line bg-surface p-4 shadow-tarjeta">
          <p className="text-xs text-muted">
            {c.createdAt.toLocaleString("es-CO", { timeZone: "America/Bogota" })} · {c.tipo} · <strong>{c.estado}</strong>
          </p>
          <p className="mt-1 text-sm">
            Para: <span className="font-mono">{c.para}</span>
          </p>
          <p className="font-semibold">{c.asunto}</p>
          <pre className="mt-2 font-sans text-[13px] leading-6 break-words whitespace-pre-wrap text-ink-soft">{c.texto}</pre>
        </article>
      ))}
    </main>
  );
}
