# KalificaRD — Arquitectura (MVP económico y escalable)

| Campo | Valor |
|---|---|
| Estado | Propuesta v1 para implementación (sin código en esta fase) |
| Alcance | Evaluación de capacidad de compra hipotecaria multi-banco, multi-empresa, República Dominicana |
| Restricción rectora | El MVP debe correr **100% local, sin servicios pagos obligatorios** |
| Público | Consultores/analistas de organizaciones inmobiliarias/financieras y sus solicitantes, vía invitación |
| Fuera de alcance MVP | Originación bancaria, bureau de crédito en vivo, firma digital cualificada, app móvil nativa, scraping de tasas, probabilidad de aprobación (prohibida, ver §10) |

> **Aviso semántico obligatorio en todo producto derivado:** KalificaRD produce escenarios y compatibilidad contra parámetros configurados. **Nunca** afirma preaprobación, probabilidad de aprobación ni que un banco otorgará crédito.

---

## 1. Decisión de backend (resumen ADR-001)

**Decisión: FastAPI (Python) desacoplado + Next.js (TS) solo como frontend/BFF fino.**

| Criterio | FastAPI + Next.js separados | Next.js API Routes (todo en TS) |
|---|---|---|
| Motor financiero determinista | Fuerte: `Decimal` nativo, ecosistema de tests numéricos, función pura testeable sin HTTP | Riesgo de `float` de JS si no se disciplina con librería decimal; viable pero frágil |
| Desacoplamiento real | El motor y la API son reutilizables por otro frontend/trabajador PDF | Acoplado al runtime Next; extraerlo después cuesta |
| Coste local MVP | Cero: Python + Docker local, sin cuentas | Cero también |
| Coste operativo | 2 procesos locales (mitigado con un solo `docker compose up`) | 1 proceso, deploy más simple |
| Tipos compartidos | Contrato OpenAPI genera tipos TS del frontend (fuente única: OpenAPI) | Tipos TS compartidos directos (ventaja menor) |
| PDF/fixtures numéricos | WeasyPrint + snapshots JSON reproducibles junto al motor | PDF en Node (puppeteer pesado local) |
| Riesgo principal | Dos runtimes que mantener | Todo el dominio financiero en JS con riesgo de redondeo silencioso |

**Por qué gana FastAPI pese al coste de 2 procesos:** el activo crítico de KalificaRD es dinero. La precisión decimal, la pureza del motor (ver `FINANCIAL_ENGINE.md`) y que ninguna ruta web pueda alterar un cálculo son más valiosos que ahorrar un proceso. El coste se mitiga: un `docker-compose.yml` levanta todo; tipos TS generados desde OpenAPI eliminan deriva de contrato.

**Regla de oro:** Next.js **no** calcula DTI, cuotas, capacidad ni compatibilidad. Solo presenta, envía y recibe. Ninguna cifra en pantalla sin su `engine_version`, `scenario_id` y fecha de snapshot devueltos por la API.

---

## 2. Diagrama del sistema (texto)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  NAVEGADOR (sin datos sensibles en localStorage)                            │
│  Next.js 14+ App Router · TypeScript strict · Tailwind · Server Components  │
│  - Páginas: login, dashboard, expedientes, perfil A–O, escenarios,          │
│    bancos, documentos, auditoría, PDF                                       │
│  - TanStack Query (estado servidor) · Zod SOLO para UX (la API valida)      │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │ HTTPS (local: http solo en loopback de dev)
                │ Cookie HttpOnly de sesión + token CSRF (mutaciones)
                ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  FRONTEND SERVER (Next.js, mismo repo, proceso Node) — BFF fino             │
