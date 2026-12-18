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

/**
 * IP real del cliente detrás de un proxy de confianza.
 *
 * En Render el XFF observado es: `[lo que envíe el cliente], IP_cliente,
 * IP_Cloudflare, IP_interna_Render`. Render añade el cliente real a la derecha
 * de lo que mande el atacante, pero los dos saltos siguientes (Cloudflare y el
 * proxy interno) varían por conexión. Por eso:
 *   1. Se prefiere `CF-Connecting-IP` (Cloudflare lo sobreescribe con el cliente).
 *   2. Si no existe, se toma el 3.er salto desde la derecha (el cliente real),
 *      nunca el último (que es la IP interna variable).
 */
export function clientIp(req: { headers: Headers }): string {
  if (process.env.TRUST_PROXY === '1') {
    const cf = req.headers.get('cf-connecting-ip')?.trim();
    if (cf && /^[0-9a-fA-F:.]+$/.test(cf)) return cf;
    const forwarded = req.headers.get('x-forwarded-for') ?? '';
    const hops = forwarded.split(',').map(s => s.trim()).filter(Boolean);
    if (hops.length >= 3) return hops[hops.length - 3];
    if (hops.length) return hops[hops.length - 1];
  }
  return 'direct-connection';
}
