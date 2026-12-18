import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Expediente, SessionUser } from '../types';
import { hashPassword } from './auth';

/**
 * Persistencia SERVIDOR con dos backends tras la MISMA interfaz async:
 * - DATABASE_URL definida → PostgreSQL (tablas users/expedientes, JSONB para
 *   data/snapshot/audit: el esquema relacional completo vive en DATABASE_SCHEMA.md
 *   y esta es la migración incremental verificable).
 * - Sin DATABASE_URL → archivo JSON privado (dev local, private-data/db.json 0600).
 * Las rutas API no cambian al migrar. Verificado en ambos backends (smoke).
 */

export interface StoredUser extends SessionUser {
  passwordHash: string;
  /** Secreto TOTP CIFRADO AEAD (secretbox.ts), nunca en claro. */
  mfaSecretBase32?: string;
  mfaEnabled?: boolean;
  sessionVersion?: number;
  /** Último paso TOTP aceptado (anti-replay persistido). */
  mfaLastStep?: number;
  /** Fallos MFA consecutivos; a 5 se destruye el desafío. */
  mfaFailCount?: number;
}

interface DbShape {
  users: StoredUser[];
  expedientes: Expediente[];
}

const DATABASE_URL = process.env.DATABASE_URL;
const DB_PATH = process.env.KALIFICARD_DB_PATH ?? path.join(process.cwd(), 'private-data', 'db.json');

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
/**
 * Cuentas DEMO: solo en desarrollo/test, o con KALIFICARD_SEED_DEMO=1 explícito.
 * En producción NUNCA se siembran contraseñas conocidas por defecto.
 */
const DEMO_SEED_ENABLED = process.env.KALIFICARD_SEED_DEMO === '1' || !IS_PRODUCTION;

const SEED: (SessionUser & { password: string })[] = [
  { id: 'u-super', name: 'Super Admin KalificaRD', email: 'superadmin@kalificard.com', password: 'super123', role: 'SUPERADMIN', orgId: 'kalificard', orgName: 'KalificaRD (plataforma)' },
  { id: 'u-admin', name: 'María Inmobiliaria (Admin)', email: 'admin@inmobiliaria.demo', password: 'admin123', role: 'ADMINISTRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-agent', name: 'Carlos Agente', email: 'agente@inmobiliaria.demo', password: 'agente123', role: 'AGENTE', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-analyst', name: 'Lucía Analista', email: 'analista@inmobiliaria.demo', password: 'analista123', role: 'ANALISTA', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-buyer', name: 'Ana Compradora', email: 'compradora@kalificard.com', password: 'compradora123', role: 'COMPRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
];

function seedUsers(): StoredUser[] {
  return SEED.map(({ password, ...u }) => ({ ...u, passwordHash: hashPassword(password), sessionVersion: 0, mfaEnabled: false }));
}

/**
 * Primer usuario de una base vacía.
 * - Dev/test o KALIFICARD_SEED_DEMO=1 → cuentas demo.
 * - Producción → SOLO el admin definido por KALIFICARD_BOOTSTRAP_ADMIN_EMAIL/PASSWORD
 *   (opt-in explícito). Sin esas variables no se crea nadie y se avisa en el log:
 *   el operador usa `npm run create-admin`.
 */
function bootstrapUsers(): StoredUser[] {
  if (DEMO_SEED_ENABLED) {
    if (IS_PRODUCTION) console.warn('[KalificaRD] KALIFICARD_SEED_DEMO=1: sembrando cuentas DEMO con contraseñas conocidas. No usar en un entorno real.');
    return seedUsers();
  }
  const email = process.env.KALIFICARD_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD ?? '';
  if (!email || !password) {
    console.warn('[KalificaRD] Base de datos sin usuarios y sin KALIFICARD_BOOTSTRAP_ADMIN_*: ejecuta `npm run create-admin` para crear el primer administrador.');
    return [];
  }
  if (password.length < 12) throw new Error('KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD debe tener al menos 12 caracteres.');
  console.info(`[KalificaRD] Creando administrador inicial (${email}).`);
  return [{
    id: `u-${crypto.randomBytes(8).toString('hex')}`,
    name: process.env.KALIFICARD_BOOTSTRAP_ADMIN_NAME?.trim() || 'Administrador KalificaRD',
    email,
    passwordHash: hashPassword(password),
    role: 'SUPERADMIN',
    orgId: process.env.KALIFICARD_BOOTSTRAP_ADMIN_ORG_ID?.trim() || 'kalificard',
    orgName: process.env.KALIFICARD_BOOTSTRAP_ADMIN_ORG_NAME?.trim() || 'KalificaRD (plataforma)',
    sessionVersion: 0,
    mfaEnabled: false,
  }];
}

/* ---------------- Backend archivo (dev) ---------------- */
function loadFileDb(): DbShape {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) as DbShape;
    if (!Array.isArray(parsed.users) || !Array.isArray(parsed.expedientes)) throw new Error('formato');
    return parsed;
  } catch {
    const fresh: DbShape = { users: bootstrapUsers(), expedientes: [] };
    saveFileDb(fresh);
    return fresh;
  }
}

