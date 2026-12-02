# Estructura del repositorio

Mapa de carpetas y archivos. Para *por qué* está así, vea [ARQUITECTURA.md](ARQUITECTURA.md); para *cómo* escribir
código nuevo, [CONVENCIONES.md](CONVENCIONES.md).

```
web/
├── src/                      PLATAFORMA DE LOS COLEGIOS
│   ├── app/                  Rutas de Next (solo rutas: páginas delgadas)
│   ├── features/             Lógica por módulo funcional (el grueso del código)
│   ├── components/           Componentes de interfaz compartidos por varios módulos
│   ├── lib/                  Utilidades compartidas (sin interfaz)
│   └── db/                   Cliente de PostgreSQL, esquema tipado y errores
├── consola/                  CONSOLA DE OPERADORES (aplicación Next aparte)
├── db/migrations/            Esquema real de la base: SQL numerado, en orden
├── scripts/                  Migraciones, datos de prueba, lanzador de la consola
├── public/                   Archivos estáticos (logos, service worker)
├── docs/                     Esta documentación
└── .github/workflows/        Reinicio nocturno de la demostración
```

## `src/app/` — rutas

Cada carpeta es una URL. Los grupos entre paréntesis no aparecen en la URL: sirven para compartir un marco.

| Carpeta | Qué contiene |
|---|---|
| `layout.tsx`, `globals.css` | Fuentes, metadatos, franja de demostración y tokens de color. |
| `(auth)/` | Pantallas **sin** menú: `login`, `cambiar-clave`, `recuperar-clave`, `restablecer-clave`, `autorizacion-datos`, `sin-acceso`. |
| `(app)/` | Pantallas **con** menú lateral (usuario con sesión). `layout.tsx` arma el menú por rol y por plan. |
| `(app)/inicio` | Reparte a cada rol a su página de inicio. |
| `(app)/docente/` | `planilla`, `asistencia`, `planes`. |
| `(app)/coordinacion/` | `periodos`, `seguimiento`, `ausentes`, `corte`, `carga`, `notas` (consolidado), `avisos`, `comision`, `boletin` (diseño). `layout.tsx` = pestañas. |
| `(app)/admin/` | `matriculas`, `personal`, `grupos`, `estructura`, `anios`, `promocion`, `certificados`, `exportar`. `layout.tsx` = pestañas. |
| `(app)/convivencia/` | Observador y procesos; nota de convivencia. |
| `(app)/portal/` | Portal del estudiante y del acudiente (`resumen`, boletín, avisos, PDF). |
| `(app)/rectoria/`, `(app)/privacidad/` | Panel de rectoría; autorizaciones de datos del usuario. |
| `**/route.ts` | Descargas y servicios: PDF, Excel, imágenes del colegio, `salir`, búsqueda pública de colegios (`api/instituciones`). |
| `verificar/`, `politica-de-datos/` | Páginas **públicas** (sin sesión). |
| `dev/correos/` | Bandeja de correos en desarrollo (no existe en producción). |

## `src/features/` — módulos

