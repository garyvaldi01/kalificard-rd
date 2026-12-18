/**
 * Hook de arranque del servidor Next (runtime Node).
 * Valida la configuración de producción antes de aceptar tráfico.
 *
 * Importante: Next registra el error del hook pero NO detiene el servidor
 * (fail-open). Por eso, si la configuración es inválida, se aborta el proceso:
 * es preferible un deploy fallido y visible a uno "verde" sin secretos.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { assertProductionConfig } = await import('./lib/server/config');
  try {
    assertProductionConfig();
  } catch (err) {
    console.error('[KalificaRD] Arranque abortado:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
