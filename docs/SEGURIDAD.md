# Seguridad y protección de datos en Kora

Kora maneja datos de **niñas, niños y adolescentes** (notas, convivencia, asistencia). Este documento resume cómo
se protegen y qué hay que configurar antes de usar la plataforma con datos reales.

> Este documento describe medidas técnicas. No reemplaza la asesoría de un abogado: antes de operar con estudiantes
> reales, la institución debe revisar la política de tratamiento de datos, registrar sus bases de datos ante la SIC si
> le aplica (RNBD) y firmar con el operador de Kora un contrato de transmisión de datos (encargado del tratamiento).

## Lista de verificación antes de producción

| # | Qué | Por qué |
|---|-----|---------|
| 1 | **Rol de base de datos sin privilegios** (`kora_app`, ver el final de `0001_init.sql` y de cada migración). La app NO debe conectarse con el dueño de las tablas. | El dueño se salta RLS. Con un rol propio, la base aísla a cada colegio aunque la app tuviera un error. |
| 2 | `SESSION_SECRET` aleatorio de 48+ bytes, distinto por entorno y guardado fuera del repositorio. | Firma las sesiones. Quien lo conozca puede suplantar a cualquier usuario. |
| 3 | **HTTPS obligatorio.** En producción Kora envía HSTS y marca las cookies como `Secure`. | Las contraseñas y los datos viajan cifrados. |
| 4 | `KORA_CONFIAR_PROXY=1` **solo** si hay un proxy que sobrescribe `X-Forwarded-For` (Vercel, Nginx, Cloudflare). | Sin proxy, esos encabezados los falsifica cualquiera. Sin la variable, el bloqueo por IP se desactiva y queda el bloqueo por documento. |
| 5 | `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` fija si hay varias instancias del servidor. | Next cifra los identificadores de las acciones; todas las instancias deben usar la misma clave. |
| 6 | **No** definir `KORA_MOSTRAR_CUENTAS_DEMO` en producción y **no** correr `npm run db:seed` (se niega en producción). | Las cuentas de prueba y sus claves son públicas en este repositorio. |
| 7 | Copias de seguridad cifradas de PostgreSQL y prueba periódica de restauración. | Pérdida de notas = incumplimiento con estudiantes y familias. |
| 8 | Revisión legal de `src/features/privacidad/politica.ts` con los datos reales del responsable (nombre, NIT, canal de contacto). | La Ley 1581 exige identificar al responsable y un canal para consultas y reclamos. |

## Medidas implementadas

### Acceso y sesiones
- Contraseñas con **bcrypt** (costo 12), política de 8+ caracteres con letras y números, sin el documento ni claves comunes.
- **Bloqueo por fuerza bruta**: 5 fallos por documento (15 min). Por IP se bloquea cuando se prueban **15 documentos
  distintos** en 15 min; no se cuentan fallos sueltos, para que un estudiante no pueda bloquear el ingreso de todo el
  colegio (todos los equipos de un colegio salen por la misma IP).
- Mensaje de error genérico y verificación bcrypt aunque el documento no exista (no revela qué cuentas existen).
- Sesión en cookie `httpOnly`, `SameSite=Lax`, `Secure` en producción, firmada (JWT HS256), de 8 horas. Cambiar la
  clave o desactivar la cuenta invalida las sesiones abiertas (`sesion_version`).
- **Salir** borra la caché del navegador (`Clear-Site-Data`) y fuerza recarga completa: importante en equipos compartidos.
- Clave temporal obligatoria de cambiar en el primer ingreso.

### Autorización
- Cada página y **cada acción del servidor** verifica sesión, rol, política de datos aceptada y clave definitiva
  (`requireSession` / `sessionParaAccion`). Ninguna acción confía en lo que el navegador dice sobre permisos.
- Antes de modificar un registro se comprueba, en la misma transacción, que pertenece al colegio del usuario.
- La base repite las reglas críticas con triggers: solo el docente asignado o coordinación califican, los periodos
  cerrados no se modifican, solo coordinación abre procesos o publica avisos, la asistencia no admite fechas futuras.
- **RLS** (Row Level Security) en todas las tablas de un colegio (activo con el rol del punto 1).

### Datos personales (Ley 1581 de 2012, Decreto 1377 de 2013, Ley 1098 de 2006, Ley 1620 de 2013)
- **Sin autorización no hay cuenta**: la matrícula exige registrar al representante legal que autorizó el tratamiento
  de los datos del menor, y cada usuario debe aceptar la política antes de usar Kora (puede rechazarla o revocarla).
- Registro **inmutable** de autorizaciones (fecha, versión, IP, navegador) en `data_consents`.
- Cada estudiante y acudiente ve **solo** su información; la convivencia de un menor nunca se publica a terceros.
- Auditoría (`audit_log`) de cada cambio en notas, asistencia, convivencia, periodos y avisos, con su autor.
- Los intentos de ingreso se borran a los **90 días** (minimización).
- Las páginas con datos personales se envían con `Cache-Control: no-store`.

### Navegador (encabezados HTTP)
- `Content-Security-Policy`: solo se carga código, estilos y fuentes del propio Kora; sin `<object>`, sin `<base>` externo,
  formularios solo hacia Kora.
- `X-Frame-Options: DENY` y `frame-ancestors 'none'`: nadie puede incrustar Kora para engañar al usuario (clickjacking).
- `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (sin cámara, micrófono ni ubicación),
  `Cross-Origin-Opener-Policy`, `Strict-Transport-Security` en producción. Sin `X-Powered-By`.

### Código
- Consultas parametrizadas (Drizzle); el único SQL dinámico (nombre de esquema) se valida con una expresión regular.
- React escapa todo el contenido; no se usa `dangerouslySetInnerHTML`.
- Validación de toda entrada con Zod en el servidor.
- `npm audit`: sin vulnerabilidades conocidas en las dependencias de producción (revisar periódicamente).

## Reportar un problema de seguridad

Escriba al responsable del proyecto por un canal privado (no abra un issue público) con los pasos para reproducirlo.
