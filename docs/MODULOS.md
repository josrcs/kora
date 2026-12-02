# Módulos de Kora

Qué hace cada parte de Kora, dónde está el código, quién la usa y qué tablas toca. **Plan** indica el módulo
contratable que la habilita (`src/lib/modulos.ts`); «núcleo» = siempre disponible.

## Roles y permisos

| | Planillas y notas | Coordinación | Administración | Rectoría | Observador | Procesos disciplinarios | Portal |
|---|---|---|---|---|---|---|---|
| Estudiante / acudiente | – | – | – | – | – | – | solo lo suyo |
| Docente | **solo sus asignaciones** | – | – | – | sus estudiantes (desde la planilla) | – | – |
| Coordinador | **todas (el único)** | ✓ | ✓ | ✓ | todo el colegio | abrir y cerrar | – |
| Rector | – | – | – | ✓ | todo el colegio | – | – |
| Secretaría | – | – | ✓ | – | – | – | – |

La base lo repite: solo el docente asignado o coordinación escriben notas (`fn_assert_editor_asignacion`), un periodo
cerrado no admite cambios salvo la recuperación en su ventana, y solo coordinación abre o cierra procesos.

---

## Ingreso y cuentas

### Ingreso — `features/ingreso` · rutas `/login`, `/cambiar-clave`, `/salir` · núcleo
- Una sola pantalla: tarjetas de colegios con buscador (nombre, municipio o DANE, sin tildes), perfil y credenciales.
  El navegador recuerda el último colegio. En desarrollo lista las cuentas de prueba (`demo.ts`, fuente única).
- Mensaje genérico ante error (bcrypt corre igual con un hash señuelo: no revela qué documentos existen).
- **Bloqueo** (`login_attempts`): 5 fallos por documento, o 15 documentos distintos desde una IP, bloquean 15 minutos.
- Clave temporal: si `debe_cambiar_password`, toda página redirige a `/cambiar-clave`.
- **Salir** es un POST nativo a `/salir` que recarga: no quedan páginas del usuario anterior en memoria.

### Recuperar contraseña — `features/recuperacion` · `/recuperar-clave`, `/restablecer-clave` · núcleo
Enlace de un solo uso al correo registrado, válido 30 minutos; solo se guarda el hash del token
(`password_resets`). Respuesta idéntica exista o no la cuenta; límite de solicitudes por cuenta e IP.

### Privacidad (Ley 1581) — `features/privacidad` · `/autorizacion-datos`, `/privacidad`, `/politica-de-datos` · núcleo
- Al matricular, la secretaría registra al representante legal que autorizó el tratamiento de datos; sin eso no se
  crea la cuenta.
- En el primer ingreso cada usuario acepta la política (va **antes** del cambio de clave). «No acepto» cierra la sesión.
- `data_consents` es **inmutable**. Cambiar `VERSION_POLITICA` (`politica.ts`) obliga a todos a aceptar de nuevo.

### Personal — `features/personal` · `/admin/personal` · núcleo
Cuentas de docentes, coordinación, rectoría y secretaría con clave temporal; editar, desactivar, nueva clave. Solo
coordinación gestiona cuentas de coordinación y rectoría; siempre queda al menos un coordinador activo.

---

## Estructura del año (administración) — `features/admin` · núcleo

| Pantalla | Qué permite |
|---|---|
| `/admin/anios` | Crear un año lectivo con N periodos repartidos en partes iguales; ajustar fechas y porcentajes; activarlo. |
| `/admin/estructura` | Grados (prejardín a 13°), áreas con su orden en el boletín y asignaturas (las usadas se desactivan, no se borran). |
| `/admin/grupos` | Grupos por año con grado, jornada y capacidad. |
| `/admin/matriculas` | Matricular (crea la cuenta con clave temporal si no existe), cambiar de grupo llevando las notas (`fn_trasladar_matricula`), retirar, nueva clave. Respeta el **tope de estudiantes** del plan. |

Las acciones de estas pantallas pasan por `ejecutar()` (`admin/server/comun.ts`): autoriza, traduce errores de la base
y refresca.

