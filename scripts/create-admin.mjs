#!/usr/bin/env node
/**
 * Crea el primer administrador (o cualquier usuario) en el backend configurado.
 *
 * Uso:
 *   npm run create-admin -- --email admin@tudominio.do --name "Tu Nombre"
 *   npm run create-admin -- --email ... --role ADMINISTRADOR --org-id org-1 --org-name "Inmobiliaria X"
 *
 * - Si no pasas --password, genera una contraseña aleatoria y la imprime UNA vez.
 * - Usa PostgreSQL si DATABASE_URL está definida; si no, el archivo privado.
 * - Nunca crea contraseñas conocidas.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROLES = ['SUPERADMIN', 'ADMINISTRADOR', 'AGENTE', 'ANALISTA', 'COMPRADOR'];

function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const email = (arg('email') || '').trim().toLowerCase();
const name = (arg('name') || '').trim();
const role = (arg('role', 'SUPERADMIN') || '').toUpperCase();
const orgId = (arg('org-id', 'kalificard') || '').trim();
const orgName = (arg('org-name', 'KalificaRD (plataforma)') || '').trim();
let password = arg('password');

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Falta un --email válido. Ejemplo: npm run create-admin -- --email admin@tudominio.do --name "Ana Pérez"');
  process.exit(1);
}
if (!ROLES.includes(role)) {
  console.error(`--role debe ser uno de: ${ROLES.join(', ')}`);
  process.exit(1);
}
if (!password) password = crypto.randomBytes(18).toString('base64url');
if (password.length < 12) {
  console.error('La contraseña debe tener al menos 12 caracteres.');
  process.exit(1);
}

// Mismo formato que src/lib/server/auth.ts: scrypt(salt) en hex.
const salt = crypto.randomBytes(16).toString('hex');
const passwordHash = `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
const user = {
  id: `u-${crypto.randomBytes(8).toString('hex')}`,
  name: name || email.split('@')[0],
  email,
  role,
  orgId,
  orgName,
  passwordHash,
  sessionVersion: 0,
  mfaEnabled: false,
};

async function main() {
  if (process.env.DATABASE_URL) {
    const { default: Pg } = await import('pg');
    const pool = new Pg.Pool({ connectionString: process.env.DATABASE_URL });
    try {
      // El esquema de referencia es la única fuente de verdad (idempotente).
      const schemaPath = path.join(process.cwd(), 'db', 'schema.sql');
      await pool.query(fs.readFileSync(schemaPath, 'utf8'));
      const exists = await pool.query('SELECT 1 FROM kalificard_users WHERE LOWER(email)=$1', [email]);
      if (exists.rowCount) throw new Error(`Ya existe un usuario con ${email}`);
      await pool.query(
        'INSERT INTO kalificard_users (id,name,email,role,org_id,org_name,password_hash,mfa_secret,mfa_enabled,session_version) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [user.id, user.name, user.email, user.role, user.orgId, user.orgName, user.passwordHash, null, false, 0],
      );
      console.log(`OK  usuario creado en PostgreSQL: ${email} (${role}, org ${orgId})`);
    } finally {
      await pool.end();
    }
  } else {
    const dbPath = process.env.KALIFICARD_DB_PATH || path.join(process.cwd(), 'private-data', 'db.json');
    let db = { users: [], expedientes: [] };
    if (fs.existsSync(dbPath)) {
      db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      if (!Array.isArray(db.users) || !Array.isArray(db.expedientes)) throw new Error(`Formato inválido en ${dbPath}`);
    }
    if (db.users.some(u => String(u.email).toLowerCase() === email)) throw new Error(`Ya existe un usuario con ${email}`);
    db.users.push(user);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const tmp = `${dbPath}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, dbPath);
    console.log(`OK  usuario creado en archivo: ${email} (${role}, org ${orgId})`);
  }

  console.log('');
  console.log('  Contraseña (se muestra UNA sola vez, guárdala en tu gestor):');
  console.log(`  ${password}`);
  console.log('');
  console.log('  Siguiente paso: entra a /panel, activa MFA y cambia la contraseña si lo deseas.');
}

main().catch(err => {
  console.error('ERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
});
