# Convenciones de código

Reglas para que todo el código de Kora se vea como si lo hubiera escrito una sola persona. Si una regla no le
convence, cámbiela aquí primero y luego en el código, no al revés.

## Idioma y nombres

| Qué | Idioma | Ejemplos |
|---|---|---|
| Dominio (lo que entiende un colegio): módulos, funciones, variables, textos, comentarios, commits | **Español** | `features/planilla`, `calcularDefinitiva`, `periodoAbierto`, «Planilla de notas» |
| Convenciones técnicas de Next/React/JS | Inglés, como las usa el ecosistema | `app/`, `components/`, `server/`, `actions.ts`, `types.ts`, `page.tsx`, `route.ts`, `use-autosave.ts` |
| Tablas y columnas de la base | Inglés para las tablas, mixto en columnas (heredado) | `enrollments`, `grades.nota_final`. No se renombran: cambiarlas rompe migraciones. |

- Archivos y carpetas en `kebab-case` (`planilla-docente.tsx`). Componentes en `PascalCase`, funciones y variables en
  `camelCase`, constantes y grupos de roles en `MAYUSCULAS` (`ROLES_COORDINACION`, `JORNADA_LABEL`).
- Sin tildes ni ñ en nombres de código (`anio`, `diseno`), sí en los textos para el usuario.
- Los términos del colegio están explicados en [GLOSARIO.md](GLOSARIO.md).

## Estructura de un módulo

```
src/features/<modulo>/
├── types.ts           Tipos y esquemas Zod compartidos entre cliente y servidor (sin "server-only")
├── server.ts          Lecturas y lógica del servidor ("server-only"). Si crece: carpeta server/ con varios archivos
├── actions.ts         Server Actions ("use server"). Si son varias pantallas: carpeta actions/
├── components/        Componentes de React del módulo (los interactivos con "use client")
├── pdf/               Documentos PDF (si el módulo los genera)
├── <logica>.ts        Lógica pura del dominio (sin base ni React), con su <logica>.test.ts al lado
└── <logica>.test.ts   Pruebas
```

Reglas:

- **`src/app/` solo tiene rutas.** Una página autoriza, pide datos a `features/*/server` y compone componentes. Nada de
  consultas ni lógica de negocio en `app/`.
- **Todo archivo que toca la base o secretos empieza con `import "server-only";`.** Así, si un componente de cliente
  lo importa por error, la compilación falla en vez de filtrar código del servidor al navegador.
- **Lógica pura aparte** (sin base de datos, sin React): `lib/notas/calc.ts`, `features/certificados/plantillas.ts`,
  `features/planilla/borrador.ts`. Se puede probar sin base y usar en cliente y servidor.
- Un módulo puede importar de otro módulo; `lib/`, `db/` y `components/` **nunca** importan de `features/`.
- Lo que usan dos o más módulos sube a `src/components/` (interfaz) o `src/lib/` (lógica). Antes de escribir una
  utilidad, búsquela: `lib/texto.ts`, `lib/fechas.ts`, `lib/etiquetas.ts`, `components/formularios.tsx`.

## Importaciones

- Use el alias `@/…` (= `src/`). Rutas relativas solo dentro del mismo módulo (`./server`, `../types`).
- En la consola: `@consola/…` para lo suyo y `@/…` para lo que toma de `src/`.
- Excepción documentada: `features/ingreso/demo.ts` usa rutas relativas porque también lo carga `scripts/seed.ts`.

## Autorización (siempre en el servidor)

| Dónde | Qué usar |
|---|---|
| Página (`page.tsx`) | `const session = await requireSession(ROLES_X);` y, si es un módulo del plan, `exigirModulo(session, "modulo");` |
| Server Action | `const session = await sessionParaAccion(ROLES_X, "modulo"); if (!session) return { ok: false, error: "…" };` |
| Descarga (`route.ts`) | Igual que una acción: `sessionParaAccion(...)` y `403` si no hay sesión. |
| Dentro de una consulta | Filtrar **también** por `session.institutionId` aunque RLS ya lo haga (defensa en profundidad). |
| Interfaz | `tieneModulo(session, "x")` o el campo `modulo` del menú para **ocultar**; nunca como única barrera. |

Los grupos de roles (`ROLES_COORDINACION`, `ROLES_ADMINISTRACION`, `ROLES_PLANILLA`…) están en `lib/auth/session.ts`
con la matriz completa. No escriba listas de roles sueltas.

## Server Actions

Forma estándar (ver `features/planes/actions.ts`):

