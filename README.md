<p align="center"><img src="public/kora-logo.png" alt="Kora · Plataforma de Gestión Académica" width="420"></p>

# Kora · Gestión académica multi-institución

Plataforma web de calificaciones y gestión académica para colegios de Colombia (SIEE · Decreto 1290 de 2009): planillas,
boletines, asistencia, convivencia, comisión de promoción, certificados y portal para estudiantes y acudientes. Un solo
despliegue atiende a muchos colegios, cada uno con sus datos aislados y su plan contratado.

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · PostgreSQL 15+.

> **Estado:** en desarrollo. Los colegios, códigos DANE, personas y documentos de los datos de prueba son ficticios.
>
> **Seguridad:** antes de usar Kora con datos reales, lea [docs/SEGURIDAD.md](docs/SEGURIDAD.md).

## Documentación

Si es nuevo en el proyecto, léala en este orden:

| Documento | Para qué |
|---|---|
| [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) | Cómo está hecho Kora y por qué: capas, seguridad, multi-colegio, flujo de una petición. |
| [docs/ESTRUCTURA.md](docs/ESTRUCTURA.md) | Mapa de carpetas y archivos. |
| [docs/CONVENCIONES.md](docs/CONVENCIONES.md) | Reglas para escribir código: nombres, módulos, autorización, Server Actions, estilos. |
| [docs/MODULOS.md](docs/MODULOS.md) | Qué hace cada módulo, sus rutas, roles, plan y tablas. |
| [docs/BASE-DE-DATOS.md](docs/BASE-DE-DATOS.md) | Migraciones, tablas, RLS, triggers y cómo agregar una tabla. |
| [docs/GLOSARIO.md](docs/GLOSARIO.md) | Términos del colegio colombiano y su nombre en el código. |
| [docs/NUEVA-FUNCION.md](docs/NUEVA-FUNCION.md) | Receta para agregar una función de principio a fin. |
| [docs/SEGURIDAD.md](docs/SEGURIDAD.md) | Lista de verificación para producción y medidas implementadas. |
| [docs/CONSOLA.md](docs/CONSOLA.md) | Consola de operadores (alta de colegios, planes y directivos). |
| [docs/DEMO.md](docs/DEMO.md) | Cómo publicar la demostración pública. |

## Puesta en marcha

Requisitos: Node.js 20+ y PostgreSQL 15+ (con `pg_trgm` y `btree_gist`).

```bash
git clone https://github.com/josrcs/kora.git
cd kora
npm install
cp .env.example .env.local     # ajustar PG* (o DATABASE_URL), SESSION_SECRET y DB_SCHEMA
npm run db:reset               # (desarrollo) recrea el esquema, aplica migraciones y carga los datos de prueba
npm run dev                    # http://localhost:3000
```

| Script | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Plataforma de los colegios. |
| `npm run consola:dev` / `consola:build` / `consola:start` | Consola de operadores (puerto 3300). |
| `npm run consola:operador -- --email … --nombre "…" --rol DUENO` | Crea una cuenta de la consola. |
| `npm run db:migrate` | Aplica las migraciones pendientes de `db/migrations`. |
| `npm run db:seed` | Carga los colegios de prueba (no corre en producción). |
| `npm run db:reset` | Borra `DB_SCHEMA` y lo recrea con datos de prueba (solo desarrollo, nunca sobre `public`). |
| `npm run demo:reset` | Reinicia la demostración pública (`KORA_DEMO=1`). |
| `npm run typecheck` | TypeScript de la plataforma y de la consola. |
| `npm run lint` | ESLint. |
| `npm test` | Pruebas (`*.test.ts`). |
| `npm run format` / `format:check` | Prettier. |

## Usuarios de prueba

Tres colegios a escala real (`npm run db:reset`, ~1 minuto): **11 grados × 4 salones × 46 = 2.024 estudiantes** cada uno,
40 docentes y unas 300.000 notas de actividades. En `/login` elija colegio y **perfil**; en desarrollo la pantalla lista
estas cuentas y las autocompleta con un clic. Fuente única: `src/features/ingreso/demo.ts`.

| Perfil | Documento (igual en los 3 colegios) | Clave | Qué ve |
|---|---|---|---|
| Coordinador | `1000000003` | `Coordinador2026` | Todo: todas las planillas, cierre de periodos, corte preventivo, carga, convivencia |
| Rector | `1000000002` | `Rector2026` | Promedios de la institución y curso por curso; anotaciones. Nada académico editable |
| Docente | `1000000004` | `Docente2026` | Matemáticas 9° a 11° (12 cursos): solo sus planillas |
| Docente | `1000000005` | `Docente2026` | Titular de 3°-A (primaria: todas las asignaturas de su salón) |
| Secretaría | `1000000001` | `Admin2026` | Matrículas, grupos, grados, años, certificados. **No ve notas** (salvo al expedir un certificado) |

| Colegio | Estudiantes (`Estudiante2026`) | Acudiente (`Acudiente2026`) |
|---|---|---|
| IED Los Almendros (Barranquilla) | `1100000001` Valeria (9-A) · `1100000002` Mateo (9-A) · `1100000003` Mariana (9-B) | `52000001` (madre de Valeria y Mateo) |
| IED Los Corales (Cartagena) | `1200000001` Sebastián (10-A) | `53000001` |
| IE Técnica Industrial Las Palmas (Soledad) | `1300000001` Valentina (11-A) | `54000001` |

El personal usa los mismos documentos en los tres colegios **a propósito**: son personas distintas (prueba de
aislamiento entre colegios). Los demás usuarios del seed tienen la clave `Kora.2026` y deben cambiarla al primer ingreso.
Cada cuenta acepta la política de datos en su primer ingreso.

## Estructura en una mirada

```
src/app/         rutas (páginas delgadas)        src/lib/        utilidades (sesión, notas, fechas, Excel…)
src/features/    lógica por módulo                src/db/         cliente, esquema tipado, errores
src/components/  interfaz compartida              db/migrations/  esquema real de la base (SQL)
consola/         consola de operadores            docs/           documentación
```

Detalle en [docs/ESTRUCTURA.md](docs/ESTRUCTURA.md).
