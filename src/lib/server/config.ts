/**
 * Validación de configuración de PRODUCCIÓN, al arrancar el servidor.
 * - Falla rápido y con mensaje accionable si faltan secretos (mejor no arrancar
 *   que arrancar con secretos efímeros que rompen sesiones y MFA).
 * - Avisa si no hay DATABASE_URL (archivo local solo es seguro con disco persistente).
 * - Nunca imprime valores de secretos, solo nombres.
 */
export function assertProductionConfig(): void {
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const problems: string[] = [];

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) problems.push('SESSION_SECRET ausente');
  else if (sessionSecret.length < 32) problems.push('SESSION_SECRET con menos de 32 caracteres');

  const mfaKey = process.env.MFA_ENCRYPTION_KEY;
  if (!mfaKey) {
    problems.push('MFA_ENCRYPTION_KEY ausente');
  } else {
    const bytes = /^[0-9a-fA-F]{64}$/.test(mfaKey) ? 32 : Buffer.from(mfaKey, 'base64').length;
    if (bytes !== 32) problems.push('MFA_ENCRYPTION_KEY debe ser 32 bytes (hex de 64 o base64 de 44)');
  }

  if (problems.length > 0) {
    throw new Error(
      `Configuración de producción incompleta: ${problems.join('; ')}. ` +
      'Genera los valores con `npm run gen-secrets` y defínelos como variables de entorno del host.',
    );
  }

  if (!process.env.DATABASE_URL) {
    console.warn(
      '[KalificaRD] Sin DATABASE_URL: se usará almacenamiento en archivo. ' +
      'Solo es aceptable con un DISCO PERSISTENTE montado; en un host efímero los datos se pierden en cada redeploy.',
    );
  }
  if (process.env.KALIFICARD_ALLOW_HTTP_COOKIES === '1') {
    console.warn('[KalificaRD] KALIFICARD_ALLOW_HTTP_COOKIES=1: cookies sin Secure. SOLO para pruebas locales por HTTP.');
  }
}
