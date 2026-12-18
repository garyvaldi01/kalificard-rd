# SEGURIDAD_REVIEW_FASE7.md — Revisión de ciberseguridad KalificaRD (MVP → Fase 7)

| Campo | Valor |
|---|---|
| Fecha | 2026-12-18 |
| Alcance revisado | `src/lib/store.ts`, `src/app/panel/page.tsx`, `src/app/api/*` (MVP), `SECURITY.md`, `ARCHITECTURE.md`; apoyo: `src/app/precalificar/page.tsx`, `src/app/informe/page.tsx`, `src/lib/server/auth.ts`, `src/lib/server/authz.ts`, `src/lib/server/db.ts`, `src/app/api/auth/*/route.ts`, `src/app/api/expedientes/route.ts`, `next.config.mjs`, `.env.example`, `.gitignore`, `LEGAL_COMPLIANCE.md`, `package.json` |
| Naturaleza | Revisión de código (no pentest dinámico, no auditoría de dependencias ejecutada). Las líneas citadas son del estado en disco al redactar; el agente que implementa auth servidor estaba escribiendo en paralelo, así que **re-verificar líneas antes del merge**. |
| Regla de despliegue | **No usar en producción ni con datos financieros reales de terceros hasta cerrar los P0 (§5).** Si el MVP solo corre en `localhost` monousuario, varias severidades bajan en exposición, pero el código tal cual no es desplegable a red compartida. |

**Escala:** Crítica = compromiso total o acceso a datos de terceros sin credenciales reales. Alta = acceso a datos financieros sensibles o escalamiento entre roles/organizaciones con esfuerzo bajo. Media = abuso/integridad/disponibilidad con impacto o precondición. Baja = endurecimiento/higiene.

## 1. Resumen ejecutivo

El MVP es una demo local honesta —`SECURITY.md:19-25` y `ARCHITECTURE.md:114,131,228-231` ya declaran lo que falta—, pero su seguridad real es **cosmética en lo que más importa**: autenticación, sesión, autorización entre organizaciones e integridad de la auditoría viven en el navegador y cualquiera puede falsificarlas desde DevTools. Los dos únicos endpoints servidor (`/api/evaluate`, `/api/documents`) están **sin autenticación ni autorización**. Hay además un problema de orden legal: los documentos se suben al servidor (paso 7) **antes** de marcar el consentimiento (paso 8).

El diseño en curso de Fase 7 (scrypt + cookie httpOnly firmada HMAC + filtrado servidor por org/rol + persistencia servidor) es la dirección correcta y **elimina la clase entera de ataques del MVP**, pero tal como está implementado en el momento de esta revisión conserva riesgos residuales críticos: secreto HMAC con valor por defecto conocido en el código, token no revocable de 7 días con rol/org embebidos, cuentas semilla públicas con contraseñas débiles que se re-crean solas, informe público por código de solo 32 bits sin rate-limit, y aceptación de `resultSnapshot` fabricado por el cliente. Detalle en §4.

## 2. Vulnerabilidades del MVP actual (concretas, con severidad)

### V-01 · Crítica — Cuentas de desarrollo con contraseña en claro, públicas en la UI y en el bundle
- `src/lib/store.ts:80-87`: `DEV_USERS` con `passwordHint` en texto plano (`super123`, `admin123`, `agente123`, `analista123`, `compradora123`), incluyendo un `SUPERADMIN`.
- `src/app/panel/page.tsx:50-53`: la pantalla de login **imprime las cinco credenciales**.
- `src/app/panel/page.tsx:34-37`: la "autenticación" es `u.passwordHint === password` en cliente.
- Impacto: cualquier visitante entra como SUPERADMIN. Aunque se quite el cartel, las credenciales viajan en el JS de producción. No es un riesgo teórico: es la primera pantalla de `/panel`.

### V-02 · Crítica — Sin sesión servidor: rol y organización falsificables por el cliente (privilege escalation trivial)
- `src/lib/store.ts:71-78`: la sesión es JSON en `localStorage` (`kalificard_session_v1`); `loadSession()` hace `JSON.parse(...) as SessionUser` sin validar ni verificar firma alguna.
- `src/app/panel/page.tsx:21,27-29,111`: `user` sale de ahí; el rol decide qué se ve y quién puede cambiar estados, y el `actor` de auditoría es `user.email` autodeclarado.
- Exploit: en DevTools, `localStorage.setItem('kalificard_session_v1', JSON.stringify({id:'x',name:'X',email:'x@x',role:'SUPERADMIN',orgId:'kalificard',orgName:'X'}))` y recargar → acceso total según la UI. Todo el RBAC de `panel/page.tsx:6-12` es decorativo.
- Contradice directamente `ARCHITECTURE.md:98,114` ("prohibido guardar tokens en localStorage", sesión opaca revocable).

