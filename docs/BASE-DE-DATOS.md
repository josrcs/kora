# Base de datos

PostgreSQL 15+ con las extensiones `pg_trgm` y `btree_gist`. **La base contiene reglas de negocio**: no la trate
como un simple almacén.

## Fuente de verdad

- `db/migrations/NNNN_nombre.sql` define todo: tablas, restricciones, triggers, RLS, vistas y funciones.
- `src/db/schema.ts` es el **espejo tipado** para Drizzle (columnas y llaves). Si cambia una migración, actualícelo.
- `npm run db:migrate` aplica en orden las migraciones pendientes y las registra en `schema_migrations`.
- `npm run db:reset` (solo desarrollo, nunca sobre `public`) borra el esquema `DB_SCHEMA`, lo recrea y carga los datos
  de prueba.

## Migraciones

| # | Qué agrega |
|---|---|
| 0001 | **Esquema base**: colegios, usuarios, escala de desempeño, años, periodos, grados, grupos, áreas, asignaturas, carga académica, matrículas, acudientes, logros, notas, observador, auditoría, vistas de reporte, RLS. |
| 0002 | Intentos de ingreso, versión de sesión, búsqueda sin tildes. |
| 0003 | Historial de cierres y reaperturas; cierre de periodos en orden. |
| 0004 | Cambio de grupo a mitad de año llevando las notas (`fn_trasladar_matricula`). |
| 0005 | Rol rector, procesos disciplinarios, autoría de notas. |
| 0006 | Actividades, recuperación con tope y corte preventivo. |
| 0007 | Nota de convivencia, avisos con acuse de lectura, autorizaciones de datos (inmutables). |
| 0008 | Asistencia por clase; la base recalcula las fallas de la planilla. |
| 0009 | Avisos dirigidos a un grado o a un curso. |
| 0010 | Comisión de evaluación y promoción (actas y decisiones). |
| 0011 | Bandeja de correo saliente y recuperación de contraseña. |
| 0012 | Planes de mejoramiento. |
| 0013 | Certificados expedidos (inmutables) y verificación pública. |
| 0014 | Plan por colegio (módulos, tope, vigencia), operadores de la consola, archivos del colegio, diseño del boletín y plantillas de certificados. |

## Tablas por área

| Área | Tablas |
|---|---|
| Colegio y cuentas | `institutions` (incluye escala y plan), `users`, `login_attempts`, `password_resets`, `data_consents` |
| Calendario y estructura | `academic_years`, `periods`, `period_events`, `grade_levels`, `groups`, `areas`, `subjects`, `teacher_assignments` |
| Matrícula | `enrollments`, `student_guardians` |
| Evaluación | `performance_levels`, `achievements`, `achievement_scores`, `activities`, `activity_scores`, `grades`, `preventive_cuts`, `preventive_cut_grades` |
| Asistencia y convivencia | `attendance_sessions`, `attendance_records`, `student_observer`, `convivencia_grades` |
| Comunicación | `announcements`, `announcement_reads`, `email_outbox` |
| Fin de año | `improvement_plans`, `promotion_acts`, `promotion_decisions` |
| Documentos | `issued_certificates`, `certificate_templates`, `document_settings`, `institution_files` |
| Consola | `operators`, `operator_login_attempts`, `operator_audit` |
| Auditoría | `audit_log` |

## Mecanismos clave

**Multi-colegio.** Toda tabla de un colegio tiene `institution_id` y llaves foráneas compuestas
`(institution_id, x_id)`. RLS (`tenant_isolation`) filtra por `app_institution_id()`, que la app fija en cada
transacción con `withTenant()`. `app_user_id()` dice quién hizo el cambio (para la auditoría).

**Triggers de validación** (ejemplos): `fn_assert_periodo_abierto` (no se escribe en periodos cerrados),
`fn_assert_editor_asignacion` (solo el docente asignado o coordinación califican), `fn_assert_rol` (el rol correcto
en cada columna de autoría), notas dentro de la escala y con los decimales del colegio, porcentajes que no pasan de 100.

**Cálculos en la base.** `grades.nota_final` es una columna generada (`coalesce(nota_recuperacion, nota)`); la
asistencia recalcula `grades.fallas`.

**Inmutables.** `data_consents`, `issued_certificates` y `operator_audit` rechazan modificaciones y borrados.

**Auditoría.** `fn_audit` guarda en `audit_log` el antes, el después y el autor de cada cambio en las tablas académicas
y de convivencia.

## Cómo agregar una tabla

1. Cree `db/migrations/00NN_nombre.sql` (siguiente número) con `BEGIN; … COMMIT;`.
2. Incluya `institution_id`, llaves compuestas, `created_at`/`updated_at` (con `fn_touch_updated_at`), RLS con
   `tenant_isolation` y, si aplica, `fn_audit` y un trigger de autoría con `fn_assert_rol`.
3. Agregue al final, comentados, los `GRANT` para el rol de la app en producción.
4. `npm run db:migrate` y refleje la tabla en `src/db/schema.ts`.
5. Lea y escriba siempre con `withTenant()`.

Use `0012_planes_mejoramiento.sql` como modelo: es corta y tiene todas las piezas.

## Datos de prueba

`scripts/seed.ts` crea tres colegios ficticios a escala real (2.024 estudiantes cada uno, 40 docentes, unas 300.000
notas) con las cuentas de `features/ingreso/demo.ts`. Tarda alrededor de un minuto y se niega a correr en producción
salvo en la demostración (`KORA_DEMO=1`).
