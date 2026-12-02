# Arquitectura de Kora

Este documento explica **cómo está hecho Kora y por qué**. Si es la primera vez que abre el código, léalo completo
antes de tocar nada; después use [ESTRUCTURA.md](ESTRUCTURA.md) como mapa y [CONVENCIONES.md](CONVENCIONES.md) como
reglamento.

## 1. Qué es Kora

Plataforma web de gestión académica para colegios de Colombia (calificaciones según el Decreto 1290, boletines,
asistencia, convivencia, certificados…). **Un solo despliegue atiende a muchos colegios** (multi-institución): cada
colegio ve solo sus datos.

Son **dos aplicaciones** en el mismo repositorio, que comparten la base de datos:

| Aplicación | Carpeta | Quién la usa | Puerto en desarrollo |
|---|---|---|---|
| **Kora** (plataforma) | `src/` | Personas de cada colegio: estudiantes, acudientes, docentes, coordinación, rectoría, secretaría | 3000 |
| **Consola de operadores** | `consola/` | Solo el equipo de Kora: da de alta colegios, planes y directivos | 3300 |

## 2. Tecnologías

| Pieza | Uso |
|---|---|
| **Next.js 16** (App Router, Server Components, Server Actions, Cache Components) | Interfaz y servidor en un mismo proyecto. Ojo: es una versión con cambios; ante dudas, la documentación está en `node_modules/next/dist/docs/`. |
| **React 19** | Componentes. Casi todo se renderiza en el servidor; solo lo interactivo es componente de cliente (`"use client"`). |
| **TypeScript** estricto | Todo el código. |
| **Tailwind CSS 4** | Estilos, con los colores de Kora como *tokens* en `src/app/globals.css`. |
| **PostgreSQL 15+** | Base de datos. **Contiene reglas de negocio** (triggers, RLS), no solo datos. |
| **Drizzle ORM** | Consultas tipadas. El esquema real está en las migraciones SQL; `src/db/schema.ts` es su espejo tipado. |
| **Zod** | Valida toda entrada que llega del navegador. |
| **@react-pdf/renderer** | Boletines y certificados en PDF. |
| **jose / bcryptjs** | Sesiones firmadas (JWT) y contraseñas. |
| **nodemailer** | Correo saliente (con bandeja en la base). |

## 3. Vista general

```mermaid
flowchart LR
  subgraph Navegador
    P[Páginas de Kora]
    C[Consola de operadores]
  end
  subgraph "Servidor Next (src/)"
    R[app/ · rutas y páginas] --> F[features/ · lógica por módulo]
    F --> L[lib/ · utilidades compartidas]
    F --> D[db/ · cliente y esquema]
  end
  subgraph "Servidor Next (consola/)"
    CR[app/ · rutas] --> CF[features/] --> D
  end
  P -- HTTPS --> R
  C -- HTTPS --> CR
  D -- SQL con RLS --> PG[(PostgreSQL<br/>triggers · RLS · auditoría)]
```

La dependencia va **siempre en un sentido**: `app` → `features` → `lib` y `db`. Un módulo de `features/` puede usar
otro módulo (por ejemplo, `planes` usa `notificaciones`), pero `lib/` y `db/` nunca importan de `features/`.

## 4. Las tres capas de seguridad

Kora maneja datos de menores, por eso cada regla importante se aplica **en tres lugares**:

1. **La interfaz** oculta lo que no corresponde (menú por rol y por plan). Es comodidad, no seguridad.
2. **El servidor** vuelve a verificar en **cada página y cada acción**: sesión, rol, política de datos aceptada, clave
   definitiva y módulo del plan (`src/lib/auth/session.ts`). Nunca confía en lo que dice el navegador.
3. **La base de datos** es la última línea de defensa:
   - **RLS** (Row Level Security): cada consulta solo ve filas de `app.institution_id`, que fija `withTenant()`.
   - **Llaves foráneas compuestas** `(institution_id, id)`: es imposible que una nota de un colegio apunte a una
     matrícula de otro.
   - **Triggers** que rechazan lo inválido: escribir en un periodo cerrado, notas fuera de la escala, que un docente
     califique una asignatura que no es suya, porcentajes que pasan de 100 %, etc.
   - **Auditoría** (`audit_log`) de cada cambio en notas, asistencia, convivencia, periodos y más.

> RLS solo aplica a un usuario de base de datos que **no** sea dueño de las tablas. En producción la app debe
> conectarse con un rol propio (ver [SEGURIDAD.md](SEGURIDAD.md)).

## 5. Cómo viaja una petición

### Leer (una página)

```mermaid
sequenceDiagram
  participant N as Navegador
  participant P as page.tsx (app/)
  participant S as lib/auth/session
  participant F as features/x/server
  participant DB as PostgreSQL
  N->>P: GET /coordinacion/ausentes
  P->>S: requireSession(ROLES) + exigirModulo()
  S-->>P: sesión (o redirige a /login, /sin-acceso…)
  P->>F: getReporteAusentes(session, …)
  F->>DB: withTenant(): SET LOCAL app.institution_id + consultas
  DB-->>F: filas (solo del colegio, por RLS)
  F-->>P: datos tipados
  P-->>N: HTML transmitido en streaming (dentro de <Suspense>)
```

Las páginas son **delgadas**: autorizan, piden los datos a `features/*/server` y componen componentes. Todo lo que
depende de la sesión va dentro de `<Suspense>` (requisito de Cache Components).

### Escribir (una Server Action)

