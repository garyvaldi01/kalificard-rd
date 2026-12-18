import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Expediente, SessionUser } from '../types';
import { hashPassword } from './auth';

/**
 * Persistencia SERVIDOR del MVP (Fase 7, perfil minimal):
 * JSON privado en KALIFICARD_DB_PATH (default ./private-data/db.json, gitignored).
 * Escritura atómica (tmp + rename). La interfaz es la que migrará a PostgreSQL
 * (DATABASE_SCHEMA.md) sin cambiar las rutas API.
 * NUNCA exponer este archivo por rutas públicas.
 */

export interface StoredUser extends SessionUser {
  passwordHash: string;
}

interface DbShape {
  users: StoredUser[];
  expedientes: Expediente[];
}

const DB_PATH = process.env.KALIFICARD_DB_PATH ?? path.join(process.cwd(), 'private-data', 'db.json');

/** Cuentas semilla SOLO desarrollo, con hash scrypt (nunca texto plano en disco tras el seed). */
const SEED: (SessionUser & { password: string })[] = [
  { id: 'u-super', name: 'Super Admin KalificaRD', email: 'superadmin@kalificard.com', password: 'super123', role: 'SUPERADMIN', orgId: 'kalificard', orgName: 'KalificaRD (plataforma)' },
  { id: 'u-admin', name: 'María Inmobiliaria (Admin)', email: 'admin@inmobiliaria.demo', password: 'admin123', role: 'ADMINISTRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-agent', name: 'Carlos Agente', email: 'agente@inmobiliaria.demo', password: 'agente123', role: 'AGENTE', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-analyst', name: 'Lucía Analista', email: 'analista@inmobiliaria.demo', password: 'analista123', role: 'ANALISTA', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-buyer', name: 'Ana Compradora', email: 'compradora@kalificard.com', password: 'compradora123', role: 'COMPRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
];

function seedDb(): DbShape {
  return {
    users: SEED.map(({ password, ...u }) => ({ ...u, passwordHash: hashPassword(password) })),
    expedientes: [],
  };
}

export function loadDb(): DbShape {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DbShape;
    if (!Array.isArray(parsed.users) || !Array.isArray(parsed.expedientes)) throw new Error('formato');
    return parsed;
  } catch {
    const fresh = seedDb();
    saveDb(fresh);
    return fresh;
  }
}

export function saveDb(db: DbShape): void {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = `${DB_PATH}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DB_PATH);
}

export function findUserByEmail(email: string): StoredUser | null {
  const normalized = email.trim().toLowerCase();
  return loadDb().users.find(u => u.email.toLowerCase() === normalized) ?? null;
}

export function newExpedienteCode(): string {
  // 64 bits de entropía: el código NO debe ser enumerable (informe por código).
  return `KRD-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

export function insertExpediente(exp: Expediente): Expediente {
  const db = loadDb();
  db.expedientes.unshift(exp);
  saveDb(db);
  return exp;
}

export function getExpedienteByCode(code: string): Expediente | null {
  return loadDb().expedientes.find(e => e.code === code) ?? null;
}

export function updateExpediente(code: string, patch: Partial<Expediente>): Expediente | null {
  const db = loadDb();
  const idx = db.expedientes.findIndex(e => e.code === code);
  if (idx < 0) return null;
  db.expedientes[idx] = { ...db.expedientes[idx], ...patch, updatedAt: new Date().toISOString() };
  saveDb(db);
  return db.expedientes[idx];
}

export function publicUser(u: StoredUser): SessionUser {
  const { passwordHash: _omit, ...safe } = u;
  return safe;
}
