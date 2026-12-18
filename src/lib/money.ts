/** Formato de moneda compartido cliente/servidor (sin dependencias). */
export const fmtMoney = (n: number | null | undefined, currency = 'DOP'): string =>
  n == null ? '—' : new Intl.NumberFormat('es-DO', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