### V-03 · Crítica/Alta — Aislamiento entre organizaciones solo en la capa de presentación (IDOR estructural)
- `src/lib/store.ts:61-69`: **todos** los expedientes de **todas** las organizaciones viven en una sola clave `kalificard_expedientes_v1`; `loadExpedientes()` devuelve la lista completa.
- `src/app/panel/page.tsx:23-30`: el filtro por `orgId`/email/rol se aplica en el navegador sobre datos que el navegador ya posee. Cualquier usuario (incl. un `COMPRADOR` ajeno) abre DevTools y lee nombre, ingresos, obligaciones, capital, teléfono, empleador y documentos de todos los expedientes del dispositivo. El propio `store.ts:5-6` lo reconoce como filtro, no como control.
- Agravante: un único XSS (o una extensión maliciosa) expone la totalidad, no un tenant.

### V-04 · Alta — Datos financieros personales en `localStorage` sin cifrado, sin expiración y pre-consentimiento
- `src/lib/store.ts:20-47,61-69`: `WizardData` completo (identidad, contacto, nacionalidad/residencia, empleador, ingresos, obligaciones, capital, precio objetivo) persiste en claro, sin TTL.
- `src/app/precalificar/page.tsx:49-52`: el borrador (`kalificard_draft_v1`) se guarda en cada tecla desde el paso 0 —es decir, **antes** del consentimiento del paso 8 (`page.tsx:268-280`)— y sobrevive tras finalizar (solo se borra con "Empezar otra evaluación", `page.tsx:331`). En un equipo compartido (oficina inmobiliaria, cibercafé) quedan residuos del solicitante anterior.
- `src/lib/store.ts:64-67,71-74`: `JSON.parse as Expediente[]/SessionUser` sin schema; corrupción silenciosa = pérdida total sin error visible.

### V-05 · Alta — `/api/documents`: subida anónima sin autorización, sin sniffing real, sin cuota
`src/app/api/documents/route.ts`:
- `:18-26`: POST sin sesión ni comprobación de expediente/consentimiento/organización. Cualquiera en internet sube archivos.
- `:23`: la allowlist usa `file.type`, un valor declarado por el cliente (el navegador), no los magic bytes del contenido. Un ejecutable disfrazado con `type: application/pdf` entra como `.pdf`. Esto contradice el "sniffing MIME, no extensión" exigido en `ARCHITECTURE.md:86,133` (y `SECURITY.md:11` solo promete content-type).
- `:25`: tope de 10 MB por archivo, pero **sin límite de número ni de tasa** → llenado de disco trivial (DoS por almacenamiento) y archivo de malware sin escaneo (`SCAN_PENDING` de `ARCHITECTURE.md:133` no existe aquí).
- `:21,29-30`: `code` es texto libre saneado (bien contra path-traversal) pero sin vínculo verificable a un expediente real; el archivo queda huérfano: la respuesta devuelve `storedName` (`:37`) pero el cliente solo persiste `fileName` original (`precalificar/page.tsx:103`), así que no hay registro servidor que ligue documento↔expediente↔titular para ejercer derechos ARCO/retención.
- Mitigantes reales: carpeta privada fuera de `public/` (`:28`), nombre con UUID, sin endpoint de descarga → el archivo no se sirve. Por eso no es Crítica.

### V-06 · Alta — Informe público por código predecible y sin autenticación
- `src/app/precalificar/page.tsx:111`: `code = KRD-${Date.now().slice(-6)}` → últimos 6 dígitos del timestamp: espacio pequeño, correlacionado con la hora de creación.
- `src/app/informe/page.tsx:10,14`: basta conocer `?exp=CÓDIGO` sobre el `localStorage` presente para ver nombre, ingresos, DTI, cuota y checklist documental (`:65-90`).
- `src/app/panel/page.tsx:117` enlaza el informe por código en la URL: queda en historial, logs de proxy/servidor y puede filtrarse por `Referer`. El código actúa como bearer capability sin expiración ni revocación.
- En el MVP el daño está acotado al navegador local (V-03), pero el patrón —código en URL como única barrera— es exactamente el que hay que erradicar al pasar a servidor (ver R-04).

### V-07 · Media-Alta — Integridad del cálculo: el snapshot "autoritativo" puede ser el del cliente
- `src/app/precalificar/page.tsx:120-125`: si `/api/evaluate` falla, se guarda `localResult` (calculado en el navegador) con el comentario "el servidor es la fuente cuando responde".
- `src/app/precalificar/page.tsx:126-132`: el expediente se crea ya `COMPLETADO` con ese snapshot, sin pasar por revisión. `src/app/informe/page.tsx:28-33` y `panel/page.tsx:96-104` pintan `resultSnapshot` como verdad.
- Resultado: un usuario puede editar su `localStorage` y fabricar un DTI/cuota a medida para presentar el informe. Viola la regla de `ARCHITECTURE.md:31,255` ("sin endpoint no hay snapshot válido") y debilita la afirmación de `SECURITY.md:12`.

