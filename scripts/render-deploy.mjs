#!/usr/bin/env node
/**
 * Despliegue automatizado en Render (API v1), idempotente.
 *
 * Uso:
 *   RENDER_API_KEY=rnd_... RENDER_OWNER_ID=tea-... node scripts/render-deploy.mjs
 *
 * Crea (si no existen) el PostgreSQL y el web service con disco persistente,
 * configura secretos y variables, dispara el deploy y espera a que esté live.
 * Imprime la URL y la contraseña inicial del SUPERADMIN (una sola vez).
 *
 * Opcionales:
 *   RENDER_REGION=virginia  RENDER_REPO=https://github.com/usuario/repo
 *   ADMIN_EMAIL=...         ADMIN_NAME=...
 *   APP_NAME=kalificard     PG_NAME=kalificard-db
 */
import crypto from 'node:crypto';

const API = 'https://api.render.com/v1';
const KEY = process.env.RENDER_API_KEY;
const OWNER = process.env.RENDER_OWNER_ID;
const REGION = process.env.RENDER_REGION || 'virginia';
const REPO = process.env.RENDER_REPO || 'https://github.com/garyvaldi01/kalificard-rd';
const BRANCH = process.env.RENDER_BRANCH || 'main';
// DEMO=1: plan free, sin disco ni PostgreSQL (datos efímeros). Solo para validar
// el pipeline y mostrar la app; NO usar con datos reales.
const DEMO = process.env.DEMO === '1';
const APP = process.env.APP_NAME || (DEMO ? 'kalificard-demo' : 'kalificard');
const PG = process.env.PG_NAME || 'kalificard-db';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'drailin0102@gmail.com';
const ADMIN_NAME = process.env.ADMIN_NAME || 'Administrador KalificaRD';

