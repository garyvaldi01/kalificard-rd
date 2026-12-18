#!/usr/bin/env node
/**
 * Respaldo lógico de KalificaRD (stopgap verificable, sin depender de pg_dump).
 * Uso: npm run backup [-- --out ruta.json]
 *
 * - PostgreSQL: exporta usuarios y expedientes (incluye hashes, no contraseñas en claro).
 * - Archivo: copia el JSON privado.
 * - Escribe con permisos 0600 y nunca imprime datos de clientes por consola.
 *
 * Para producción real, programa además `pg_dump` diario + prueba de restauración
 * (ver DEPLOYMENT.md § Backups).
 */
import fs from 'node:fs';
import path from 'node:path';

const out = (() => {
  const i = process.argv.indexOf('--out');
  if (i >= 0 && process.argv[i + 1]) return path.resolve(process.argv[i + 1]);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(process.cwd(), 'private-data', 'backups', `kalificard-${stamp}.json`);
})();

async function main() {
  let payload;
  if (process.env.DATABASE_URL) {
    const { default: Pg } = await import('pg');
    const pool = new Pg.Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const users = await pool.query('SELECT * FROM kalificard_users ORDER BY id');
      const expedientes = await pool.query('SELECT * FROM kalificard_expedientes ORDER BY created_at');
      payload = {
        format: 'kalificard-backup-v1',
        createdAt: new Date().toISOString(),
        backend: 'postgres',
        users: users.rows,
        expedientes: expedientes.rows,
      };
    } finally {
      await pool.end();
    }
  } else {
    const dbPath = process.env.KALIFICARD_DB_PATH || path.join(process.cwd(), 'private-data', 'db.json');
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    payload = {
      format: 'kalificard-backup-v1',
      createdAt: new Date().toISOString(),
      backend: 'file',
      users: db.users ?? [],
      expedientes: db.expedientes ?? [],
    };
  }

  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = `${out}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, out);
  console.log(`OK  respaldo escrito en ${out} (usuarios=${payload.users.length}, expedientes=${payload.expedientes.length})`);
  console.log('    Contiene datos personales: trátalo como confidencial y cifrado en tránsito/reposo.');
}

main().catch(err => {
  console.error('ERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
});