### V-08 · Alta (cumplimiento) — Consentimiento: tardío, escindido de la subida y sin evidencia servidor
- Orden del wizard: documentos en el paso 7 (`precalificar/page.tsx:245-266`, subida en `:95-108`) **antes** de las autorizaciones del paso 8 (`:268-280`). Se trata/transfiere el dato antes del consentimiento expreso que exigen Ley 172-13 art. 5.3-5.4 (`LEGAL_COMPLIANCE.md:42`).
- La evidencia es un booleano en el propio objeto guardado en el navegador (`store.ts:44-45`); no hay registro servidor con timestamp UTC, versión del texto, canal ni finalidad. Imposible demostrar *qué* aceptó el titular.
- `consentCredit` (`:274-277`) es conceptualmente correcto (separar compartir de consultar buró; ver `LEGAL_COMPLIANCE.md:44,73-74`), pero nadie lo verifica antes de compartir: no hay flujo de cesión, solo el informe imprimible.

### V-09 · Media — Auditoría falsificable y parcial
- `src/lib/store.ts:58` + `panel/page.tsx:111-112`: la auditoría es un array dentro del mismo objeto editable en `localStorage`; el actor es autodeclarado y las entradas se pueden borrar/reescribir. Repudio total: no sirve como evidencia.
- Solo se registra creación y cambio de estado. Login, visualizaciones, descargas, subidas y evaluaciones no dejan rastro servidor. `SECURITY.md:15` marca "✅ registro por expediente", cierto en forma, falso como control.
- `ARCHITECTURE.md:141-144` exige `audit_log` append-only con hash-chain por organización: no implementado (reconocido en `SECURITY.md:24`).

### V-10 · Media — `/api/evaluate` abierto y sin validación
`src/app/api/evaluate/route.ts`:
- `:8-12`: POST anónimo, válido para un simulador público, pero sin rate-limit ni límite de tamaño de body → abuso de cómputo (menor: función pura barata).
- `:16-29`: consume `body.income/scenario/fx` sin schema; coacciona con `Number(...)||0`. Entradas hostiles (tipos raros, `NaN`, objetos gigantes) se degradan en silencio en vez de rechazarse (400/422 estricto, campos desconocidos — `ARCHITECTURE.md:133`).
- `:31-32`: devuelve `e.message` al cliente (fuga de internals). `:36-38`: GET de salud expone servicio y `engineVersion` (bajo).
- No hay registro de quién evaluó qué: coherente con minimización si es anónimo, pero entonces tampoco debe aceptarse como snapshot persistido sin revalidar (ver V-07 y R-05).

### V-11 · Media — Sin cabeceras de seguridad, sin CSRF, sin rate-limiting en todo el perímetro
- `next.config.mjs:1-6`: ni `headers()` (CSP, HSTS, `X-Content-Type-Options`, `frame-ancestors`, `Referrer-Policy`) ni middleware. `SECURITY.md:23` lo lista como pendiente; en el MVP no hay sesión que robar, pero al añadir cookie (Fase 7) esto pasa a ser explotable (clickjacking del panel, sniffing).
- No existe token CSRF ni chequeo de `Origin` en ningún POST (`ARCHITECTURE.md:46,114` lo exige para mutaciones con sesión).
- `package.json:14-18`: Next 15.1 / React 19; no se ejecutó `npm audit` en esta revisión — debe entrar en CI (ver §5 P1-11). A favor: `images.remotePatterns: []` (`next.config.mjs:4`) y **cero** `dangerouslySetInnerHTML` en `src/` (búsqueda sin resultados): el XSS almacenado vía campos libres no tiene hoy sumidero directo.

### V-12 · Media — Retención, derechos ARCO y "logout" inoperantes en la práctica
- Salir del panel (`panel/page.tsx:71`) solo borra la clave de sesión; expedientes y borrador permanecen en el dispositivo compartido.
- No hay flujo de acceso/rectificación/supresión sobre el servidor: los documentos subidos (V-05) no tienen dueño registrable ni borrado; el plazo de 10 días hábiles del art. 8 de la Ley 172-13 (`LEGAL_COMPLIANCE.md:43`) no es ejecutable con este diseño (habría que pedir al titular que borre *su* navegador).
- `.gitignore:4-10` protege bien `.env*` y `private-documents/`; `.env.example:4` trae un `SESSION_SECRET` placeholder razonable como ejemplo, peligroso solo si se copia tal cual (ver R-01).

### Lo que el MVP hace bien (no tocar al migrar)
Evaluación recalculada en servidor cuando responde (`evaluate/route.ts:20-30`); FX solo con traza (`:16-19`); documentos fuera de `public/` con nombre opaco y tope de tamaño; motor puro compartido cliente/servidor (una sola fuente numérica, `ARCHITECTURE.md:253-257`); textos de no-aprobación visibles; secretos fuera del repo por diseño.