if (!KEY || !OWNER) {
  console.error('Faltan RENDER_API_KEY y/o RENDER_OWNER_ID.');
  process.exit(1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${KEY}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = typeof data === 'object' && data?.message ? data.message : text;
    const code = typeof data === 'object' && data?.code ? ` [${data.code}]` : '';
    const err = new Error(`${method} ${path} → ${res.status}${code}: ${msg}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const generated = {
  sessionSecret: crypto.randomBytes(48).toString('hex'),
  mfaKey: crypto.randomBytes(32).toString('base64'),
  adminPassword: crypto.randomBytes(18).toString('base64url'),
};

async function findPostgres() {
  const list = await api('GET', `/postgres?limit=100`);
  return (list ?? []).map(x => x.postgres).find(p => p?.name === PG) ?? null;
}

async function ensurePostgres() {
  let pg = await findPostgres();
  if (!pg) {
    console.log(`→ Creando PostgreSQL ${PG} (basic_256mb, ${REGION}, v18)…`);
    const created = await api('POST', '/postgres', {
      name: PG,
      plan: 'basic_256mb',
      ownerId: OWNER,
      databaseName: 'kalificard',
      databaseUser: 'kalificard',
      region: REGION,
      version: '18',
    });
    pg = created.postgres ?? created;
  } else {
    console.log(`→ PostgreSQL ${PG} ya existe (${pg.id}).`);
  }
  const id = pg.id;
  for (let i = 0; i < 120; i++) {
    const cur = (await api('GET', `/postgres/${id}`)).postgres ?? (await api('GET', `/postgres/${id}`));
    if (cur.status === 'available') {
      console.log(`  PostgreSQL disponible (${id}).`);
      return cur;
    }
    if (/failed|error/i.test(cur.status ?? '')) throw new Error(`PostgreSQL en estado ${cur.status}`);
    if (i % 6 === 0) console.log(`  estado: ${cur.status}…`);
    await sleep(5000);
  }
  throw new Error('Timeout esperando PostgreSQL disponible');
}

async function connectionString(pgId) {
  const info = await api('GET', `/postgres/${pgId}/connection-info`);
  const d = info.postgres ?? info;
  const internal = d.internalConnectionString || d.connectionString;
  if (internal) return internal;
  if (d.host && d.port && d.database && d.username) {
    return `postgresql://${d.username}:${encodeURIComponent(d.password)}@${d.host}:${d.port}/${d.database}`;
  }
  throw new Error('No pude obtener la cadena de conexión interna');
}

async function findService() {
  const list = await api('GET', '/services?limit=100');
  return (list ?? []).map(x => x.service).find(s => s?.name === APP) ?? null;
}

async function ensureService(databaseUrl) {
  let svc = await findService();
  const envVars = [
    { key: 'NODE_VERSION', value: '22' },
    { key: 'NODE_ENV', value: 'production' },
    // Render define HOSTNAME con el hostname del contenedor; Next standalone
    // escucha en process.env.HOSTNAME. Sin esto no queda accesible desde el proxy.
    { key: 'HOSTNAME', value: '0.0.0.0' },
    ...(databaseUrl ? [{ key: 'DATABASE_URL', value: databaseUrl }] : []),
    { key: 'SESSION_SECRET', value: generated.sessionSecret },
    { key: 'MFA_ENCRYPTION_KEY', value: generated.mfaKey },
    { key: 'TRUST_PROXY', value: '1' },
    { key: 'DOCUMENTS_DIR', value: DEMO ? '/tmp/kalificard-documents' : '/var/data/documents' },
    ...(DEMO ? [{ key: 'KALIFICARD_SEED_DEMO', value: '1' }] : []),
    { key: 'KALIFICARD_BOOTSTRAP_ADMIN_EMAIL', value: ADMIN_EMAIL },
    { key: 'KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD', value: generated.adminPassword },
    { key: 'KALIFICARD_BOOTSTRAP_ADMIN_NAME', value: ADMIN_NAME },
  ];

  if (!svc) {
    console.log(`→ Creando web service ${APP} (${DEMO ? 'free' : 'starter'}, ${REGION}) desde ${REPO}#${BRANCH}…`);
    const body = {
      type: 'web_service',
      name: APP,
      ownerId: OWNER,
      repo: REPO,
      branch: BRANCH,
      autoDeployTrigger: 'commit',
      envVars,
      serviceDetails: {
        env: 'node',
        plan: DEMO ? 'free' : 'starter',
        region: REGION,
        healthCheckPath: '/api/health',
        envSpecificDetails: {
          // --include=dev: con NODE_ENV=production npm ci omitiría Tailwind/PostCSS/TypeScript.
          buildCommand: 'npm ci --include=dev && npm run build',
          startCommand: 'npm run start:standalone',
        },
        ...(DEMO ? {} : { disk: { name: 'kalificard-data', mountPath: '/var/data', sizeGB: 1 } }),
      },
    };
    const created = await api('POST', '/services', body);
    svc = created.service ?? created;
    console.log(`  Servicio creado: ${svc.id} — deploy ${created.deployId ?? '(iniciado)'}`);
    return { svc, deployId: created.deployId };
  }

  console.log(`→ Web service ${APP} ya existe (${svc.id}). Actualizando build, env vars y redeploy…`);
  await api('PATCH', `/services/${svc.id}`, {
    serviceDetails: {
      envSpecificDetails: {
        buildCommand: 'npm ci --include=dev && npm run build',
        startCommand: 'npm run start:standalone',
      },
    },
  });
  await api('PUT', `/services/${svc.id}/env-vars`, envVars);
  const deploy = await api('POST', `/services/${svc.id}/deploys`, { clearCache: 'do_not_clear' });
  return { svc, deployId: deploy?.deploy?.id ?? deploy?.id ?? null };
}

async function waitDeploy(serviceId, deployId) {
  if (!deployId) {
    // Sin id explícito: esperar al deploy más reciente del servicio.
    for (let i = 0; i < 120; i++) {
      const list = await api('GET', `/services/${serviceId}/deploys?limit=1`);
      const first = (list ?? [])[0];
      deployId = first?.deploy?.id ?? first?.id;
      if (deployId) break;
      await sleep(3000);
    }
  }
  for (let i = 0; i < 240; i++) {
    const resp = await api('GET', `/services/${serviceId}/deploys/${deployId}`);
    const d = resp.deploy ?? resp;
    if (d.status === 'live') return d;
    if (/failed|canceled|deactivated/i.test(d.status ?? '')) {
      throw new Error(`Deploy ${deployId} terminó en estado ${d.status}`);
    }
    if (i % 6 === 0) console.log(`  deploy ${deployId}: ${d.status}…`);
    await sleep(5000);
  }
  throw new Error('Timeout esperando el deploy');
}

async function main() {
  let pg = null;
  let dbUrl = null;
  if (DEMO) {
    console.log('→ Modo DEMO: plan free, sin PostgreSQL ni disco (datos efímeros).');
  } else {
    pg = await ensurePostgres();
    dbUrl = await connectionString(pg.id);
  }
  const { svc, deployId } = await ensureService(dbUrl);
  console.log('→ Esperando deploy (build + healthcheck)…');
  const deploy = await waitDeploy(svc.id, deployId);
  const fresh = (await api('GET', `/services/${svc.id}`)).service ?? svc;
  const url = fresh.serviceDetails?.url ?? deploy.service?.serviceDetails?.url ?? `https://${APP}.onrender.com`;
  console.log('');
  console.log('=== DESPLIEGUE OK ===');
  console.log(`URL:        ${url}`);
  console.log(`Servicio:   ${svc.id}`);
  console.log(`PostgreSQL: ${pg?.id ?? '— (modo demo, almacenamiento en archivo)'}`);
  console.log(`Admin:      ${ADMIN_EMAIL}`);
  console.log(`Contraseña: ${generated.adminPassword}`);
  console.log('');
  console.log('Siguiente: entrar a /panel, activar MFA y eliminar las variables KALIFICARD_BOOTSTRAP_ADMIN_*.');
}

main().catch(err => {
  console.error('\nERROR:', err.message);
  if (err.status === 402) {
    console.error('Render exige método de pago para este plan: agrégalo en Billing y reintenta.');
  }
  if (/repo|git|build source|github/i.test(err.message)) {
    console.error('Probable falta de acceso al repo: instala la GitHub App de Render en el repositorio.');
  }
  process.exit(1);
});