Cada carpeta es un módulo funcional con la misma forma (ver [CONVENCIONES.md](CONVENCIONES.md#estructura-de-un-módulo)).
Qué hace cada uno: [MODULOS.md](MODULOS.md).

| Módulo | Para qué |
|---|---|
| `ingreso` | Inicio de sesión, cambio de clave, selector de colegio, cuentas de prueba (`demo.ts`). |
| `recuperacion` | Recuperar la contraseña por correo. |
| `privacidad` | Política de datos y autorizaciones (Ley 1581). |
| `planilla` | Planilla de calificaciones del docente, autoguardado y modo sin conexión. |
| `asistencia` | Lista por clase. |
| `ausentes` | Reporte de ausentes del día y acumulado de fallas. |
| `periodos` | Cierre y reapertura de periodos, avance de digitación, seguimiento. |
| `corte` | Corte preventivo a mitad de periodo. |
| `carga-academica` | Asignación docente × grupo × asignatura. |
| `consolidado` | Sábana de notas por curso y periodo. |
| `tablero` | Indicadores y gráficos del resumen de coordinación. |
| `rectoria` | Panel de rectoría. |
| `convivencia` | Observador, procesos disciplinarios y nota de convivencia. |
| `avisos` | Avisos y comunicados con acuse de lectura. |
| `notificaciones` | Correos automáticos a las familias. |
| `planes` | Planes de mejoramiento. |
| `comision` | Comisión de evaluación y promoción. |
| `promocion` | Promoción masiva al año siguiente. |
| `admin` | Estructura del año: años y periodos, grados y asignaturas, grupos, matrículas. |
| `personal` | Cuentas de docentes, coordinación, rectoría y secretaría. |
| `portal` | Todo lo que ven estudiantes y acudientes, incluido el boletín (pantalla y PDF). |
| `documentos` | Diseño del boletín, logo y hoja membreteada del colegio. |
| `certificados` | Constancias y certificados: plantillas, expedición, PDF y verificación pública. |
| `exportar` | Exportaciones al SIMAT y a Excel. |

## `src/components/` — interfaz compartida

| Archivo | Qué es |
|---|---|
| `formularios.tsx` | Clases de campos y botones, `FormAccion`, `BotonConfirmado`, `Desplegable`, `Resultado`. **Úselos en todo formulario nuevo.** |
| `icons.tsx` | Íconos SVG. |
| `marca.tsx` | Logo y decoración de Kora. |
| `sello-institucion.tsx` | Logo del colegio o sus iniciales. |
| `nav-link.tsx`, `sub-nav.tsx`, `sub-nav-plan.tsx`, `menu-movil.tsx` | Navegación (lateral, pestañas y móvil). |
| `selector-grupo.tsx`, `desempeno-badge.tsx` | Selector de curso; insignia de desempeño. |

## `src/lib/` — utilidades

| Archivo | Qué hace |
|---|---|
| `auth/session.ts` | **Sesión y autorización**: `getSession`, `requireSession`, `sessionParaAccion`, `exigirModulo`, `tieneModulo`, grupos de roles (`ROLES_*`). |
| `auth/password.ts` | Contraseñas (bcrypt) y su política. |
| `auth/encabezado.ts` | Datos del encabezado (colegio, periodo, carga del docente). |
| `notas/calc.ts` | **Cálculo puro de notas** (definitivas, redondeo, desempeño, validación de lo digitado). |
| `notas/escala.ts` | Lee la escala del colegio de la base. |
| `modulos.ts` | Catálogo de módulos y planes. |
| `etiquetas.ts` | Jornadas, tipos de documento, tipos de anotación y sus textos. |
| `fechas.ts` | Fechas en hora de Colombia y sus formatos. |
| `texto.ts` | Sin tildes, iniciales, nombres de archivo, base64url. |
| `correo.ts` | Bandeja de salida y envío SMTP. |
| `xlsx.ts` | Generador de Excel y CSV. |
| `http.ts` | IP del cliente (solo detrás de un proxy de confianza). |
| `demo.ts` | Modo demostración. |

## `src/db/`

| Archivo | Qué es |
|---|---|
| `schema.ts` | Espejo tipado de las tablas para Drizzle. **La verdad está en `db/migrations/`.** |
| `client.ts` | Conexión (`DATABASE_URL` o variables `PG*`) y `withTenant()`. |
| `errors.ts` | `errorPostgres()`: extrae código y mensaje del error de la base. |

## `consola/`

Misma forma que `src/`, en pequeño: `app/` (rutas), `features/` (`acceso`, `colegios`, `operadores`), `components/`
(`estilos.ts`, `ui.tsx`, `confirmar.tsx`) y `lib/` (`sesion.ts`, `totp.ts`, `db.ts`). Usa el alias `@consola/…` para
lo suyo y `@/…` para lo que toma de `src/`. Ver [CONSOLA.md](CONSOLA.md).

## `scripts/`

| Archivo | Para qué |
|---|---|
| `migrate.ts` | Aplica las migraciones pendientes (`npm run db:migrate`) o reinicia el esquema (`--reset`). |
| `seed.ts` | Carga los tres colegios ficticios de prueba. |
| `consola.mjs` | Lanza la consola con las variables de `.env.local`. |
| `crear-operador.ts` | Crea una cuenta de la consola (`npm run consola:operador`). |
