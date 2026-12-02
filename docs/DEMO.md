# Demostración pública de Kora

Una instalación de Kora en internet con los **tres colegios ficticios** del seed, para que un rector la pruebe sin
instalar nada. Se enlaza desde la página *conoce-kora*.

> La demostración **nunca** debe compartir base de datos con un colegio real. Todo lo que se escriba en ella es
> público para quien tenga las cuentas de prueba y se borra cada noche.

## Qué cambia con `KORA_DEMO=1`

- La pantalla de ingreso muestra las cuentas de prueba (clic para autocompletar).
- Todas las páginas llevan una franja: *datos ficticios, los cambios se borran cada noche*.
- Kora no envía correos aunque haya SMTP configurado (quedan en la bandeja con estado `SIN_SMTP`).
- `npm run demo:reset` (borra el esquema y vuelve a sembrar) funciona en producción, solo con un `DB_SCHEMA` propio.

## Publicarla (ejemplo: Neon + Vercel)

Cualquier proveedor de Node.js 20+ y PostgreSQL 15+ con las extensiones `pg_trgm` y `btree_gist` sirve.
Revise los términos del plan gratuito: algunos (por ejemplo Vercel Hobby) no admiten uso comercial.

1. **Base de datos.** Cree un proyecto en Neon (o similar) y copie la cadena de conexión **directa** (sin
   `-pooler`: Kora fija el esquema con un parámetro de inicio que el pooler no acepta). Debe terminar en
   `?sslmode=require`.
2. **Primera carga.** En su equipo, con esa cadena:

   ```bash
   DATABASE_URL="postgres://…?sslmode=require" DB_SCHEMA=demo KORA_DEMO=1 NODE_ENV=production npm run demo:reset
   ```

   Tarda 1–2 minutos (3 colegios de 2.024 estudiantes).
3. **Aplicación.** Importe el repositorio en Vercel y configure las variables:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | la cadena directa del paso 1 |
   | `DB_SCHEMA` | `demo` |
   | `KORA_DEMO` | `1` |
   | `SESSION_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
   | `APP_URL` | la URL pública, p. ej. `https://demo-kora.vercel.app` |
   | `KORA_CONFIAR_PROXY` | `1` (Vercel sobrescribe `X-Forwarded-For`) |
   | `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

4. **Reinicio nocturno.** En GitHub › *Settings › Secrets and variables › Actions*, cree el secreto
   `DEMO_DATABASE_URL` con la misma cadena. El flujo `.github/workflows/demo-reset.yml` reinicia los datos todos
   los días a las 3:00 a. m. (hora de Colombia); también se puede lanzar a mano desde la pestaña *Actions*.
5. **Enlazarla desde conoce-kora.** En `assets/js/config.js` de ese sitio, ponga la URL en `demoUrl`. Aparece el
   botón **Probar la demostración** junto a las cuentas de prueba.

## Cuentas

Las mismas de la tabla *Usuarios de prueba* del README principal (fuente única: `src/features/ingreso/demo.ts`). Cada cuenta
acepta la política de datos en su primer ingreso; después del reinicio nocturno se vuelve a pedir.