│  - Reenvía cookie de sesión a la API; no almacena tokens ni reglas          │
│  - Renderiza PDF? NO: el PDF lo genera la API y se sirve como descarga      │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │ REST JSON  /api/v1/*   (contrato OpenAPI = fuente de tipos)
                ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  API FastAPI (Python 3.12+) — proceso único modular, /api/v1                │
│ ┌─────────────┐ ┌──────────────┐ ┌───────────────┐ ┌────────────────────┐   │
│ │ Auth/RBAC + │ │ Expedientes  │ │ MOTOR FINAN-  │ │ Bancos configurables│  │
│ │ tenant scope│ │ Perfil A–O   │ │ CIERO PURO    │ │ + FX + escenarios   │  │
│ │ (org_id)    │ │ Documentos   │ │ (sin I/O)     │ │ (params versionados)│  │
│ └──────┬──────┘ └──────┬───────┘ └──────▲────────┘ └─────────┬──────────┘   │
│ ┌──────▼───────────────▼────────────────┴───────────────────▼──────────┐  │
│ │ Servicios: Autorización (middleware+servicio) · Auditoría append-only │  │
│ │ Consentimientos · PDF (snapshot→HTML→PDF) · Almacenamiento privado    │  │
│ └───────────────┬───────────────────────────────┬───────────────────────┘  │
└─────────────────┼───────────────────────────────┼─────────────────────────┘
                  │ SQLAlchemy 2 / Alembic        │ driver de almacenamiento
                  ▼                               ▼
┌──────────────────────────────┐  ┌─────────────────────────────────────────┐
│ Base de datos                │  │ Almacenamiento PRIVADO de documentos/PDF│
│ Prod/estándar: PostgreSQL 16 │  │ Dev: filesystem local (fuera de public/)│
│ Dev mínimo:  SQLite (fallback│  │ Escala: S3-compatible (MinIO local o   │
│  documentado en §7)          │  │  bucket privado; URLs firmadas ≤5 min)  │
└──────────────────────────────┘  └─────────────────────────────────────────┘

Perfiles de despliegue local (docker compose --profile):
  minimal : web + api + SQLite(volumen) + storage local          [sin PG ni MinIO]
  standard: web + api + PostgreSQL + MinIO                       [recomendado dev]
  redis   : + Redis (cola/caché) — OPCIONAL, no requerido por el MVP
```

### 2.1 Flujos clave

**F1 — Calcular escenario:** UI envía `scenario_input` → API autoriza (org + rol + consentimiento vigente) → servicio de escenarios carga perfil A–O *declarado/verificado* y parámetros de banco/FX → **motor puro** devuelve resultado + lista de `NO DISPONIBLE` → API persiste snapshot inmutable (`input_hash`, `engine_version`) y auditoría → UI solo pinta el snapshot. Recalcular crea **versión nueva**, nunca muta la anterior.

**F2 — Subir documento:** UI → API valida tipo/tamaño real (sniffing MIME, no extensión) → escribe en storage privado con clave opaca → persiste metadato + SHA-256 → estado `PENDIENTE_VERIFICACION`. Descarga siempre vía API con chequeo RBAC (jamás URL pública permanente).

**F3 — Generar PDF:** desde escenario `LOCKED_FOR_PDF` → render HTML con plantilla versionada y datos del snapshot (nunca relee el perfil vivo) → WeasyPrint → guarda en storage privado + fila `pdf_artifacts` con hash → descarga autenticada. El PDF incluye: fecha/hora UTC, versión del motor, parámetros bancarios usados con su `NO DISPONIBLE`, FX usado (tasa, fecha, fuente) y el aviso de §10.

**F4 — Cambio de parámetro bancario:** rol autorizado → nueva **versión** de parámetros (`effective_from`) → auditoría con antes/después → los escenarios viejos conservan su snapshot; jamás se recalculan en silencio.

---

## 3. Capas y fronteras

| Capa | Responsabilidad | Prohibido |
|---|---|---|
| Presentación (Next.js) | Formularios, estados de carga/error, formato de moneda *solo visual* con `Intl.NumberFormat` | Calcular cuotas/DTI, decidir compatibilidad, guardar tokens en `localStorage` |
| BFF fino (server Next) | Reenvío de cookie, cabeceras de seguridad | Lógica financiera o de autorización de dominio |
| API (routers) | Validación Pydantic, autorización tenant/rol, orquestación | Aritmética financiera inline en endpoints |
| Servicios de dominio | Casos de uso: abrir expediente, versionar escenario, publicar banco | Conocer HTTP |
| Motor financiero | Función pura `calcular(entradas) -> resultado` con `Decimal` (`FINANCIAL_ENGINE.md`) | Red, reloj, aleatoriedad, acceso a BD |
| Infraestructura | BD, storage, PDF, correo local (Mailhog en dev) | — |

**Monolito modular ahora, servicios después:** la API es un solo despliegue con módulos por dominio. Se extraen workers solo si el PDF o el escaneo de archivos exigen cola (tabla `jobs` en BD como outbox mínima; Redis/Celery es fase 2, no MVP).

---

## 4. Autenticación y RBAC multiempresa

### 4.1 Identidad (sin proveedor pago obligatorio)
- **MVP:** email + contraseña locales. Hash **Argon2id**, política mínima configurable (longitud ≥12 por defecto en código, no en BD), bloqueo/backoff tras intentos fallidos, rate-limit en login.
- **Preparado para OIDC** (Keycloak autoalojado o IdP externo si el cliente lo paga): la tabla `users` guarda `auth_provider` + `external_subject`; ningún servicio de dominio depende del proveedor.
- **Sesión:** cookie opaca `HttpOnly + Secure (fuera de loopback) + SameSite=Lax`, server-side en `sessions` (token hasheado en BD), revocable al instante — preferida frente a JWT largo porque RBAC multiempresa exige revocación y cambio de rol inmediato. Mutaciones exigen token CSRF. Access nunca en `localStorage`.
- MFA (TOTP) para `ORG_OWNER`/`PLATFORM_ADMIN`: **fase 2**, esquema ya previsto (`users.mfa_secret_encrypted`, columna nullable).

### 4.2 Multiempresa (tenant = organización)
- Toda fila de dominio lleva `organization_id NOT NULL`. El `org_id` **nunca** se confía desde el cliente: se deriva de la membresía activa de la sesión (o se valida membresía si viene en la ruta).
- Autorización en dos niveles: (1) middleware resuelve tenant; (2) servicio `assert_member(org, user, accion)` antes de cada caso de uso. Tests obligatorios de aislamiento cruzado (usuario de Org A no lee ni infiere filas de Org B: respuestas 404, no 403, en recursos ajenos).
- Claves foráneas compuestas con `organization_id` para impedir referencias cruzadas a nivel BD (ver `DATABASE_SCHEMA.md` §3).

### 4.3 Roles (permisos en código, matriz en `DATABASE_SCHEMA.md` §2.3)
`PLATFORM_ADMIN` (operador KalificaRD, sin acceso a datos de expediente por defecto) · `ORG_OWNER` · `ORG_ADMIN` · `ANALYST` (consultor: crea/edita expedientes y escenarios) · `VIEWER_AUDITOR` (solo lectura, incl. auditoría) · `CLIENT_INVITED` (solicitante invitado: solo su expediente, solo secciones que la org habilite, con consentimiento vigente).

Principios: mínimo privilegio, separación *quien configura bancos* ≠ *quien analiza* cuando la org es ≥2 personas (alerta, no bloqueo, en MVP), y `PLATFORM_ADMIN` no puede descargar documentos sensibles sin auditoría reforzada — en MVP simplemente **no tiene** permiso de lectura de expedientes.

---

## 5. Seguridad (ciberseguridad)

**Modelo de amenazas (resumen STRIDE):** suplantación (sesión robada) → cookie HttpOnly + rotación al login + revocación; elevación entre tenants → doble chequeo + FK compuestas + tests; fuga de documentos → storage privado + descarga autorizada + cabeceras `nosniff`; manipulación de cifras → motor puro + snapshots con hash + auditoría; repudio → `audit_log` append-only con hash-chain por organización (§6); XSS/CSRF → React escapado por defecto, CSP estricta, token CSRF, nada de `dangerouslySetInnerHTML` con datos de usuario.

**Controles transversales:** validación estricta Pydantic (rechazar campos desconocidos en endpoints financieros), `Decimal` serializado como string en JSON (nunca `float` para dinero), límites de tamaño de subida (configurable; defecto MVP 25 MB/doc), lista blanca MIME (`pdf,jpg,png,docx` configurable), escaneo antivirus como *hook* (ClamAV en perfil `standard` si está disponible; sin él, estado `SCAN_PENDING` visible y descarga de documentos no verificados restringida a roles altos), secretos solo por variables de entorno (`.env` fuera del repo, `.env.example` sin valores), logs sin PII (nunca contenido de documentos ni contraseñas; IDs y `org_id` sí), cabeceras HSTS en prod, CORS cerrado a orígenes conocidos, paginación y timeouts.

**Datos personales:** minimización (perfil A–O solo recoge lo necesario para el cálculo), consentimiento por finalidad antes de procesar/compartir (`DATABASE_SCHEMA.md` §2.9), exportación/borrado por expediente como caso de uso admin (fase 2; en MVP: archivado + revocación de accesos de invitados), retención configurable por org (vacío = sin política definida → la UI lo advierte, no inventa plazos).

---

## 6. Auditoría

- `audit_log` **append-only**: `INSERT` único camino; la cuenta de app carece de `UPDATE/DELETE` sobre ella (enforced por permisos en PG; en SQLite, por convención + tests).
- Cada evento: `organization_id, actor_user_id, accion, entidad, entidad_id, before/after` (diff redactado: montos sí, secretos/PII bruta no — se guarda hash del valor sensible), IP, user-agent, `created_at` UTC, `prev_hash/hash` encadenados por organización (evidencia de manipulación; verificación por `VIEWER_AUDITOR`).
- Eventos mínimos: login/logout, cambio de rol, alta/baja de membresía, CRUD de expediente y de perfil A–O, subida/descarga de documento, creación de escenario y de versión de banco, revocación de consentimiento, generación de PDF, exportación.
- La auditoría pertenece a la org; `PLATFORM_ADMIN` solo ve metadatos operativos, no contenido.

---

## 7. Persistencia y perfiles de despliegue local

| | `minimal` (dev rápido) | `standard` (dev recomendado) | Producción |
|---|---|---|---|
| BD | SQLite (archivo en volumen) | PostgreSQL 16 (contenedor) | PostgreSQL 16 gestionado o propio |
| Storage | Filesystem local fuera de `public/` | MinIO local (S3-compatible) | Bucket S3 privado / MinIO |
| Cola/caché | Ninguna (PDF síncrono con límite) | Ninguna obligatoria | Redis + worker si el volumen lo exige |
| Coste servicios pagos | **0** | **0** | Variable (no requerido para MVP) |

**SQLite como fallback documentado, no como destino:** SQLAlchemy + Alembic son dialecto-agnósticos; se prohíben tipos solo-PG en el MVP (sin `JSONB`, sin arrays, sin `RLS`). Diferencias conocidas y aceptadas en `minimal`: sin FK compuestas forzadas por concurrencia, sin permisos por tabla para `audit_log`, un solo escritor — por eso `standard` es el perfil de desarrollo de referencia y CI debe correr contra PostgreSQL. Migraciones: una sola cadena Alembic válida en ambos dialectos.

**Configuración por entorno (`.env`, ver lista en el repo al implementar):** `DATABASE_URL`, `STORAGE_DRIVER=local|s3`, `STORAGE_LOCAL_PATH`, `S3_BUCKET/S3_ENDPOINT`, `SESSION_TTL_MINUTES`, `MAX_UPLOAD_MB`, `PDF_TEMPLATE_VERSION`, `CURRENCY_EXPONENTS` (defecto: tabla ISO 4217 en código), `LOG_LEVEL`. Nunca secretos en el repo ni en imágenes.

---

## 8. Almacenamiento privado de documentos y PDF

- Clave de objeto opaca: `{org_id}/{expediente_id}/{uuid}.{ext}` — sin nombres originales (evita fuga de PII y colisiones). Nombre original solo como metadato visible para roles autorizados.
- Metadatos en BD: MIME sniffed, tamaño, SHA-256, estado de escaneo y de verificación, `storage_key`, versión/sustitución.
- Acceso: endpoint de descarga de la API (autorización + auditoría de descarga) o URL firmada S3 ≤5 min cuando `STORAGE_DRIVER=s3`; jamás bucket público ni rutas servidas por Next desde `public/`.
- Integridad: verificar SHA-256 al descargar en modo estricto (configuración de org); el PDF guarda el hash de su snapshot de entradas.
- Ciclo de vida: al archivar un expediente se revocan accesos de invitados; el borrado físico es caso de uso admin con doble confirmación y auditoría (MVP: soft-delete + exclusión de listados).

---

## 9. PDF determinista

WeasyPrint (HTML→PDF, sin servicios pagos, fuentes empaquetadas, sin peticiones externas al renderizar). Plantillas versionadas en `app/pdf/templates/v{n}/`. Entrada: **solo el snapshot** del escenario (configuración + resultado + parámetros bancarios y FX congelados). Salida: PDF privado + `pdf_artifacts(hash, plantilla, motor)`. Límites MVP: generación síncrona con timeout; si excede, se registra `FAILED` reintentable (no se inventa un PDF parcial). Toda cifra del PDF debe poder reproducirse re-ejecutando el motor con el `input_hash` guardado.

---

## 10. Reglas multi-banco y comunicación (no negociable)

Cinco estados de compatibilidad — detalle y tabla de verdad en `FINANCIAL_ENGINE.md` §8:

1. `COMPATIBLE_PARAMS_CONOCIDOS` — cumple **todo** parámetro configurado y disponible aplicable.
2. `COMPATIBLE_PARCIAL_INFO_INSUFICIENTE` — cumple lo disponible, pero falta ≥1 parámetro relevante del banco.
3. `NO_COMPATIBLE_PARAMS_CONOCIDOS` — incumple ≥1 parámetro configurado.
4. `NO_EVALUABLE_SIN_DATOS_BANCO` — este banco no tiene parámetros vigentes suficientes.
5. `NO_EVALUABLE_SIN_DATOS_EXPEDIENTE` — faltan datos del solicitante para evaluar lo disponible.

**Prohibido:** probabilidad/puntaje de aprobación, ranking de bancos por “chance”, colores que sugieran aprobación (“verde = aprobado”), y promediar parámetros entre bancos. Ordenar listados por cuota calculada es admisible solo etiquetado como orden informativo. Todo parámetro vacío = `NO DISPONIBLE` (nunca 0, nunca % universal). Textos UI obligatorios definidos en `FINANCIAL_ENGINE.md` §9.

---

## 11. Estructura de repositorio objetivo (para el agente implementador)

```
KALIFICATERD/
  ARCHITECTURE.md  DATABASE_SCHEMA.md  FINANCIAL_ENGINE.md   (este diseño)
  docker-compose.yml            # perfiles minimal | standard | redis
  apps/
    web/                        # Next.js + TS + Tailwind (sin lógica financiera)
    api/                        # FastAPI
      app/
        main.py  routers/  services/  domain/  motor/  pdf/  storage/  audit/
        models/  schemas/  core/ (config, security, tenant)
      alembic/  tests/ (unit motor, integración, seguridad tenant)
  .env.example
```

Convenciones: dominio y motor sin dependencias de framework; tipos TS del web generados desde OpenAPI (`openapi-typescript` en dev, sin servicio pago); dinero siempre `Decimal` en Python y `string` decimal en JSON; UTC en todo timestamp (`timestamptz` en PG).

## 12. Escalado futuro (sin reescribir)
Motor extraíble a worker/servicio si aparecen >N escenarios/min; PG con índices por `organization_id` ya previstos; storage S3 sin cambio de claves; adapter OIDC; cola Redis solo para PDF/escaneo; multi-región fuera de alcance.

---

## ADR

### ADR-001 — Backend FastAPI desacoplado, frontend Next.js fino
**Contexto:** dinero decimal, MVP local sin costes, necesidad de motor puro y auditable.
**Decisión:** FastAPI como único sistema de registro y cálculo; Next.js sin lógica financiera.
**Consecuencias:** ± precisión y testabilidad; − dos runtimes locales (mitigado con Compose y tipos desde OpenAPI). Alternativa descartada: Next API Routes (riesgo `float`, acoplamiento).

### ADR-002 — PostgreSQL destino, SQLite fallback de desarrollo
**Contexto:** VPS gratis/laptop vs robustez multiempresa.
**Decisión:** dialecto-agnóstico (SQLAlchemy/Alembic), CI contra PG, prohibidos tipos solo-PG en MVP.
**Consecuencias:** ± arranque a coste 0; − SQLite no replica concurrencia/permisos: se documenta y no es entorno de despliegue compartido.

### ADR-003 — Sesiones opacas server-side (no JWT largo, no localStorage)
**Contexto:** RBAC multiempresa con revocación inmediata y cambio de rol.
**Decisión:** cookie HttpOnly opaca hasheada en BD + CSRF; OIDC futuro como emisor.
**Consecuencias:** ± revocación instantánea; − una consulta por request (aceptable en MVP).

### ADR-004 — Todo parámetro bancario nullable; vacío = NO DISPONIBLE
**Contexto:** no existen % universales; inventarlos induciría a error al solicitante.
**Decisión:** columnas anulables, 0 solo válido si se confirma explícitamente; el motor propaga `NO DISPONIBLE`.
**Consecuencias:** ± honestidad financiera; − más estados parciales en UI (mitigado con los 5 estados).

### ADR-005 — Snapshots inmutables de escenario y de parámetros bancarios
**Contexto:** reproducibilidad de PDFs y auditoría ante cambios de banco/FX.
**Decisión:** recalcular o reconfigurar crea versión nueva; el snapshot guarda `input_hash` + `engine_version`.
**Consecuencias:** ± trazabilidad total; − crecimiento de filas (aceptable; archivado por org).

### ADR-006 — Storage privado con driver local|S3, descarga solo vía API
**Contexto:** documentos sensibles sin presupuesto de nube en el MVP.
**Decisión:** filesystem local fuera de `public/` en dev, S3/MinIO en estándar/prod, URLs firmadas cortas.
**Consecuencias:** ± coste 0 y migración sin cambiar claves; − enfilesystem local no hay alta disponibilidad (documentado).

### ADR-007 — PDF desde snapshot con WeasyPrint, plantilla versionada
**Contexto:** reproducibilidad y coste cero.
**Decisión:** render solo desde snapshot congelado; hash del PDF y del input.
**Consecuencias:** ± PDFs verificables; − generación síncrona limitada en MVP (fallo explícito, nunca parcial silencioso).

### ADR-008 — Implementación MVP: motor TS puro único (sustituye la parte de implementación de ADR-001, no su espíritu)
**Contexto:** el arquitecto propuso FastAPI/Python+Decimal; en paralelo se implementó y testó (16 tests verdes) un motor TypeScript puro en `src/lib/financial/`. Tener DOS motores (Python y TS) calculando la misma cuota es un riesgo mayor que la diferencia float-vs-Decimal a montos del MVP (centavos enteros seguros en JS hasta 2^53).
**Decisión (MVP):** UNA sola fuente de cálculo: `src/lib/financial/engine.ts` (funciones puras, sin red ni UI). El navegador lo usa para feedback inmediato y `POST /api/evaluate` lo RECALCULA en servidor como fuente autoritativa; sin endpoint `/api/evaluate` no hay snapshot válido en producción. `round2` documentado; casos límite testeados.
**Migración:** si el volumen/precisión lo exige, se porta a Python+Decimal detrás de la misma API REST (la interfaz `FinancialInput/Result` no cambia) y se verifica paridad con los tests dorados T01–T15 de FINANCIAL_ENGINE.md antes de apagar el motor TS. ADR-001 queda como diseño objetivo de escala, no como deuda oculta.
**Consecuencias:** ± un solo motor que auditar/testear hoy; − se revisita al migrar a PostgreSQL (Fase 7). PDF del MVP: hoja imprimible desde snapshot (el PDF binario con hash de ADR-007 entra con el perfil `standard`).
