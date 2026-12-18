/**
 * Rate-limiting en memoria por proceso (ventana deslizante).
 * Suficiente para el MVP monoproceso; en multi-instancia se mueve a
 * PostgreSQL/Redis (misma interfaz checkLimit). Sin dependencias.
 */
const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export function checkLimit(key: string, max: number, windowMs: number, now = Date.now()): RateLimitResult {
  const cutoff = now - windowMs;
  const stamps = (buckets.get(key) ?? []).filter(t => t > cutoff);
  if (stamps.length >= max) {
    buckets.set(key, stamps);
    const retryAfterSec = Math.max(1, Math.ceil((stamps[0] + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  stamps.push(now);
  buckets.set(key, stamps);
  return { allowed: true, retryAfterSec: 0 };
}

/** Para tests / reinicio en caliente. */
export function resetRateLimits(): void {
  buckets.clear();
}

export function clientIp(req: { headers: Headers }): string {
  // Fail-closed: X-Forwarded-For solo se honra tras un proxy PROPIO de confianza
  // (TRUST_PROXY=1 en despliegue). Sin eso, un atacante rotaría XFF y resetearía
  // el contador. Con proxy confiado se toma el último salto (el que añadió el proxy).
  if (process.env.TRUST_PROXY === '1') {
    const forwarded = req.headers.get('x-forwarded-for') ?? '';
    const hops = forwarded.split(',').map(s => s.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return 'direct-connection';
}
