/**
 * Humo contra PostgreSQL REAL (embedded-postgres): levanta un clúster temporal,
 * arranca el servidor Next con DATABASE_URL, ejecuta smoke-fase7 (PS) y
 * smoke-fase7b (Node), y apaga todo. Uso: node tests/pg-smoke.mjs
 * Requiere build previo: npm run build
 */
import EmbeddedPostgres from 'embedded-postgres';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'krd-pg-'));
const pg = new EmbeddedPostgres({
  databaseDir: path.join(dir, 'data'),
  user: 'postgres',
  password: 'krdtest',
  port: 55433,
  persistent: false,
});

let server = null;
const cleanup = async () => {
  // En Windows hay que matar el ÁRBOL (cmd→npm→node); si no, el huérfano retiene el puerto y el pipe.
  try {
    if (server?.pid) execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch { try { server?.kill('SIGKILL'); } catch { /* noop */ } }
  try { await pg.stop(); } catch { /* noop */ }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* noop */ }
};

try {
  console.log('PG: initialise + start…');
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('kalificard_test');
  console.log('PG listo en 55433');

  const env = {
    ...process.env,
    DATABASE_URL: 'postgresql://postgres:krdtest@127.0.0.1:55433/kalificard_test',
    KALIFICARD_ALLOW_HTTP_COOKIES: '1',
    // El servidor corre en NODE_ENV=production: sin estos secretos falla a propósito.
    SESSION_SECRET: 'solo-humo-local-'.padEnd(48, 'x'),
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    // Cuentas demo SOLO para esta base de prueba efímera.
    KALIFICARD_SEED_DEMO: '1',
  };
  delete env.KALIFICARD_DB_PATH;
  // Se prueba el MISMO artefacto que se despliega (standalone), no `next start`.
  server = spawn(process.execPath, ['.next/standalone/server.js'], {
    env: { ...env, PORT: '3100' },
    stdio: 'ignore',
  });
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try { const res = await fetch('http://localhost:3100/api/evaluate'); up = res.ok; } catch { /* espera */ }
  }
  if (!up) throw new Error('El servidor Next no levantó');
  console.log('Next arriba con DATABASE_URL → smoke PS (Fase 7)…');
  execFileSync('powershell', ['-ExecutionPolicy', 'Bypass', '-File', 'tests/smoke-fase7.ps1'], { stdio: 'inherit', env });
  console.log('Next arriba → smoke Node (Fase 7b)…');
  execFileSync('node', ['tests/smoke-fase7b.mjs'], { stdio: 'inherit', env: { ...env, SMOKE_BASE: 'http://localhost:3100' } });
  console.log('\nPG-SMOKE: TODO OK (PostgreSQL real, ambas baterías)');
} catch (e) {
  console.error('PG-SMOKE FALLO:', e.message);
  process.exitCode = 1;
} finally {
  await cleanup();
}