function saveFileDb(db: DbShape): void {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = `${DB_PATH}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DB_PATH);
}

/* ---------------- Backend PostgreSQL ---------------- */
type PgPool = import('pg').Pool;
let pool: PgPool | null = null;
let schemaReady: Promise<void> | null = null;

async function getPool(): Promise<PgPool> {
  if (pool) return pool;
  const { default: Pg } = await import('pg');
  pool = new Pg.Pool({ connectionString: DATABASE_URL });
  return pool;
}

async function ensureSchema(): Promise<void> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const p = await getPool();
    await p.query(`
      CREATE TABLE IF NOT EXISTS kalificard_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        org_id TEXT NOT NULL,
        org_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        mfa_secret TEXT,
        mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        session_version INTEGER NOT NULL DEFAULT 0,
        mfa_last_step INTEGER,
        mfa_fail_count INTEGER NOT NULL DEFAULT 0
      );
      ALTER TABLE kalificard_users ADD COLUMN IF NOT EXISTS mfa_last_step INTEGER;
      ALTER TABLE kalificard_users ADD COLUMN IF NOT EXISTS mfa_fail_count INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE IF NOT EXISTS kalificard_expedientes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        org_id TEXT NOT NULL,
        status TEXT NOT NULL,
        data JSONB NOT NULL,
        result_snapshot JSONB,
        audit JSONB NOT NULL DEFAULT '[]'::jsonb,
        consent_record JSONB,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );
    `);
    const count = await p.query<{ n: string }>('SELECT COUNT(*) AS n FROM kalificard_users');
    if (Number(count.rows[0]?.n ?? 0) === 0) {
      for (const u of bootstrapUsers()) {
        await p.query(
          'INSERT INTO kalificard_users (id,name,email,role,org_id,org_name,password_hash,mfa_secret,mfa_enabled,session_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
          [u.id, u.name, u.email, u.role, u.orgId, u.orgName, u.passwordHash, u.mfaSecretBase32 ?? null, Boolean(u.mfaEnabled), u.sessionVersion ?? 0],
        );
      }
    }
  })();
  return schemaReady;
}

const rowToUser = (r: Record<string, unknown>): StoredUser => ({
  id: String(r.id), name: String(r.name), email: String(r.email), role: r.role as StoredUser['role'],
  orgId: String(r.org_id), orgName: String(r.org_name), passwordHash: String(r.password_hash),
  mfaSecretBase32: (r.mfa_secret as string | null) ?? undefined,
  mfaEnabled: Boolean(r.mfa_enabled),
  sessionVersion: Number(r.session_version ?? 0),
  mfaLastStep: r.mfa_last_step == null ? undefined : Number(r.mfa_last_step),
  mfaFailCount: Number(r.mfa_fail_count ?? 0),
});

const rowToExp = (r: Record<string, unknown>): Expediente => ({
  id: String(r.id), code: String(r.code), orgId: String(r.org_id), status: r.status as Expediente['status'],
  data: r.data as Expediente['data'],
  resultSnapshot: r.result_snapshot ?? null,
  audit: (r.audit as Expediente['audit']) ?? [],
  consentRecord: (r.consent_record as Expediente['consentRecord']) ?? undefined,
  createdAt: new Date(r.created_at as string).toISOString(),
  updatedAt: new Date(r.updated_at as string).toISOString(),
});

/* ---------------- Interfaz pública (async, backend agnóstica) ---------------- */
export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const normalized = email.trim().toLowerCase();
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    const r = await p.query('SELECT * FROM kalificard_users WHERE LOWER(email)=$1', [normalized]);
    return r.rows[0] ? rowToUser(r.rows[0] as Record<string, unknown>) : null;
  }
  return loadFileDb().users.find(u => u.email.toLowerCase() === normalized) ?? null;
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    const r = await p.query('SELECT * FROM kalificard_users WHERE id=$1', [id]);
    return r.rows[0] ? rowToUser(r.rows[0] as Record<string, unknown>) : null;
  }
  return loadFileDb().users.find(u => u.id === id) ?? null;
}

/** Actualiza campos mutables de un usuario (MFA, versión de sesión). */
export async function updateUserFields(id: string, patch: Partial<StoredUser>): Promise<void> {
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    if (patch.mfaSecretBase32 !== undefined) await p.query('UPDATE kalificard_users SET mfa_secret=$1 WHERE id=$2', [patch.mfaSecretBase32, id]);
    if (patch.mfaEnabled !== undefined) await p.query('UPDATE kalificard_users SET mfa_enabled=$1 WHERE id=$2', [patch.mfaEnabled, id]);
    if (patch.sessionVersion !== undefined) await p.query('UPDATE kalificard_users SET session_version=$1 WHERE id=$2', [patch.sessionVersion, id]);
    if (patch.mfaLastStep !== undefined) await p.query('UPDATE kalificard_users SET mfa_last_step=$1 WHERE id=$2', [patch.mfaLastStep, id]);
    if (patch.mfaFailCount !== undefined) await p.query('UPDATE kalificard_users SET mfa_fail_count=$1 WHERE id=$2', [patch.mfaFailCount, id]);
    return;
  }
  const db = loadFileDb();
  const idx = db.users.findIndex(u => u.id === id);
  if (idx >= 0) { db.users[idx] = { ...db.users[idx], ...patch }; saveFileDb(db); }
}

export async function listExpedientes(): Promise<Expediente[]> {
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    const r = await p.query('SELECT * FROM kalificard_expedientes ORDER BY created_at DESC');
    return r.rows.map(row => rowToExp(row as Record<string, unknown>));
  }
  return loadFileDb().expedientes;
}

export async function insertExpediente(exp: Expediente): Promise<Expediente> {
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    await p.query(
      'INSERT INTO kalificard_expedientes (id,code,org_id,status,data,result_snapshot,audit,consent_record,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [exp.id, exp.code, exp.orgId, exp.status, JSON.stringify(exp.data), exp.resultSnapshot == null ? null : JSON.stringify(exp.resultSnapshot), JSON.stringify(exp.audit), exp.consentRecord ? JSON.stringify(exp.consentRecord) : null, new Date(exp.createdAt).toISOString(), new Date(exp.updatedAt).toISOString()],
    );
    return exp;
  }
  const db = loadFileDb();
  db.expedientes.unshift(exp);
  saveFileDb(db);
  return exp;
}

export async function getExpedienteByCode(code: string): Promise<Expediente | null> {
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    const r = await p.query('SELECT * FROM kalificard_expedientes WHERE code=$1', [code]);
    return r.rows[0] ? rowToExp(r.rows[0] as Record<string, unknown>) : null;
  }
  return loadFileDb().expedientes.find(e => e.code === code) ?? null;
}

export async function updateExpediente(code: string, patch: Partial<Expediente>): Promise<Expediente | null> {
  const current = await getExpedienteByCode(code);
  if (!current) return null;
  const updated: Expediente = { ...current, ...patch, updatedAt: new Date().toISOString() };
  if (DATABASE_URL) {
    await ensureSchema();
    const p = await getPool();
    await p.query(
      'UPDATE kalificard_expedientes SET status=$1, audit=$2, consent_record=$3, updated_at=$4 WHERE code=$5',
      [updated.status, JSON.stringify(updated.audit), updated.consentRecord ? JSON.stringify(updated.consentRecord) : null, new Date(updated.updatedAt).toISOString(), code],
    );
    return updated;
  }
  const db = loadFileDb();
  const idx = db.expedientes.findIndex(e => e.code === code);
  if (idx < 0) return null;
  db.expedientes[idx] = updated;
  saveFileDb(db);
  return updated;
}

export function newExpedienteCode(): string {
  // 64 bits de entropía: el código NO debe ser enumerable (informe por código).
  return `KRD-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

export function publicUser(u: StoredUser): SessionUser {
  const { passwordHash: _omit1, mfaSecretBase32: _omit2, ...safe } = u;
  return safe;
}

/**
 * Sonda de salud para /api/health (sin datos sensibles: solo backend y ok).
 * En PostgreSQL comprueba conexión real; en archivo, que el directorio sea escribible.
 */
export async function pingDatabase(): Promise<{ ok: boolean; backend: 'postgres' | 'file' }> {
  if (DATABASE_URL) {
    try {
      await ensureSchema();
      const p = await getPool();
      await p.query('SELECT 1');
      return { ok: true, backend: 'postgres' };
    } catch (err) {
      console.error('[KalificaRD] health: PostgreSQL no responde:', err instanceof Error ? err.message : err);
      return { ok: false, backend: 'postgres' };
    }
  }
  try {
    // En un host nuevo el directorio aún no existe: crearlo antes de comprobar escritura.
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.accessSync(path.dirname(DB_PATH), fs.constants.W_OK);
    return { ok: true, backend: 'file' };
  } catch {
    return { ok: false, backend: 'file' };
  }
}