```ts
"use server";

export async function guardarAlgo(_prev: Estado, formData: FormData): Promise<Estado> {
  const session = await sessionParaAccion(ROLES_X, "modulo");          // 1. autorizar
  if (!session) return { ok: false, error: "Mensaje claro para el usuario." };
  const p = esquema.safeParse(Object.fromEntries(formData));             // 2. validar con Zod
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  try {
    await withTenant(session, async (tx) => { /* 3. escribir */ });      //    siempre con withTenant
    refresh();                                                           // 4. refrescar la página
    return { ok: true, error: null, mensaje: "Guardado." };
  } catch (err) {
    const pg = errorPostgres(err);                                       // 5. traducir errores de la base
    if (pg?.code === "23514") return { ok: false, error: pg.message };
    console.error("[modulo] guardar", err);
    return { ok: false, error: "No se pudo guardar. Intente de nuevo." };
  }
}
```

- Devuelven siempre `{ ok, error, mensaje? }`; nunca lanzan errores al navegador.
- Los mensajes son para la persona del colegio: en español, sin jerga técnica.
- Errores de negocio: `throw new Rechazo("mensaje")` dentro del bloque y se devuelve `err.message`
  (`features/admin/server/comun.ts` tiene `ejecutar()`, que hace todo esto para las pantallas de administración).
- Códigos de PostgreSQL frecuentes: `23505` duplicado, `23503` / `23001` registro en uso, `23514` regla de un trigger
  (su mensaje ya está en español y se puede mostrar).

## Base de datos

- El esquema real está en `db/migrations/NNNN_nombre.sql`. **Nunca edite una migración aplicada**: cree la siguiente.
- Cada tabla nueva de un colegio lleva: `institution_id`, llaves foráneas compuestas `(institution_id, x)`, RLS con la
  política `tenant_isolation`, y auditoría (`fn_audit`) si guarda decisiones académicas o de convivencia.
- Las reglas que no deben romperse aunque la app tenga un error van **en la base** (trigger o `CHECK`), además de en la
  app.
- Después de una migración, refleje las columnas en `src/db/schema.ts`.
- Detalle y recetas en [BASE-DE-DATOS.md](BASE-DE-DATOS.md).

## Interfaz

- Tailwind con los **tokens** de `src/app/globals.css` (`text-ink`, `bg-surface`, `border-line`, `text-bad`,
  `bg-brand`…). No use colores sueltos (`#1a4fd0`, `blue-600`).
- Formularios con `components/formularios.tsx` (`campo`, `etiqueta`, `btnPrimario`, `FormAccion`, `BotonConfirmado`).
- Componente de cliente solo si hay interacción; los datos se cargan en el servidor.
- **No exporte constantes (clases, textos) desde un archivo `"use client"` para usarlas en el servidor**: llegan como
  referencias de cliente y no como texto. Póngalas en un módulo neutral (ejemplo: `consola/components/estilos.ts`).
- Animación con moderación: las clases existentes (`btn-kora`, `anim-entrar`, `anim-escalonado`) y nada en acciones de
  teclado o pantallas de uso diario.
- Accesibilidad: etiquetas en todos los campos, `role="alert"` / `role="status"` en los mensajes, foco visible.

## Fechas, notas y textos

- Fechas en hora de Colombia: `lib/fechas.ts` (`hoyISO`, `fechaCorta`, `fechaLarga`, `fechaHora`…). Nunca
  `new Date().toISOString().slice(0, 10)` para "hoy" (en la noche ya sería mañana en UTC).
- Notas: siempre con `lib/notas/calc.ts` (centésimas enteras, redondeo del colegio). Nunca sume notas con flotantes.
- Jornadas, tipos de documento y demás valores fijos: `lib/etiquetas.ts`.

## Formato, lint y pruebas

```bash
npm run format        # Prettier (160 columnas)
npm run lint          # ESLint
npm run typecheck     # TypeScript de Kora y de la consola
npm test              # pruebas (node:test), archivos *.test.ts junto al código
```

- Antes de cada commit: `typecheck`, `lint`, `test` y `format:check` sin errores.
- Pruebas para toda lógica pura nueva. Use `node:test` y `node:assert/strict` (ver `lib/notas/calc.test.ts`).

## Commits

- En español, en imperativo y con un título corto («Planes de mejoramiento», «Reorganizar el código…»).
- El cuerpo explica **qué** cambia para el colegio y **por qué**; menciona migraciones nuevas y cómo se probó.
- Un tema por commit. Formato y movimientos de archivos van en commits separados de los cambios de lógica.
