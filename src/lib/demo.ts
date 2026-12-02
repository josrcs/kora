/**
 * Modo demostración (KORA_DEMO=1): una instalación pública con colegios y
 * personas FICTICIAS para que un rector pruebe Kora sin instalar nada.
 *
 *  - Muestra las cuentas de prueba en el ingreso y una franja que avisa que los
 *    datos son ficticios y se reinician.
 *  - Nunca envía correos (aunque haya SMTP configurado).
 *  - Permite `npm run demo:reset` en producción, solo sobre un DB_SCHEMA propio.
 *
 * Nunca se activa en una instalación con datos reales.
 */
export function esDemo(): boolean {
  return process.env.KORA_DEMO === "1";
}