## 3. Evaluación del diseño Fase 7 en curso

Diseño declarado: cookie `httpOnly` + `SameSite=Lax` firmada HMAC-SHA256, contraseñas scrypt con salt, filtrado server-side por organización/rol, persistencia servidor con aislamiento por organización, informe público solo por código exacto.

Al momento de escribir, el código en disco (`src/lib/server/auth.ts`, `authz.ts`, `db.ts`; `src/app/api/auth/*/route.ts`; `src/app/api/expedientes/route.ts`) implementa ese diseño con estos aciertos:

| Control | Evidencia | Juicio |
|---|---|---|
| Hash scrypt con salt aleatorio de 16 bytes por usuario, verificación en tiempo constante | `auth.ts:15-27` | ✅ Correcto en lo esencial. Mejoras en R-02. |
| Cookie `httpOnly`, `SameSite=lax`, `Secure` en producción, `maxAge` | `api/auth/login/route.ts:16-22` | ✅ Correcto. `SameSite=Lax` es aceptable como una capa, no como anti-CSRF completo (R-03). |
| Mensaje genérico de login; `passwordHash` nunca sale en la respuesta | `login/route.ts:10-14`, `db.ts:91-94` | ✅ Bien. Matiz de timing en R-02. |
| Filtrado por org/rol en servidor, no en cliente | `authz.ts:8-16`, `expedientes/route.ts:25-26` | ✅ Dirección correcta; aplicación incompleta (R-04/R-05). |
| Cambio de estado con sesión + rol + misma organización y auditoría servidor | `expedientes/route.ts:60-78` | ✅ Bien; el `actor` ya viene de la sesión, no del body. |
| Persistencia privada, escritura atómica, fichero `0600`, gitignored | `db.ts:24,55-60`, `.gitignore:10` | ⚠️ Aceptable como interim; no sustituye PostgreSQL (R-06). |
| Código de expediente aleatorio del servidor | `db.ts:67-69` | ⚠️ Mejor que `Date.now()` (V-06) pero insuficiente para bearer público (R-04). |

### Riesgos residuales del diseño nuevo (con severidad)

**R-01 · CRÍTICA — Secreto de firma con fallback conocido: forgery total de sesiones.**
`src/lib/server/auth.ts:11`: `process.env.SESSION_SECRET ?? 'kalificard-dev-secret-CAMBIAR-en-produccion'`. Si en cualquier despliegue falta la variable, cualquiera que haya leído el repo forja `createSessionToken({role:'SUPERADMIN',...})` sin conocer ninguna contraseña. Fail-open en el control más sensible del sistema. Debe ser **fail-closed**: sin secreto ≥32 bytes aleatorios, el proceso no arranca en producción.

**R-02 · ALTA — Token firmado no revocable, 7 días, con rol/org embebidos y confiados.**
`auth.ts:13,29-46,48-63` + `logout/route.ts:4-7`:
- Es un *stateless token* (payload + HMAC), no la sesión opaca server-side de `ARCHITECTURE.md:114,228-231` (ADR-003): no hay revocación posible. "Salir" solo borra la cookie local; un token robado (XSS futuro, log, copia) vale hasta `exp` (7 días).
- Cambios de rol, de organización o baja de cuenta **no surten efecto** hasta que expira: el servidor acepta `payload.user` tal cual (`:56-59`) sin reconsultar membresía. Un `AGENTE` degradado sigue siendo `ADMINISTRADOR` una semana.
- Sin `jti`/versión de token, sin rotación al login ni al cambiar privilegios. Sin `__Host-` prefix.
- Contraseñas: `scryptSync` con parámetros por defecto de Node (`auth.ts:17,24`), formato `salt:hash` sin versión ni parámetros → sin agilidad criptográfica ni rehash progresivo; `scryptSync` bloquea el event loop (DoS por login concurrente). Login sin rate-limit ni bloqueo (`login/route.ts:5-13`) y **short-circuit si el usuario no existe** (`:11`): sin scrypt dummy, el timing revela si el correo está registrado pese al mensaje genérico. Sin política de longitud/complejidad en esa ruta.

**R-03 · MEDIA-ALTA — CSRF apoyado solo en `SameSite=Lax`; logout sin `Secure`.**
Ninguna ruta mutante (`expedientes` POST/PATCH, `logout`) exige token CSRF ni valida `Origin`/`Sec-Fetch-Site`. `Lax` frena POST cross-site moderno, pero no protege ante subdominio comprometido (same-site), ni es defensa en profundidad auditable (`ARCHITECTURE.md:114,131` exigen token). Además `logout/route.ts:6` borra la cookie sin `secure` —en producción la cookie `Secure` puede no quedar borrada según el navegador— y el borrado no invalida nada en servidor (R-02).

