import crypto from 'node:crypto';
import type { AuditEntry } from '../types';

/** Versión del texto de consentimiento vigente (se registra por expediente: Ley 172-13). */
export const CONSENT_TEXT_VERSION = 'privacidad-v1-2026-12-18';

/**
 * Cadena de auditoría con hash (tamper-evident): cada entrada encadena el
 * hash de la anterior. Manipular una entrada rompe la verificación de ella
 * y de las siguientes. No impide borrar la cola completa: para eso el hash
 * de cabeza debe anclarse fuera del proceso (pendiente Fase 8).
 */
export function entryHash(prevHash: string, at: string, actor: string, action: string): string {
  return crypto.createHash('sha256').update(`${prevHash}|${at}|${actor}|${action}`).digest('hex');
}

export function appendAudit(list: AuditEntry[], actor: string, action: string, at = new Date().toISOString()): AuditEntry[] {
  const prevHash = list.length ? (list[list.length - 1].hash ?? 'GENESIS-LEGACY') : 'GENESIS';
  const entry: AuditEntry = { at, actor, action, prevHash, hash: entryHash(prevHash, at, actor, action) };
  return [...list, entry];
}

export function verifyAuditChain(list: AuditEntry[]): boolean {
  let prev = 'GENESIS';
  for (const entry of list) {
    if (entry.prevHash !== undefined && entry.prevHash !== prev) return false;
    if (entry.hash !== undefined && entry.hash !== entryHash(prev, entry.at, entry.actor, entry.action)) return false;
    prev = entry.hash ?? prev;
  }
  return true;
}