### Carga académica — `features/carga-academica` · `/coordinacion/carga` · núcleo
Por grupo: docente e intensidad horaria de cada asignatura y director de grupo. Una asignación con notas no se borra;
se cambia el docente y las notas pasan al nuevo.

---

## Calificaciones

### Planilla — `features/planilla` · `/docente/planilla` · núcleo
- Grilla tipo hoja de cálculo: `Enter`/flechas/`Tab`, `Esc` deshace, `45` → 4.5, pegar rangos desde Excel.
- **Actividades** con porcentaje (no suman más de 100 %). La definitiva la calcula el servidor con `lib/notas/calc.ts`
  y existe cuando todas las actividades tienen nota; sin actividades se digita la definitiva.
- **Autoguardado** (`use-autosave.ts`): agrupa por celda, espera 800 ms, un envío a la vez, reintentos, guarda al
  ocultar la pestaña.
- **Sin conexión** (plan `sin_conexion`): lo pendiente se guarda en el equipo (`borrador.ts`) y se envía al volver la
  señal; un service worker (`public/sw.js`, solo producción) abre la planilla sin red.
- Periodo cerrado = solo lectura. **Recuperación**: en el periodo siguiente aparece la columna de recuperación, solo para
  quienes perdieron, con tope `institutions.nota_max_recuperacion`. `grades.nota_final = coalesce(recuperación, nota)`.
- Tablas: `grades`, `activities`, `activity_scores`, `achievements`.

### Periodos y seguimiento — `features/periodos` · `/coordinacion/periodos`, `/coordinacion/seguimiento` · núcleo
Cerrar (bloquea planillas y **publica** el boletín), reabrir (con motivo), editar fechas y plazo de notas. Cada cierre
queda en `period_events`. La base impide cerrar un periodo con uno anterior abierto. El seguimiento muestra el avance por
docente y asignación.

### Corte preventivo — `features/corte` · `/coordinacion/corte` · plan `corte`
A mitad de periodo coordinación toma una foto de las notas parciales (`fn_generar_corte_preventivo`); aparece en la
planilla, en un reporte por grado y en el **informe preventivo** del portal.

### Consolidado — `features/consolidado` · `/coordinacion/notas` · núcleo
Sábana estudiantes × asignaturas de cualquier periodo, también cerrado. Descarga en Excel con el plan `exportaciones`.

### Resumen de coordinación — `features/tablero` · `/coordinacion` · núcleo
Avance de digitación, promedio, reparto por desempeño, reprobación por asignatura y estudiantes con 3+ asignaturas en
bajo (acumulado del año). Cada gráfico tiene tooltip y vista de tabla.

### Rectoría — `features/rectoria` · `/rectoria` · plan `rectoria`
Promedios de la institución y curso por curso, sin nada editable.

---

## Asistencia y convivencia

### Asistencia diaria — `features/asistencia` · `/docente/asistencia` · plan `asistencia`
Lista por clase (presente, ausente, tarde, excusa). La base recalcula las fallas de la planilla (ausente y excusa
suman; tarde no). No se pasa lista en fechas futuras ni en periodos cerrados. Tablas: `attendance_sessions`,
`attendance_records`.

### Ausentes del día — `features/ausentes` · `/coordinacion/ausentes` · plan `asistencia`
Quién faltó en una fecha en todo el colegio (con el teléfono del acudiente) y quién acumula fallas sin excusa en el
periodo o el año. Descarga en Excel.

### Convivencia — `features/convivencia` · `/convivencia`, `/convivencia/notas` · plan `convivencia`
- **Observador**: anotaciones (académica, disciplinaria, convivencia, felicitación, compromiso; situaciones tipo I–III
  de la Ley 1620). El acudiente las firma y el estudiante presenta descargos desde el portal. `student_observer`.
- **Procesos disciplinarios**: solo coordinación los abre y cierra.
- **Nota de convivencia**: una por estudiante y periodo (coordinación o director de grupo). `convivencia_grades`.