**R-04 · ALTA — Informe público por código exacto sigue siendo un bearer débil y enumerable.**
`expedientes/route.ts:14-24` + `db.ts:67-69`:
- Código `KRD-` + 4 bytes hex = **32 bits** de entropía. Sin rate-limit en esa ruta, la enumeración online es viable; y hay oráculo de existencia (200 vs 404; con sesión ajena 403 en `:20-22`, que además contradice `ARCHITECTURE.md:119`: ante recurso ajeno debe responderse **404**, no 403, para no confirmar existencia).
- Sin sesión devuelve el **expediente completo** (`:23`): datos financieros, contacto, documentos y auditoría con emails de actores. Para un enlace público deberían ser campos mínimos redactados, pensados para compartir.
- El código viaja en la URL: historial, `Referer`, logs. Sin caducidad ni revocación por expediente.
- Nota de diseño: "solo por código exacto" elimina listados y fuzzy-search (bien), pero código ≠ credencial si es corto, permanente y enumerable.

**R-05 · ALTA — Creación pública con mass-assignment: snapshot y consentimiento declarados por el cliente.**
`expedientes/route.ts:29-57`:
- `:33` solo exige `fullName`, `email` y `consentData` *truthy*: sin schema estricto, sin límites de tamaño, sin sanitizar campos (acepta el `WizardData` entero tal cual, `:47`), sin verificar que `documents` existan de verdad.
- `:48` persiste `body.resultSnapshot` **sin recalcular**: reaparece V-07 en servidor. El cliente puede fabricar el número "oficial" que luego pinta el panel.
- Consentimiento: se anota una frase genérica en `audit` (`:49-53`) con actor = email suministrado. No guarda versión de texto, timestamp de aceptación diferenciado, finalidad ni canal; y las subidas siguen pudiendo precederlo (V-08 no se resuelve solo con mover el storage).
- `:43` + `authz.ts:31-35`: `orgForCreation` fuerza la org de la sesión para no-superadmin (bien), pero un `SUPERADMIN` puede asignar cualquier `orgId` desde el body y el anónimo cae en `kalificard-public`: hay que decidir y documentar quién ve lo público (hoy, solo SUPERADMIN por `authz.ts:9`, lo cual convierte lo público en invisible para la organización que debía recibirlo).

**R-06 · MEDIA-ALTA — Persistencia JSON interim: integridad, concurrencia y disponibilidad.**
`db.ts:42-89`:
- Read-modify-write de todo el fichero en cada operación (`loadDb`+`saveDb`), sin lock: dos POST/PATCH concurrentes pierden actualizaciones; un crash a mitad de `rename` es atómico por fichero, pero no hay backup ni checksum verificable.
- `:48-52`: **ante cualquier error de parseo se siembra una BD nueva** —pérdida total de datos silenciosa y resurrección de las cuentas semilla—; quien pueda corromper el fichero obtiene un SUPERADMIN conocido (R-07 encadenado).
- `:28-32`: las contraseñas semilla siguen en claro en el código fuente (`super123`, etc.) —mejor que V-01 porque ya no se imprimen ni viajan al cliente y se hashean al sembrar (`:37`)—, pero son credenciales públicas versionadas: en despliegue nuevo = SUPERADMIN al instante. Deben ser opt-in de dev, rotables y estar prohibidas fuera de `NODE_ENV=development`.
- Todo en un único JSON sin cifrado en reposo: quien lea el fichero lee hashes **y** todos los expedientes de todas las orgs. El aislamiento por org queda en la app, no en los datos (→ PostgreSQL con `org_id` en cada consulta/FK compuestas, `ARCHITECTURE.md:118-120`).
- Auditoría dentro del mismo JSON mutable (`types.ts`/`db.ts:82-89` permiten reescribir `audit` vía patch interno): sin append-only ni hash-chain.

**R-07 · MEDIA — `SUPERADMIN` ve todo, contra su propio diseño.**
`authz.ts:9`: el superadmin lee todas las organizaciones. `ARCHITECTURE.md:123-125` define `PLATFORM_ADMIN` **sin** acceso a expedientes por defecto. Una sola cuenta comprometida = todas las inmobiliarias. Si se mantiene, exige MFA, justificación/break-glass temporal y alerta; si no, separar rol plataforma de rol tenant.

**R-08 · MEDIA — Higiene de sesión y superficie que el diseño aún no cubre.**
Sin registro de eventos de login/logout/denegaciones (no hay `audit` de auth en `db.ts`); sin MFA (`auth.ts:8` lo declara pendiente —aceptable declararlo, inaceptable lanzarlo así para ADMIN/SUPERADMIN, `SECURITY.md:20`); sin caducidad por inactividad; comparaciones: `verifyPassword` usa `timingSafeEqual` tras chequeo de longitud (`auth.ts:26`, correcto) y `verifySessionToken` compara las firmas como strings (`:53-55`, funcional pero preferible comparar bytes decodificados). `expedientes/route.ts:41` usa `crypto.randomUUID()` —verificar que `crypto` esté importado en el runtime de la ruta al consolidar (en Node/Next suele ser global vía `node:crypto` implícito en algunos bundlers; debe compilar en CI).

