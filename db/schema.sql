-- KalificaRD — Esquema PostgreSQL (backend productivo, verificado con tests/pg-smoke.mjs)
-- Aplicado automáticamente al arrancar el servidor si DATABASE_URL está definida
-- (src/lib/server/db.ts :: ensureSchema). Este archivo es la referencia legible.
-- El modelo relacional completo y su evolución están en DATABASE_SCHEMA.md.

CREATE TABLE IF NOT EXISTS kalificard_users (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  role           TEXT NOT NULL CHECK (role IN ('SUPERADMIN','ADMINISTRADOR','AGENTE','ANALISTA','COMPRADOR')),
  org_id         TEXT NOT NULL,
  org_name       TEXT NOT NULL,
  password_hash  TEXT NOT NULL,           -- scrypt con salt (nunca texto plano)
  mfa_secret     TEXT,                    -- secreto TOTP CIFRADO AEAD (secretbox.ts), nunca en claro
  mfa_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  session_version INTEGER NOT NULL DEFAULT 0,  -- al incrementarse se revocan todas las sesiones
  mfa_last_step  INTEGER,                 -- anti-replay TOTP persistido
  mfa_fail_count INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE kalificard_users ADD COLUMN IF NOT EXISTS mfa_last_step INTEGER;
ALTER TABLE kalificard_users ADD COLUMN IF NOT EXISTS mfa_fail_count INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_krd_users_org ON kalificard_users(org_id);
CREATE INDEX IF NOT EXISTS idx_krd_users_email_lower ON kalificard_users(LOWER(email));

CREATE TABLE IF NOT EXISTS kalificard_expedientes (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,   -- KRD-<16 hex> (64 bits, no enumerable)
  org_id          TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('BORRADOR','EN_REVISION','COMPLETADO')),
  data            JSONB NOT NULL,         -- WizardData (snapshot de entrada del comprador)
  result_snapshot JSONB,                  -- recalculado por el MOTOR en servidor (nunca el del cliente)
  audit           JSONB NOT NULL DEFAULT '[]'::jsonb,  -- hash-chain (server/audit.ts)
  consent_record  JSONB,                  -- {at, textVersion, channel, shareConsent} Ley 172-13
  created_at      TIMESTAMPTZ NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_krd_exp_org ON kalificard_expedientes(org_id);
CREATE INDEX IF NOT EXISTS idx_krd_exp_created ON kalificard_expedientes(created_at DESC);
