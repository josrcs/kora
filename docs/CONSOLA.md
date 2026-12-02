# Consola de operadores de Kora

Aplicación **aparte** de la plataforma de los colegios, solo para el equipo de Kora (usted y los ingenieros que
trabajan con usted). Desde aquí se da de alta cada colegio según lo que contrató y se crean las cuentas de sus
directivos para que empiecen a configurar el colegio en Kora.

- Código: `consola/` (Next.js propio). Comparte con la plataforma el esquema y la base de datos (`src/db`), y nada más.
- Otro servidor, otro dominio, otra cookie (`kora_consola`) y otro secreto (`CONSOLA_SESSION_SECRET`).
- Ningún usuario de un colegio puede entrar: las cuentas de la consola están en la tabla `operators`.

## Qué se hace en la consola

| Pantalla | Qué permite |
|---|---|
| **Colegios** | Lista con plan, estudiantes activos frente al tope, docentes, vencimiento del contrato y estado. Búsqueda por nombre, municipio o DANE. |
| **Nuevo colegio** | Datos oficiales (DANE, NIT, resolución), decimales de la nota, **plan** (Esencial, Estándar, Completo o módulos a la medida), tope de estudiantes, vigencia del contrato y notas internas; **cuentas directivas** (coordinación obligatoria, rectoría y secretaría opcionales) con clave temporal que se muestra una vez. Crea también la escala nacional del Decreto 1290. |
| **Detalle del colegio** | Cambiar plan y módulos (surte efecto en la siguiente página de cada usuario), editar datos, agregar directivos, darles clave temporal nueva, activarlos o desactivarlos, y **suspender** el colegio (nadie ingresa; no se borra nada). |
| **Operadores** (solo el dueño) | Crear operadores (dueño o ingeniero), desactivarlos y reiniciar su acceso si pierden el celular. |
| **Bitácora** | Todo lo que hace cada operador, con fecha e IP. No se edita ni se borra. |

## Módulos y planes

El **núcleo** siempre está: matrículas, personal, estructura del año, planilla, periodos, seguimiento, carga académica,
consolidado, boletín y portal. Los módulos opcionales están en `src/lib/modulos.ts`:

| Módulo | Esencial | Estándar | Completo |
|---|:-:|:-:|:-:|
| Avisos y comunicados | ✓ | ✓ | ✓ |
| Correos a las familias | ✓ | ✓ | ✓ |
| Asistencia diaria y ausentes | | ✓ | ✓ |
| Convivencia | | ✓ | ✓ |
| Corte preventivo | | ✓ | ✓ |
| Comisión y promoción | | ✓ | ✓ |
| Certificados y constancias | | ✓ | ✓ |
| Panel de rectoría | | ✓ | ✓ |
| Planes de mejoramiento | | | ✓ |
| Exportar a SIMAT y Excel | | | ✓ |
| Planilla sin conexión | | | ✓ |
| Diseño de boletín y certificados | | | ✓ |

Cualquier otra combinación queda como **Personalizado**. En Kora, un módulo que el colegio no tiene desaparece del menú
y de las pestañas, sus páginas muestran «Módulo no incluido en su plan» y sus acciones se rechazan en el servidor.

## Seguridad

- **Doble factor obligatorio** (códigos de 6 dígitos, TOTP, RFC 6238): Google Authenticator, Microsoft Authenticator,
  Authy… Se configura en el primer ingreso; un código no sirve dos veces.
- Contraseñas de 12+ caracteres; la clave temporal se cambia en el primer ingreso.
- 5 fallos (contraseña o código) bloquean la cuenta 15 minutos; 20 fallos bloquean la IP.
- Sesión de 4 horas; desactivar a un operador o cambiar su clave cierra sus sesiones.
- Encabezados estrictos (CSP, sin marcos, `noindex`, sin caché).
- Recomendado en producción: publicarla en un dominio que no se anuncie (p. ej. `consola.kora.co`) y, si el proveedor
  lo permite, restringir el acceso por IP o VPN.

## Puesta en marcha

1. Agregue a `.env.local` (y en producción, a las variables del servidor):

   ```bash
   CONSOLA_SESSION_SECRET=   # distinto de SESSION_SECRET
   # node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

2. Cree el primer operador (el dueño). La clave temporal se imprime una sola vez:

   ```bash
   npm run consola:operador -- --email usted@kora.co --nombre "Su Nombre" --rol DUENO
   ```

3. Arranque la consola y entre en <http://localhost:3300>:

   ```bash
   npm run consola:dev
   ```

   En producción: `npm run consola:build` y `npm run consola:start` (puerto 3300), detrás de HTTPS.

4. Los demás operadores los crea el dueño desde **Operadores**.

## Permisos de base de datos en producción

La plataforma (rol `kora_app`) **no** debe poder leer las tablas de operadores. La consola usa su propio rol
(`kora_consola`); ver los `GRANT` sugeridos al final de `db/migrations/0014_consola_plantillas.sql`.
