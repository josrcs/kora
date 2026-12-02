# Cómo agregar una función nueva

Receta paso a paso, con el ejemplo de un módulo imaginario: **«Salidas pedagógicas»** (coordinación registra una
salida y los acudientes la ven en el portal). Siga el orden: cada paso se apoya en el anterior.

## 1. Decida dónde vive

- ¿Es un módulo nuevo o parte de uno existente? Revise [MODULOS.md](MODULOS.md).
- ¿Lo debe contratar el colegio? Agréguelo al catálogo en `src/lib/modulos.ts` (`MODULOS` y, si aplica, a los
  `PLANES`). Si es parte del núcleo, no hace falta.

## 2. Base de datos

1. `db/migrations/0015_salidas_pedagogicas.sql` (el siguiente número), tomando como modelo `0012_planes_mejoramiento.sql`:
   `institution_id`, llaves compuestas, RLS `tenant_isolation`, trigger de autoría (`fn_assert_rol`) y `fn_audit`.
2. `npm run db:migrate`.
3. Agregue la tabla a `src/db/schema.ts`.

## 3. Lógica del servidor

```
src/features/salidas/
├── types.ts       esquemas Zod y tipos compartidos (sin "server-only")
├── server.ts      import "server-only"; lecturas con withTenant()
└── actions.ts     "use server"; crear, editar, eliminar
```

- Lecturas: `withTenant(session, (tx) => …)` y filtrar también por `session.institutionId`.
- Acciones: siga la forma de [CONVENCIONES.md](CONVENCIONES.md#server-actions) (autorizar con
  `sessionParaAccion(ROLES_COORDINACION, "salidas")`, validar con Zod, `withTenant`, `refresh()`, `{ ok, error }`).
- Si avisa por correo: agregue una función en `features/notificaciones/server.ts` (respeta el módulo `correo`).

## 4. Interfaz

1. Componentes en `src/features/salidas/components/`. Formularios con `@/components/formularios`.
2. Página delgada en `src/app/(app)/coordinacion/salidas/page.tsx`:

   ```tsx
   export default function SalidasPage() {
     return (
       <Suspense fallback={<Cargando />}>
         <Contenido />
       </Suspense>
     );
   }

   async function Contenido() {
     const session = await requireSession(ROLES_COORDINACION);
     exigirModulo(session, "salidas");
     const datos = await getSalidas(session);
     return <ListaSalidas datos={datos} />;
   }
   ```

3. Menú: agregue el ítem en `src/app/(app)/layout.tsx` con `modulo: "salidas"`, y la pestaña en
   `src/app/(app)/coordinacion/layout.tsx`.
4. Si lo ven las familias: una pestaña en `src/app/(app)/portal/page.tsx` (con su `modulo`).
5. Ejecute `npx next typegen` para que TypeScript conozca la ruta nueva.

## 5. Pruebas y revisión

- Lógica pura → archivo `*.test.ts` al lado.
- `npm run typecheck && npm run lint && npm test && npm run format:check`.
- Pruébelo en el navegador con las cuentas de prueba (`npm run dev`, puerto 3000) con al menos dos roles, y con el
  módulo apagado desde la consola para confirmar que desaparece.

## 6. Documente

- Una sección en [MODULOS.md](MODULOS.md) (qué hace, ruta, rol, plan y tablas).
- La migración en la tabla de [BASE-DE-DATOS.md](BASE-DE-DATOS.md).
- Términos nuevos en [GLOSARIO.md](GLOSARIO.md).