---

## Comunicación

### Avisos — `features/avisos` · `/coordinacion/avisos`, `/portal/avisos` · plan `avisos`
Avisos, comunicados o urgentes para todos, estudiantes o acudientes, del colegio, un grado o un curso; fijar, archivar,
**acuse de lectura**, envío opcional por correo. `announcements`, `announcement_reads`.

### Notificaciones por correo — `features/notificaciones` · plan `correo`
Boletín publicado, inasistencia, anotación nueva, plan de mejoramiento, comunicados. Sin notas ni contenido de
anotaciones; cada usuario puede desactivarlas en Privacidad. Pasan por la bandeja `email_outbox` (`lib/correo.ts`).

---

## Portal de estudiantes y acudientes — `features/portal` · `/portal`, `/portal/resumen` · núcleo
- Pestañas: boletín (pantalla y PDF), informe preventivo, convivencia, asistencia, planes, observador. Las pestañas de
  módulos no contratados no aparecen.
- **Panel del acudiente** (`/portal/resumen`): una tarjeta por hijo con promedio, tendencia, asignaturas en bajo,
  convivencia, fallas, anotaciones por firmar y planes pendientes.
- Quién puede ver a un estudiante: `server/acceso.ts` (`puedeVerEstudiante`).
- Boletín en PDF: `pdf/boletin-pdf.tsx`, con el diseño del colegio.

---

## Fin de año

### Planes de mejoramiento — `features/planes` · `/docente/planes` · plan `planes`
El docente asigna actividades de recuperación con fecha a quien perdió; registra entrega y resultado. El estudiante y
el acudiente las ven en el portal. `improvement_plans`.

### Comisión de evaluación y promoción — `features/comision` · `/coordinacion/comision` · plan `comision`
Acumulado anual por asignatura, sugerencia según el SIEE (`institutions.max_asignaturas_perdidas`), decisión por
estudiante y acta por grado. `promotion_acts`, `promotion_decisions`.

### Promoción de año — `features/promocion` · `/admin/promocion` · plan `comision`
Matricula en el año siguiente a quien tiene decisión de la comisión (grado siguiente o el mismo). Idempotente.

---

## Documentos

### Diseño del boletín y archivos del colegio — `features/documentos` · `/coordinacion/boletin` · plan `documentos`
Título, color, papel, logo, secciones visibles, firmas y mensaje final, con vista previa en PDF sin guardar. Logo y hoja
membreteada en `institution_files`, servidos en `/archivos/logo` y `/archivos/membrete`. `document_settings`.

### Certificados y constancias — `features/certificados` · `/admin/certificados` · plan `certificados`
- Expedir: buscar al estudiante, elegir plantilla, un clic = registro + PDF. Consecutivo por año, código de
  verificación y copia de la plantilla en el documento (`issued_certificates`, **inmutable**).
- Plantillas (`/admin/certificados/plantillas`, plan `documentos`): texto libre con **negrita** y datos automáticos
  (`plantillas.ts`), hoja membreteada de fondo. Las de Kora se duplican, no se editan. `certificate_templates`.
- Verificación pública: `/verificar/<código>` (función `fn_verificar_certificado`, sin notas).

### Exportaciones — `features/exportar` · `/admin/exportar` · plan `exportaciones`
Cruce con el SIMAT (Excel y CSV) con apellidos y nombres separados (`nombres.ts`) y novedades; matrículas con acudiente.

---

## Consola de operadores — `consola/` · ver [CONSOLA.md](CONSOLA.md)
Alta de colegios con su plan, cuentas directivas, operadores y bitácora.

## Pendiente

- Importación masiva de estudiantes desde Excel o el SIMAT (hoy se matricula uno por uno).
- Carga académica y matrículas de un año aún inactivo; reactivar una matrícula retirada.
- Avisos por WhatsApp (requiere WhatsApp Business y plantillas aprobadas por Meta).
- Datos que pide el SIMAT y Kora no registra (fecha de nacimiento, sexo, estrato, SISBÉN…).