## 4. Matriz de hallazgos (resumen para tracking)

| ID | Hallazgo | Severidad | Dónde |
|---|---|---|---|
| V-01 | Credenciales dev en claro en UI y bundle | Crítica | `store.ts:80-87`, `panel/page.tsx:34,50-53` |
| V-02 | Sesión/rol falsificable en localStorage | Crítica | `store.ts:71-78`, `panel/page.tsx:21,27-29` |
| V-03 | Aislamiento multi-org solo cosmético (IDOR) | Crítica | `store.ts:61-69`, `panel/page.tsx:23-30` |
| V-04 | Datos financieros en localStorage sin TTL, pre-consent | Alta | `store.ts:20-47,61-69`, `precalificar/page.tsx:49-52` |
| V-05 | Upload anónimo, `file.type` sin sniff, sin cuota/AV | Alta | `api/documents/route.ts:18-30` |
| V-06 | Informe por código `Date.now()` predecible | Alta | `precalificar/page.tsx:111`, `informe/page.tsx:10,14` |
| V-07 | Snapshot cliente aceptado si falla servidor | Media-Alta | `precalificar/page.tsx:120-132` |
| V-08 | Documentos antes del consentimiento; sin evidencia | Alta (legal) | `precalificar/page.tsx:95-108,245-280` |
| V-09 | Auditoría falsificable e incompleta | Media | `store.ts:58`, `panel/page.tsx:111-112` |
| V-10 | `/api/evaluate` sin schema/rate-limit, fuga en errores | Media | `api/evaluate/route.ts:8-32` |
| V-11 | Sin cabeceras de seguridad ni CSRF | Media (→Alta con cookie) | `next.config.mjs:1-6` |
| V-12 | ARCO/retención/logout inoperantes | Media | `panel/page.tsx:71`, `documents/route.ts:34-41` |
| R-01 | `SESSION_SECRET` con fallback conocido conocido | Crítica | `server/auth.ts:11`, `.env.example:4` |
| R-02 | Token HMAC no revocable 7 días, rol embebido, sin rate-limit login | Alta | `server/auth.ts:13,42-63`, `login/route.ts:5-13` |
| R-03 | CSRF solo-Lax; logout sin Secure ni invalidación | Media-Alta | `expedientes/route.ts:30,60`, `logout/route.ts:6` |
| R-04 | Informe público: código 32 bits, sin rate-limit, devuelve todo, 403≠404 | Alta | `expedientes/route.ts:14-24`, `db.ts:67-69` |
| R-05 | POST público: mass-assignment, snapshot cliente, consentimiento débil | Alta | `expedientes/route.ts:29-57` |
| R-06 | JSON interim: sin lock/cifrado/backup; reseed ante corrupción | Media-Alta | `server/db.ts:42-89` |
| R-07 | SUPERADMIN con acceso total vs diseño plataforma sin expedientes | Media | `server/authz.ts:9` vs `ARCHITECTURE.md:123-125` |
| R-08 | Sin MFA, sin auditoría de auth, scryptSync bloqueante | Media | `server/auth.ts:8,17,24` |

## 5. Plan de remediación priorizado para Fase 7

### P0 — Bloqueante: ningún dato real ni despliegue accesible sin esto

1. **Matar V-01/R-01/R-06-semilla (fail-closed).**
   - Eliminar `DEV_USERS` del paquete cliente y el cartel de credenciales (`panel/page.tsx:50-53`). Semilla solo si `NODE_ENV=development` *y* flag explícita; jamás en imagen de producción.
   - Arranque de producción aborta si `SESSION_SECRET` falta o tiene <32 bytes de entropía; prohibir el literal de `auth.ts:11` fuera de dev. Rotar cualquier secreto desplegado con el fallback.