1. Un componente de cliente llama a la acción (`features/x/actions.ts`, marcada con `"use server"`).
2. La acción llama a `sessionParaAccion(ROLES, "modulo")`. Si no hay permiso, devuelve un error (no redirige).
3. Valida la entrada con **Zod**.
4. Escribe dentro de `withTenant()` (una transacción con el contexto del colegio). Los triggers validan de nuevo.
5. Traduce los errores de PostgreSQL a mensajes en español (`errorPostgres()`).
6. Llama a `refresh()` para que la página se actualice, y devuelve `{ ok, error, mensaje }`.

Las descargas (PDF, Excel) son *Route Handlers* (`route.ts`) y usan la misma verificación (`sessionParaAccion`).

## 6. Multi-colegio

- Toda tabla de negocio tiene `institution_id`.
- `withTenant(session, fn)` (`src/db/client.ts`) abre una transacción y ejecuta
  `SET LOCAL app.institution_id` y `app.user_id`. Con eso se activan RLS y la auditoría sabe quién hizo el cambio.
- **Toda lectura o escritura de datos de un colegio pasa por `withTenant()`.** Las únicas excepciones son la tabla
  `institutions` (sin RLS; se filtra explícitamente por id) y la verificación pública de certificados (una función
  `SECURITY DEFINER` que no devuelve notas).

## 7. Sesiones, roles y planes

- **Sesión**: JWT firmado en una cookie `httpOnly` de 8 horas (`src/lib/auth/session.ts`). Solo guarda ids; el usuario
  se vuelve a leer de la base en cada petición, así que desactivar una cuenta o cambiar la clave surte efecto de
  inmediato (`sesion_version`).
- **Roles**: `STUDENT`, `GUARDIAN`, `TEACHER`, `COORDINATOR`, `RECTOR`, `ADMIN` (secretaría). La matriz de permisos
  está comentada en `session.ts` y en [MODULOS.md](MODULOS.md).
- **Política de datos** (Ley 1581): sin aceptación vigente, ninguna página ni acción funciona.
- **Plan del colegio**: cada colegio tiene una lista de **módulos** contratados (`institutions.modulos`, catálogo en
  `src/lib/modulos.ts`). La sesión los trae; `exigirModulo()` (páginas), `sessionParaAccion(roles, modulo)` (acciones y
  descargas) y el menú (`modulo` en cada ítem) los respetan. El **núcleo** (planilla, boletín, matrículas…) siempre está.

## 8. Notas: un solo cálculo

`src/lib/notas/calc.ts` es **código puro** (sin base de datos ni React) que se usa igual en el navegador (la planilla
calcula en vivo) y en el servidor (que recalcula al guardar y es quien manda). Trabaja en **centésimas enteras** para
evitar errores de coma flotante, y redondea según `institutions.decimales_nota` antes de ubicar el desempeño.
La escala (mínimo, máximo, nota aprobatoria, rangos de desempeño) es **dato** de cada colegio, no código.

## 9. Piezas transversales

| Pieza | Dónde | Cómo funciona |
|---|---|---|
| Correo | `src/lib/correo.ts` | Todo correo se guarda primero en `email_outbox` (en la misma transacción del cambio) y se envía por SMTP **después** de responder al usuario (`after()`). Sin SMTP quedan en `/dev/correos`. |
| Avisos automáticos | `features/notificaciones` | Boletín publicado, inasistencias, anotaciones, planes, comunicados. Nunca incluyen notas ni el contenido de una anotación (datos de menores). |
| PDF | `features/portal/pdf`, `features/certificados/pdf` | `@react-pdf/renderer` en el servidor; el diseño del boletín y las plantillas de certificados son datos del colegio. |
| Excel | `src/lib/xlsx.ts` | Generador .xlsx propio, sin dependencias. |
| Archivos del colegio | `institution_files` + `/archivos/[tipo]` | Logo y hoja membreteada (PNG/JPG, 2 MB) guardados en la base. |
| Sin conexión | `features/planilla/borrador.ts` + `public/sw.js` | Lo pendiente de la planilla se guarda en `localStorage`; un service worker (solo en producción) permite abrir la planilla sin red. |
| Demostración | `src/lib/demo.ts` | `KORA_DEMO=1`: cuentas visibles, franja de datos ficticios, sin correo. Ver [DEMO.md](DEMO.md). |

## 10. La consola de operadores

Aplicación Next aparte (`consola/`) con su propia cookie, secreto y tabla de cuentas (`operators`), doble factor
obligatorio y bitácora inmutable (`operator_audit`). Importa de `src/` solo el esquema, el cliente de base de datos y
algunas utilidades (`@/…`). Detalle en [CONSOLA.md](CONSOLA.md).

## 11. Decisiones que conviene no romper

- **La base es la fuente de verdad del esquema** (`db/migrations/*.sql`). Si cambia una migración, actualice
  `src/db/schema.ts`.
- **Nunca se edita una migración ya aplicada**: se crea la siguiente (`0015_…`).
- **La definitiva de un periodo la calcula el servidor**; el navegador solo la muestra.
- **Cerrar un periodo bloquea la edición, no la consulta.** La recuperación es la única escritura permitida en un
  periodo cerrado, dentro de su ventana.
- **Registros inmutables**: autorizaciones de datos, certificados expedidos y bitácora de la consola no se editan ni
  se borran (lo exigen triggers).
- **Salir** es un POST nativo (no una Server Action) que recarga la página: en los computadores compartidos del
  colegio no deben quedar en memoria páginas del usuario anterior.