2. **Sesión revocable de verdad (cierra V-02, R-02, R-03).** Opción recomendada (ADR-003, `ARCHITECTURE.md:114,228-231`): token opaco aleatorio ≥128 bits, cookie `__Host-kc_session; Secure; HttpOnly; SameSite=Lax; Path=/`, servidor guarda solo `SHA-256(token)`, expiración absoluta + idle, revocación inmediata. Como mínimo si se mantiene HMAC interim: `exp` ≤12 h, `jti` + `token_version` verificados contra BD en cada request, usuario/rol/org **releídos de la membresía activa** (no del payload), rotación tras login y cambio de privilegio, y logout que revoca en servidor. Añadir chequeo `Origin`/`Sec-Fetch-Site` o token CSRF en toda mutación con cookie.
3. **Autorización servidor uniforme y sin oráculos (cierra V-03, R-04, R-07-decisión).** Toda ruta de dominio deriva `orgId`/membresía de la sesión; IDs y `orgId` del body nunca se confían (revisar `authz.ts:31-35`). Recurso ajeno → **404** idéntico a inexistente. Decidir el rol plataforma: sin lectura de expedientes por defecto o break-glass auditado con caducidad. Tests obligatorios de separación entre orgs (A no lista/lee/infiere B; COMPRADOR solo lo suyo aunque cambie su email; recurso público redactado) — los exige `ARCHITECTURE.md:119`.
4. **Informe público sin bearer débil (cierra V-06, R-04).** Sustituir el código enumerable por enlace firmado con token ≥128 bits, expiración corta, alcance "solo informe" y campos mínimos (sin teléfono/email/trace de auditoría), revocable, con rate-limit por IP y respuesta genérica. Si se mantiene código humano `KRD-…` como *localizador*, que no sea *credencial*: exigir además el token. Sacar el token de logs/`Referer` (`Referrer-Policy: no-referrer` en esa ruta).
5. **Integridad del número (cierra V-07, R-05-parcial).** El servidor recalcula siempre (nunca acepta `resultSnapshot` del cliente) y, si `/api/evaluate` falla, la creación **falla** en vez de degradar al cálculo local. Snapshot persistido con `engine_version` + `input_hash` (`ARCHITECTURE.md:84,240`).
6. **Documentos con puerta (cierra V-05).** POST `/api/documents` exige sesión (o token de wizard pre-consentimiento con alcance mínimo), expediente existente y visible, consentimiento registrado; validación por **magic bytes** + allowlist, tamaño y nº de archivos por expediente/día, escaneo (estado `SCAN_PENDING` visible y descarga restringida hasta verificado), clave `{orgId}/{expedienteId}/{uuid}`, SHA-256 y metadato servidor enlazado al expediente. Descarga solo vía API autorizada y auditada, `Content-Disposition: attachment`, `nosniff`, URLs firmadas ≤5 min (`ARCHITECTURE.md:165-168`).
7. **Validación estricta en servidor (cierra V-10, R-05).** Schema por endpoint (Zod o equivalente en servidor) con rechazo de campos desconocidos, límites de body/strings/tiempo, errores genéricos al cliente (log interno sin PII). Rate-limit en login (con scrypt dummy anti-enumeración y backoff/bloqueo progresivo), `/api/evaluate`, subida e informe público.

### P1 — Antes del piloto con inmobiliarias y datos reales

8. **Consentimiento evidenciable y en orden (Ley 172-13 arts. 5.3-5.4).** Consentimiento **antes** de tratar/subir/compartir; registro inmutable servidor por titular/finalidad: texto y versión (hash), timestamp UTC, canal, finalidad (tratamiento / compartir con destinatario designado / —si algún día aplica— consulta SIC, este último expreso, específico y conservado 6 meses, `LEGAL_COMPLIANCE.md:44`). Sin consentimiento vigente = no procesar ni ceder; revocación = corte inmediato de acceso de invitados y de cesiones. Extraer este control de la UI a la API (el wizard no decide).
9. **Persistencia destino (cierra R-06).** PostgreSQL con `organization_id NOT NULL` en toda fila de dominio, FK compuestas con `organization_id`, consultas siempre filtradas por tenant (valorar RLS como segunda capa), migraciones versionadas. El JSON actual solo como perfil `minimal` cerrado a un solo proceso, con lock, backups cifrados y restauración probada; prohibido `seedDb()` ante corrupción —ante error de parseo, fallar en voz alta—.
10. **Roles con mínimo privilegio y auditoría real (cierra V-09, R-07, R-08-parcial).** Matriz rol×acción×campo (p. ej. AGENTE no cambia estados financieros; ANALISTA no gestiona usuarios) aplicada en servidor, no en badges de UI (`panel/page.tsx:6-12`). `audit_log` append-only (permisos sin UPDATE/DELETE) con hash-chain por organización, eventos: login/logout/fallo, denegaciones cross-tenant, ver/descargar/exportar, consentimiento y revocación, CRUD de expediente, documento, cambio de estado/rol (`ARCHITECTURE.md:141-144`). Actor siempre derivado de la sesión.
11. **Endurecimiento web y criptográfico (cierra V-11, R-02-parcial, R-08).** Cabeceras en `next.config`/middleware: CSP `default-src 'self'` sin `unsafe-inline` en scripts, HSTS en producción, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`. Passwords: scrypt **async** con parámetros explícitos versionados (`scrypt:N:r:p:salt:hash`) y rehash al login, o Argon2id (`ARCHITECTURE.md:112`); política ≥12 caracteres, check de breached-passwords cuando haya proveedor, recuperación con token hasheado monouso y caducidad. MFA TOTP/passkeys obligatoria para SUPERADMIN y ADMINISTRADOR antes de dar acceso a datos reales (hoy solo declarada pendiente, `auth.ts:8`).
12. **Ciclo de vida de datos (Ley 172-13 arts. 5, 7-8, 41-42, 75, 80).** Inventario de datos/finalidades/encargados y países (transferencias internacionales con autorización del titular si aplica); exclusión por diseño de datos sensibles (sin salud/política/biométricos en campos libres); retención por finalidad con borrado/archivado ejecutable —incluidos documentos y backups—; flujo ARCO con verificación de identidad y SLA de 10 días hábiles (`LEGAL_COMPLIANCE.md:43`) apoyado en el registro servidor (imposible con V-04/V-05); política de seguridad documentada y plan de respuesta a incidentes. Todo ello con revisión de counsel RD: esta revisión no es asesoría legal (`LEGAL_COMPLIANCE.md:3-6,117-118`).

### P2 — Madurez antes de escalar

13. **Operación segura:** TLS obligatorio fuera de loopback con redirección, secretos en gestor/KMS con rotación y versionado de claves HMAC (doble verificación en rotación), backups cifrados verificados, escaneo de dependencias y secretos en CI (`npm audit`/equivalente + gitleaks), SAST/DAST ligero y pentest externo acotado a auth/tenant/upload, alertas por fuerza bruta a login y enumeración de códigos, revisión de accesos por org periódica.
14. **Antifraude de proceso:** separación "quien configura bancos ≠ quien analiza" como alerta en orgs ≥2 personas (`ARCHITECTURE.md:125`); el papel de plataforma sin contenido de expediente y exportes con doble confirmación; códigos internos UUID no enumerables separados de cualquier referencia humana.
15. **Verificación continua de la propia seguridad:** suite de tests de aislamiento (csv cruzado), fuzzing de upload/schemas, pruebas de restauración y de revocación de sesión (token robado deja de valer), y este documento revisitado en cada hito.

## 6. Mapa Ley 172-13 → controles (extracto)

| Exigencia | Art. | Hoy | Fase 7 (P0/P1) |
|---|---|---|---|
| Minimización, finalidad determinada, datos pertinentes | 5 | Parcial: wizard por perfil ✔, pero todo persiste en localStorage | Persistencia servidor por finalidad; campos libres acotados (P1-12) |
| Información previa y consentimiento expreso, destacado, auditable | 5.3-5.4 | ✘ Documentos antes del consentimiento; booleano local | Gate servidor + evidencia versionada (P0-6, P1-8) |
| Consentimiento específico para consulta SIC, guardado 6 meses | 5.4 in fine | N/A mientras no se consulte buró; copy correcto en `precalificar:274-277` | Bloquear consulta sin ese consentimiento si se integra (P1-8) |
| Acceso, rectificación, supresión, oposición (máx. 10 días hábiles) | 7-8 | ✘ Sin registro servidor, sin flujo | Flujo ARCO + borrado incl. documentos/backups (P1-12) |
| Seguridad y control en ficheros privados | 41-42 | ✘ localStorage; JSON interim sin cifrado | Auth revocable, tenant isolation, cifrado, auditoría hash-chain (P0/P1) |
| Prohibición de datos sensibles sin consentimiento reforzado | 6.31, 75 | ⚠️ Sin campos sensibles tipados; libres sin control | Exclusión por diseño + revisión de counsel (P1-12) |
| Transferencias internacionales solo autorizadas | 80 | ⚠️ Sin inventario de encargados/países | Inventario + cláusulas/consentimiento (P1-12) |

## 7. Criterio de salida de Fase 7 (checklist verificable)

- [ ] Sin `DEV_USERS`, sin fallback de secreto, sin semilla en producción; arranque fail-closed probado.
- [ ] Token robado/revocado deja de funcionar (test); cambio de rol/org/baja aplica al instante.
- [ ] Suite cross-tenant en verde: ningún endpoint devuelve datos ni confirma existencia de otra org; informe público con token caducado/revocado → denegado y redactado.
- [ ] Subida sin sesión, sin consentimiento o con MIME falso → rechazada; cuota y escaneo activos.
- [ ] Crear expediente con snapshot fabricado → el servidor lo sustituye por el recalculado o rechaza.
- [ ] Consentimiento registrado en servidor **antes** de la primera subida, con versión de texto recuperable.
- [ ] Auditoría servidor con hash-chain verificable; login/logout/descargas/exportes registrados sin PII innecesaria.
- [ ] Cabeceras y anti-CSRF verificados con `curl`/test; cookie con atributos correctos también en logout.
- [ ] ARCO ejecutado de punta a punta en entorno de staging (acceso, rectificación, supresión con sus documentos).
- [ ] `npm audit` sin críticos/altos sin plan; revisión jurídica RD cerrada sobre retención y consentimientos.

---
*Fin de la revisión. Alcance limitado al código citado a fecha 2026-12-18; no incluye pentest, revisión de infraestructura de despliegue ni validación legal definitiva.*
