# SEGURIDAD_REVIEW_FASE7B.md — Revisión de ciberseguridad KalificaRD (Fase 7b: MFA TOTP, rate-limit, revocación, CSP/HSTS, auditoría hash-chain, PDF)

| Campo | Valor |
|---|---|
| Fecha | 2026-12-18 |
| Alcance | Revisión de **diseño** del incremento Fase 7b en curso (otro agente): MFA TOTP RFC 6238 puro con `node:crypto`, rate-limiting en memoria, revocación de sesiones por versión, cabeceras CSP/HSTS, auditoría hash-chain y PDF con `pdf-lib`. **Este documento no edita código** y no certifica una implementación que aún no existe en disco. |
| Estado leído | `src/lib/server/auth.ts` (88 líneas, verificado), `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/app/api/auth/me/route.ts`, `src/lib/server/db.ts`, `src/lib/types.ts`, `src/app/globals.css`, `next.config.mjs`, `package.json`, `SECURITY.md`, `SEGURIDAD_REVIEW_FASE7.md`, `QA_CHECKLIST_FASE7.md`, `ARCHITECTURE.md` §4–6. |
| Regla | **Ningún P0 de §8 abierto = no desplegar con datos reales.** Los IDs `7B-01…` son de esta revisión; los checks `B-…` son la lista de aceptación para el implementador/QA. |

**Escala:** Crítica = bypass de MFA/sesión o acceso a datos de terceros. Alta = bypass con precondición realista (contraseña robada, fuga de BD, proxy mal creído). Media = abuso/evasión parcial o impacto operativo. Baja = higiene.

## 1. Resumen ejecutivo

El diseño 7b ataca exactamente los pendientes correctos de Fase 7 (`SECURITY.md:24-29`: MFA, rate-limit, CSP/HSTS, auditoría hash-chain), pero **cada pieza tiene un modo de fallo silencioso que la deja en teatro de seguridad** si se implementa "en el camino feliz":

1. **El secreto TOTP no se puede hashear** (hay que generar el código esperado): si se guarda en claro en el mismo `db.json` que las contraseñas scrypt, una fuga de la BD = MFA muerto para todos los usuarios, para siempre, sin que nadie lo note. Debe ir cifrado con una clave **distinta** de `SESSION_SECRET`, con nonce único por registro; y jamás salir por `publicUser()`, que hoy filtra por omisión (ver §3.1).
2. **El token temporal de MFA es la pieza más falsificable del diseño**: si es el mismo patrón HMAC de sesión "con otro TTL", sin contador de intentos ni consumo único ligado a servidor, es una sesión de verdad con otro nombre (rejugable, brute-forceable sin límite, robable por XSS si viaja en JSON).
3. **Replay y ventana ±1 no son detalle**: sin persistir el último paso aceptado, un código de 30 s interceptado (phishing en tiempo real, hombro, log) es reutilizable hasta ~90 s; con ±1 la probabilidad de acierto por intento se **triplica**. La mitigación no es quitar la ventana (rompe relojes reales), es consumo monótono + pocos intentos por desafío.
4. **Rate-limit por IP tras proxy es el control más fácil de anular sin romper nada**: creer el primer `X-Forwarded-For` que manda el cliente = el atacante elige su IP en cada intento (y además puede inflar un mapa en memoria con claves inventadas). Y al revés: bloquear solo por IP deja libre el credential stuffing distribuido y castiga a quien comparte NAT (oficina, móvil). La clave debe ser compuesta (cuenta + IP bien derivada) y la derivación de IP debe ser *fail-closed* según topología.
5. **"Revocación por versión" solo revoca si `verify` reconsulta BD en cada request** y si logout/cambio de rol/cambio de contraseña hacen bump de forma atómica. Hoy `verifySessionToken` (`auth.ts:73-88`) confía en el payload (rol/org embebidos) y logout (`logout/route.ts:6`) ni siquiera lleva `Secure`: el token viejo seguiría válido 7 días. Añadir un campo `ver` al payload sin reconsultar membresía activa no cierra nada.
6. **CSP estricta vs. Google Fonts se resuelve hoy, no en el despliegue**: `globals.css:1` hace `@import` a `fonts.googleapis.com` (CSS de `fonts.googleapis.com` + fuentes de `fonts.gstatic.com`). O se auto-alojan las fuentes (preferido: `next/font/google` las descarga en build y las sirve de `'self'`, sin fuga de IPs a Google) o la CSP declara exactamente esos dos orígenes en `style-src`/`font-src` — nunca `script-src`, nunca comodín. `unsafe-inline`/`unsafe-eval` "para que funcione" anula la CSP.
7. **Hash-chain sin ancla externa no prueba nada contra quien escribe la BD**: si el atacante puede reescribir `db.json`, puede recalcular la cadena entera. La cadena detecta edición parcial descuidada; la evidencia exige clave HMAC fuera de la BD, verificación periódica/exportada y serialización de escrituras (dos escritores concurrentes bifurcan la cadena).

Veredicto: **diseño aprobable con las condiciones P0 de §8**. Sin ellas, Fase 7b publica controles cuyo bypass es más barato que usarlos.

## 2. Estado actual verificado (punto de partida, no el diseño 7b)

| Hecho | Evidencia | Relevancia 7b |
|---|---|---|
| Secreto HMAC: env o fichero `private-data/.session-secret` 0600; efímero por proceso como último recurso | `auth.ts:16-36` | Ya no hay fallback conocido (corrige R-01 de Fase 7 ✔). Pero **no reusar este secreto como clave de cifrado TOTP**: misma filtración tumba sesión y MFA a la vez. |
| `scryptSync` (bloqueante) con salt 16 B, formato `salt:hash` sin parámetros versionados | `auth.ts:40-52` | Login es CPU-bloqueante: rate-limit debe contar *antes* de scrypt; con ráfagas, el event loop se degrada (DoS barato). |
| Sesión = `base64url(payload).HMAC`, payload `{user, exp}`, 7 días, sin `jti` ni versión | `auth.ts:54-71` | Rol/org viejos valen hasta `exp`. La "versión" 7b debe entrar en payload **y** verificarse contra BD. |
| `verifySessionToken` compara firma y devuelve `payload.user` tal cual, sin reconsultar BD | `auth.ts:73-88` | Punto único donde insertar: versión vigente + usuario activo + membresía. Si no se reconsulta, el bump en logout no hace nada. |
| Login con cortocircuito: `!user \|\| !verifyPassword(...)` | `login/route.ts:11` | Usuario inexistente = sin scrypt = timing distinguible pese al mensaje genérico. El diseño 7b hereda el oráculo si no mete scrypt dummy (ya pedido en Fase 7 R-02, sigue abierto). |
| Logout solo limpia cookie, **sin `Secure`** y sin tocar servidor | `logout/route.ts:6` | En producción la cookie `Secure` puede sobrevivir al "borrado" según navegador. 7b debe unificar atributos login/logout y revocar en servidor. |
| Persistencia = un JSON (`private-data/db.json`, 0600, escritura atómica tmp+rename, sin lock); ante error de parseo **siembra BD nueva** en vez de fallar | `db.ts:42-60` | Todo lo nuevo (secreto TOTP, versión, último paso, cadena) hereda: concurrencia sin lock = bumps/perdidas que se pisan; parseo corrupto = resurrección de semillas y **pérdida total del registro de consumo TOTP y de la cadena**. |
| `publicUser()` filtra por omisión: quita solo `passwordHash` y devuelve el resto del spread | `db.ts:92-95` | **Trampa inmediata**: si `StoredUser` gana `totpSecretEnc`/`mfaSecret`, `publicUser` lo publicará en login y `/me` salvo lista de exclusión nueva. Filtrar por allowlist, no por omisión. |
| Sin cabeceras de seguridad en ningún sitio | `next.config.mjs:1-6` | CSP/HSTS 7b parten de cero; deben cubrir páginas **y** `/api/*` y descargas PDF. |
| Google Fonts vía `@import` en CSS | `globals.css:1` | Ver §5.1. Único origen externo del CSS hoy. |
| Sin dependencias nuevas todavía (`pdf-lib` no está en `package.json`) | `package.json:14-28` | Al añadirla: fijar versión, `npm audit`, y tratar el PDF como superficie (ver §7). |
| Sin `dangerouslySetInnerHTML` en `src/` (verificado en Fase 7) | — | La CSP8751 puede ser estricta sin romper sumideros existentes; los campos de expediente siguen siendo texto escapado por React. |

## 3. MFA TOTP (RFC 6238 puro con `node:crypto`)

### 3.1 7B-01 · Crítica si va en claro — Almacenamiento del secreto TOTP en la BD del servidor

El secreto TOTP es **simétrico y reutilizable**: quien lo tenga genera códigos válidos para siempre (hasta rotación). No admite hash como la contraseña, porque el servidor debe *producir* el código esperado. Consecuencias obligadas:

- **Cifrar en reposo con AEAD** (`crypto.createCipheriv('aes-256-gcm', …)`): clave de 32 B dedicada (`MFA_ENCRYPTION_KEY` o KMS en producción), **distinta** de `SESSION_SECRET` y derivada con dominio separado si se deriva (HKDF con `info` distinto); nonce IV de 12 B aleatorio **por registro y por rotación** (nunca fijo, nunca contador reutilizado entre versiones del mismo secreto); tag de autenticación persistido; formato versionado tipo `v1:<kid>:<iv b64>:<tag b64>:<ct b64>` para poder rotar claves.
- **AAD = `userId`** (y `orgId` si el usuario no cambia de org; si puede cambiar, usar solo `userId` para no romper la migración): impide trasplantar el secreto cifrado de un usuario a otro en la BD.
- **Fail-closed en producción**: sin clave MFA válida (≥32 B de entropía, no el placeholder de `.env.example`), el arranque deniega enrolar/verificar — no degradar a texto plano "porque es dev" en un despliegue descuidado. En dev local puede generarse fichero 0600 como hoy con `.session-secret`, pero con nombre/clave separados y aviso en log.
- **La clave no vive en la misma BD ni en el mismo backup que el ciphertext.** En el perfil interim (JSON en disco) la separación realista es: clave en env/fichero 0600 aparte, `db.json` 0600, y **backups por separado**. Documentar que si el atacante se lleva `db.json` **y** el entorno (ambos), MFA cae — ese es el límite aceptado del perfil minimal, no un detalle a ocultar.
- **Nunca sale del servidor**: ni en respuesta de enrolamiento más allá del QR/URI `otpauth://` de una vez, ni en `publicUser()`/`/me`/payload de sesión/tokens, ni en logs, ni en auditoría (ni siquiera truncado), ni en mensajes de error. Aceptación mecánica: test que recorre login, `/me`, enrolamiento y verificación buscando claves `totp|mfa|secret|recovery` en el JSON (ver B-MFA-03).
- **Rotación**: cambiar `MFA_ENCRYPTION_KEY` re-cifra todos los registros (job/batch con `kid` viejo+nuevo, doble lectura durante la migración). Rotar el secreto de *un usuario* (sospecha de compromiso) invalida el anterior al instante y bumpa su versión de sesión (§6).
- **Entropía del secreto**: ≥128 bits (ideal 160 bits, RFC 4226 §5), aleatorio con `crypto.randomBytes`, codificado en Base32 para el enrolamiento URI. Prohibido derivarlo de la contraseña, del email o del `SESSION_SECRET` (derivable = predecible para quien conozca esos valores).
- Riesgo residual a declarar: un RCE/lectura del proceso en runtime ve secretos en claro en memoria al verificar. El cifrado protege **en reposo y en backups/fugas de BD**, no contra compromiso del servidor vivo. Igual que con `passwordHash`+scrypt: la fuga de BD sola ya no basta.

### 3.2 7B-02 · Alta — Token MFA temporal: que no sea "una sesión cortita"

Entre contraseña OK y TOTP OK **no debe existir sesión de acceso** (corrige R-08 de Fase 7: "sin completar MFA no hay sesión"). Diseño exigible:

- Token opaco aleatorio ≥128 bits (`crypto.randomBytes(16+)`), del que el servidor guarda solo su hash (SHA-256) junto a `userId`, `createdAt`, `exp` (≤5 min) e `intentosVerificacion`. Alternativa aceptable: token firmado con `typ:'mfa-pending'` y `jti`, **solo si** el contador de intentos y el consumo se ligan a ese `jti` en servidor; firmado sin estado = rejugable y brute-forceable hasta `exp` (ver abajo).
- Transporte: cookie separada `HttpOnly; Secure (fuera de loopback); SameSite=Lax` (p. ej. `kc_mfa_pending`), **nunca en body JSON** (un token en JSON acaba en `localStorage`/logs de red del cliente y lo roba cualquier XSS; en cookie HttpOnly el XSS no lo lee). Si por UX se devuelve en JSON, tratarlo como P0: no hacerlo.
- **Consumo único**: al verificar OK, al expirar, al superar `maxIntentos` (recomendado 5 por desafío), al iniciar un login nuevo, y tras enrolar/resetear MFA → el desafío muere. Verificar OK crea **sesión nueva rotada** (cookie distinta, versión vigente) y borra el desafío en la misma operación.
- **Límite de intentos por desafío Y por cuenta**: 5 por desafío no sirve si el atacante pide un desafío nuevo por cada 5 intentos (login gratis con contraseña robada conocida). Debe existir además contador por cuenta/IP (§4) para envíos de código TOTP — el código de 6 dígitos tiene 10⁶ valores: con ventana ±1 son 3·10⁶ ≈ 1/333 333 por intento; sin límite global es fuerza bruta online trivial al ritmo que scrypt+TOTP permitan.
- El desafío **no lleva rol/org con privilegios útiles** ni autoriza nada más que "presentar un TOTP para este userId". Ningún endpoint de datos acepta la cookie/desafío pendiente (test: con cookie pendiente, `/api/expedientes` y `/me` → 401).
- Ligadura: el `verify` exige que la cookie pendiente y el `userId` del desafío coincidan con la cuenta que pasó la contraseña; un desafío de la cuenta A no completa el login de B aunque se presente su cookie (trivial si se manda el token en body — otra razón para cookie servidora).
- Reloj: `exp` corto y absoluto; nada de "renovar al fallar".

### 3.3 7B-03 · Alta — Enumeración en login + MFA (mensajes, timing y ramas)

Hay tres oráculos que el mensaje genérico actual (`login/route.ts:10-12`) no cierra:

1. **Timing de contraseña** (heredado): sin usuario → sin scrypt → respuesta rápida. Mitigación: scrypt *dummy* con hash fijo de igual coste cuando el usuario no existe (o con formato válido generado al arranque), y coste constante también en la rama MFA. Aceptación por medición: mediana de latencia usuario-inexistente vs. contraseña-mala del mismo orden (test explícito con umbral documentado, no "a ojo").
2. **Rama MFA como oráculo post-contraseña**: quien ya tiene una contraseña (robada) aprende, al ver "introduzca su código", que la cuenta tiene MFA enrolado y que la contraseña era correcta. Es en parte inevitable (hay que pedir el código a quien sí se autentica), pero no debe filtrarse *antes* de verificar la contraseña: password mala → mismo 401 genérico que hoy, sin mencionar MFA; password buena sin enrolar → sesión directa; password buena con enrolar → desafío. Y el error de código TOTP debe ser genérico ("código no válido o expirado"), indistinguible entre "paso fuera de ventana", "ya usado" (replay) y "nunca enrolado".
3. **Endpoints auxiliares**: enrolamiento, "estado MFA", recuperación y reset no deben responder distinto para correo/usuario inexistente vs. existente sin sesión (404/401 uniforme). El estado de enrolamiento solo se consulta **autenticado** (sesión completa o contraseña recién verificada en el propio flujo de enrolamiento, §3.6). Normalizar email (trim+lowercase, como `findUserByEmail` en `db.ts:63`) **antes** de contar rate-limit y antes de buscar, para que ` A@x ` y `a@x` sean la misma cuenta a efectos de contador y de timing.

Sin PII en logs de estos flujos: nunca código TOTP presentado, nunca secreto, nunca contraseña. El código presentado no se loguea ni en éxito (un log con códigos aceptados *recientes* + ventana ±1 = credencial reutilizable, §3.4).

### 3.4 7B-04 · Alta — Replay del código dentro de su ventana de 30 s

Un TOTP es, por diseño, una contraseña válida ~30 s (más si ±1, §3.5). Phishing en tiempo real (relay), hombro o log lo capturan y lo reenvían en la misma ventana. Defensas, todas obligatorias:

- **Persistir el último paso aceptado por usuario** (`totpLastStep`, entero) en servidor. Aceptar solo pasos **estrictamente mayores** que el último (`step > lastStep`); al aceptar, guardar el paso usado *antes* de crear la sesión, en la misma escritura que invalida el desafío. Rejugado del mismo código → rechazado aunque esté en ventana y aunque el reloj esté en el mismo paso.
- La persistencia debe sobrevivir reinicios: **memoria no vale** para `lastStep` (un restart del proceso interim borra el registro y reabre la ventana). Va a la BD (con la atomicidad que haya, §6), no al mapa de rate-limit.
- Concurrencia: dos `verify` con el mismo código en paralelo deben producir **un solo** éxito. Con JSON+read-modify-write sin lock (`db.ts:42-60`) hay carrera real: escribir-then-create-session debe ir bajo el mismo cerrojo/serialización que el resto de escrituras, o el test de doble-submit simultáneo fallará (check B-TOTP-04).
- El código de **recuperación** (si se ofrecen, §3.6) es de un solo uso por construcción (hash almacenado, se borra al usarse), con el mismo contador de intentos.
- Declarar el límite: esto no detiene un relay de phishing *en vivo* (atacante y víctima en la misma ventana, primer uso gana). Mitigación real = passkeys/WebAuthn (fuera de alcance 7b, anotar como deuda); mientras tanto, sesiones cortas por defecto para roles sensibles ayuda a acotar el robo.

### 3.5 7B-05 · Media-Alta — Ventana ±1 paso: coste cuantificado

RFC 6238 permite aceptar pasos vecinos por desfase de reloj. Con ±1:

- Un código capturado en el instante *t* puede ser válido entre ~30 s y ~90 s según su posición dentro del paso (si es el paso actual al inicio de su ventana, dura hasta que t+1 sale de ±1: hasta 89 s).
- La probabilidad de acierto de un intento aleatorio pasa de 10⁻⁶ a 3·10⁻⁶ (3 códigos válidos de 1 000 000). Irrelevante *solo si* hay límite duro de intentos (§4); sin él, es 3× gratis para el atacante.
- Condiciones: aceptar **como máximo ±1** (prohibido ±2 "por comodidad": serían 5 códigos y hasta ~150 s); registrar qué paso concreto se aceptó (para el consumo monótono de §3.4, un código de t-1 aceptado bloquea también t-1 y anteriores, pero **no** debe bloquear un código legítimo posterior de t); sincronizar el reloj del servidor (NTP) y documentar que el desfase típico de móvil/servidor en RD no necesita más.
- No aceptar pasos futuros lejanos "por si el móvil va adelantado": el ±1 ya cubre adelanto de un paso; más allá es el usuario con el reloj mal puesto, y la salida es corregirlo, no ampliar la ventana.
- Test obligatorio con vectores: código de t-2 y t+2 rechazados; t-1/t/t+1 aceptados la primera vez y rechazados al rejugars (§8).

### 3.6 Enrolamiento, recuperación y ciclo de vida (donde suelen romperse los TOTP "correctos")

- **Enrolar exige contraseña recién verificada** (sesión completa reciente o re-autenticación en el flujo) y, si ya había un secreto, **el código del secreto viejo** (o recuperación). Sin esto, quien robe una sesión abierta enrola *su* authenticator y se perpetúa aunque cambie la contraseña — exactamente el atacante que MFA+revocación debían echar (§6).
- El secreto se activa solo tras **verificar un código correcto contra él** (no enrolar-y-quedar-a-mitad con secreto a medias); hasta verificar, no sirve para login ni se marca `mfaEnrolled=true`.
- **Códigos de recuperación** (recomendados para no bloquear a `SUPERADMIN` fuera de su móvil): ≥8 códigos de ≥128 bits de entropía, mostrados **una sola vez**, almacenados hasheados (scrypt como contraseñas) por código, un solo uso, regenerarlos invalida los anteriores, su uso bumpa versión de sesión y genera alerta/auditoría. Si 7b no los incluye, documentarlo como decisión: sin recuperación, un móvil perdido = rescate manual por SUPERADMIN con verificación de identidad fuera de banda — peor riesgo que los códigos. No dejar un "reset por email" como recuperación de MFA sin equivalencia de seguridad (email comprometido = MFA comprometido).
- **Cambiar/deshabilitar MFA** exige sesión + contraseña + código actual (o recuperación). Nunca desde la cookie pendiente.
- **Obligatoriedad por rol**: mínimo `SUPERADMIN` y `ADMINISTRADOR` (equivalente a `PLATFORM_ADMIN`/`ORG_OWNER` de `ARCHITECTURE.md:115`) antes de tocar datos reales; el resto puede ser opcional con aviso, pero el *código* debe soportar enrolado/no-enrolado sin ramas que filtren (§3.3). Plataforma sin MFA = compromiso total entre tenants (R-07 de Fase 7).
- Al enrolar/deshabilitar/rotar secreto: auditoría (§7) sin el secreto/código, y bump de versión de sesión de las *demás* sesiones si hay sospecha (al menos en rotación por compromiso).

### 3.7 Correctitud RFC 6238 (puro `crypto`, sin librería)

La tentación del "TOTP a mano" es equivocarse en silencio (acepta todo o acepta de más). Exigible:

- HMAC-SHA1 (estándar de compatibilidad RFC 6238; SHA-256/512 solo si todos los authenticators lo negocian — no asumirlo), mensaje = contador de 8 bytes big-endian, *dynamic truncation* RFC 4226, módulo 10⁶, **6 dígitos como string con ceros a la izquierda** (`"004207"` ≠ `4207`; comparar como strings, nunca como enteros, y rechazar entrada que no sea `^\d{6}$` tras quitar espacios — sin aceptar `123456\n` ni Unicode lookalikes).
- Comparación con `crypto.timingSafeEqual` sobre buffers de igual longitud (rechazar antes si la longitud difiere, sin filtrar cuál falló).
- `step = floor(epochMs/30000)` del **reloj del servidor**; el tiempo debe ser inyectable solo en tests, no por parámetro del cliente (un `timestamp` del body = aceptar códigos de cualquier época = MFA anulado).
- Vectores de test RFC 6238 apéndice B (SHA-1, secreto ASCII `12345678901234567890`): p. ej. T=59 → `94287082` (8 dígitos; truncar a 6 = `287082`), T=1111111109 → `07081804`, etc. Incluir al menos 3 vectores y casos de borde de paso (30 000 ms exactos).
- El módulo debe ser puro y testeable sin red ni BD; la ruta pone consumo/intentos/auditoría (§3.2/3.4), no el cálculo.

## 4. Rate-limiting en memoria y derivación de IP tras proxy

### 4.1 7B-06 · Alta — `X-Forwarded-For` falsificable: política de confianza fail-closed

Si la app lee `x-forwarded-for` (o `x-real-ip`) tal cual, el cliente **manda su propia IP**: una petición por IP inventada = contador nuevo = límite inexistente. Además, cada IP inventada puede ser una clave nueva en el mapa en memoria (crecimiento sin cota = DoS de memoria, §4.3). Y a la inversa, un `XFF` gigante o con tipos raros no debe romper el handler.

Política exigible, en este orden:

1. **Declarar la topología**: ¿hay proxy de confianza delante (quién: nginx, Cloudflare, plataforma)? ¿La app es alcanzable directamente saltándose el proxy? Si el origen es alcanzable sin proxy, *ninguna* cabecera salva: hay que cerrar el origen (firewall/solo-proxy) o aceptar que la IP útil es la de socket cuando no hay proxy.
2. **Derivar la IP solo de fuentes confiables**:
   - Sin proxy declarado: ignorar `XFF`/`X-Real-IP` por completo; IP = `remoteAddress` del socket (en Next, lo que exponga el runtime; si el runtime no lo expone en route handlers, documentarlo y usar la cabecera que **inyecte la plataforma** solo si el origen no es alcanzable sin ella).
   - Con proxy declarado: caminar `XFF` **desde la derecha** saltando los saltos confiables conocidos (`TRUSTED_PROXY_HOPS` o lista/CIDR), y tomar el primer elemento no confiable como IP cliente. El primer elemento (el que "declara" el cliente original) es el falsificable: no usarlo salvo que sea también el salto confiable inmediato. Cabeceras de CDN (`cf-connecting-ip`) solo si se está detrás de *ese* CDN **y** el origen rechaza conexiones directas.
   - Todo ello tras configuración explícita (`TRUST_PROXY=…`); **sin configuración en producción = no confiar en ninguna cabecera** (y log de aviso al arrancar). En `localhost`/dev sin proxy, la IP de loopback es la clave y basta.
3. **Validar y canonicalizar**: parseo estricto de IP (v4/v6), límite de longitud de la cabecera (p. ej. 10 entradas / 512 B), descarte de entradas no-IP (no usarlas como clave), IPv6: bucket por `/64` para el límite por IP (rotar direcciones dentro del /64 es gratis en IPv6), IPv4-mapped normalizado. Claves del mapa = hash truncado de la IP canonicalizada cuando se persista/loguee (la IP es dato personal — Ley 172-13: minimización y retención corta).
4. **La clave de login/MFA nunca es solo la IP** (§4.2): aunque la IP se derive bien, el límite debe atar a la cuenta.

Test de aceptación decisivo (B-RL-02): detrás del proxy de prueba, mandar `X-Forwarded-For` rotando valores falsos y comprobar que el contador **no** se reinicia (la IP derivada es la del socket/proxy confiable).

### 4.2 Claves compuestas y presupuestos (qué limitar, cuánto, y qué pasa al exceder)

| Acción | Clave(s) | Presupuesto orientativo exigible* | Al exceder |
|---|---|---|---|
| Login (contraseña mala) | cuenta normalizada **y** IP | 5 fallos / 15 min por cuenta; y por IP (p. ej. 20 / 15 min) — el que salte primero | 429 + `Retry-After`; backoff progresivo; **no** bloqueo permanente de cuenta (DoS al usuario legítimo: el atacante quema los 5 intentos de la víctima). Bloqueo temporal ≠ baneo. |
| Verificar TOTP | desafío/`userId` **y** cuenta **y** IP | 5 por desafío (§3.2) y p. ej. 10 / 15 min por cuenta | Desafío destruido; cuenta en espera; auditoría de seguridad |
| Enrolar/rotar TOTP, códigos de recuperación | cuenta con sesión | 5 / hora orientativo | 429; exige re-autenticación tras espera |
| Informe por código / PDF | IP (+ código) | p. ej. 30/min por IP orientativo | 429 genérico sin confirmar existencia del código |
| `/api/evaluate`, documentos | IP (+ sesión si hay) | documentado por endpoint | 429/413 según caso |

\* Son presupuestos **mínimos de partida para firmar en el contrato de la ruta** (0.3 de QA Fase 7), no verdades universales: el implementador fija los suyos, los documenta y los testea en sus bordes (intento N-1 pasa, N bloquea, tras ventana vuelve a pasar). Lo inaceptable es "sin límite" o "límite solo en UI".

Principios:

- **Contar antes de pagar el coste**: en login, consultar el contador *antes* de `scryptSync` (§2); un 429 no debe costar un scrypt. Y el 401 de contraseña mala y el 429 deben ser indistinguibles en lo que revelan sobre la cuenta (el 429 por *cuenta* sí confirma que la cuenta existe para quien ya la golpea — aceptable solo tras varios fallos y con contraseña ya ensayada; el 429 por IP no confirma nada).
- **Éxito ≠ perdón total**: reiniciar solo el contador de la clave que acertó; no borrar contadores de otras claves (evita que un login válido propio resetee el presupuesto de fuerza bruta contra otra cuenta desde la misma IP).
- **Ventana deslizante simple** (fixed window con `resetAt`) basta en memoria si está testeada; no hace falta token-bucket heroico para el perfil interim. Lo que no basta es memoria por instancia sin declarar (§4.3).
- Respuestas 429 sin stack, sin `exp` interno, con `Retry-After` en segundos; auditoría del evento de limitación (hash de IP/cuenta, nunca contraseña/código).

### 4.3 Límites del "en memoria" (declararlos, no descubrirlos en producción)

- **Se reinicia al reiniciar el proceso**: un crash/restart (o un deploy) regala presupuesto nuevo. Aceptable en perfil minimal *si se declara*; en producción multi-instancia es insuficiente: dos réplicas = doble presupuesto, y el mapa no se comparte. Ruta de salida anotada: contador compartido (BD/Redis) cuando haya >1 instancia — no bloquear 7b por ello, pero sí **prohibir presentar el rate-limit en memoria como control de producción** en `SECURITY.md` sin la salvedad.
- **Crecimiento sin cota**: entradas con TTL de expiración y barrido perezoso/periódico, tope de entradas (p. ej. expulsar las más antiguas); claves solo de IPs validadas y emails normalizados acotados en longitud. Sin esto, `XFF` falsificado + mapa = DoS de memoria en una tarde.
- **No mezclar planos**: el mapa de rate-limit es volátil por diseño; `totpLastStep`, versión de sesión y hash-chain **no** (§3.4, §6, §7). Confundirlos es perder replay/revocación en el primer reinicio.
- **Reloj**: usar tiempo monótono del proceso o `Date.now()` para ventanas (documentar; un salto de reloj atrás no debe resucitar presupuesto — detalle menor, pero gratis de anotar).

## 5. Cabeceras CSP / HSTS (y el elefante de Google Fonts)

### 5.1 7B-07 · Media-Alta — CSP compatible con Google Fonts sin abrir la puerta

Estado: `globals.css:1` importa `https://fonts.googleapis.com/css2?…Fraunces…Manrope…`. En navegador eso es: **CSS** desde `fonts.googleapis.com` (`style-src`) que a su vez referencia **archivos de fuente** en `fonts.gstatic.com` (`font-src`). Una CSP `default-src 'self'` rompe ambas cosas en silencio (la página carga sin fuentes o con consola roja, según entorno).

Opciones, en orden de preferencia:

1. **Auto-alojar (recomendada)**: `next/font/google` descarga las fuentes en *build* y las sirve desde `'self'` (con preload y sin petición a Google en runtime). CSP queda `style-src 'self'`, `font-src 'self'`. Además elimina la fuga de IPs/UA de visitantes a Google (relevante Ley 172-13: transferencia a tercero sin necesidad) y el fallo si Google cae. Coste: verificar que el build en el despliegue puede descargar (o vendorizar los `.woff2`). Si se elige esta vía, quitar el `@import` de `globals.css:1` — dejarlo "por si acaso" reintroduce el origen externo.
2. **Permitir los dos orígenes exactos** si se mantiene el `@import`:
   ```
   style-src 'self' https://fonts.googleapis.com;
   font-src 'self' https://fonts.gstatic.com;
   ```
   Nunca `https:` comodín, nunca esos orígenes en `script-src` (una CSS de Google no es script; si algún día un gadget quiere cargar JS de un CDN, es otra decisión con nonce, no un hueco en esta CSP).

Directivas mínimas exigibles en producción (páginas y, donde aplique, API/descargas):

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';            <!-- sin 'unsafe-inline' ni 'unsafe-eval' en prod; ver abajo -->
  style-src 'self' [https://fonts.googleapis.com si opción 2];
  font-src 'self' [https://fonts.gstatic.com si opción 2];
  img-src 'self' data:;         <!-- solo si hay imágenes data: de verdad; si no, 'self' -->
  connect-src 'self';
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
  worker-src 'self';
```
Ajustes honestos:

- **Next.js en desarrollo** usa `eval`/inline para HMR/React Refresh: en `NODE_ENV=development` la CSP puede ser laxa o solo-Report-Only; en **producción** el build sirve JS externo de `'self'` y no necesita `unsafe-eval`. Si algún inline script de Next (datos RSC) exige `'unsafe-inline'`, la salida es nonce por request (middleware) o `strict-dynamic` bien entendido — **no** colar `'unsafe-inline'` en `script-src` y seguir llamándola CSP. Verificar con el build real, no con el de dev.
- `style-src 'unsafe-inline'` puede ser necesario si quedan estilos inline de React/Next en prod; preferir moverlos a clases. Si se concede, que sea consciente, solo en `style-src` (nunca en `script-src`) y anotado como deuda con fecha de revisión.
- **Rollout**: primero `Content-Security-Policy-Report-Only` una iteración en staging (y revisar reportes), luego enforce. Saltar directo a enforce el día del deploy = página en blanco descubierta por usuarios.
- `frame-ancestors 'none'` + `X-Frame-Options: DENY` (respaldo para clientes viejos): el panel con datos no se inserta en iframes ajenos (clickjacking, §6 incluido).
- Complementos en todas las respuestas (o al menos HTML/API con sesión): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` (la ruta de informe por código no debe filtrar el código por `Referer` a terceros — R-04 de Fase 7), `Permissions-Policy` mínima (`camera=(), microphone=(), geolocation=()` salvo necesidad), `Cache-Control: no-store` en respuestas con datos financieros/sesión y en descargas PDF (§7).

### 5.2 HSTS: solo donde tiene sentido, con la decisión escrita

- `Strict-Transport-Security: max-age=31536000; includeSubDomains` en **producción HTTPS**. Sin `preload` por defecto: preload es irreversible a corto plazo y exige que *todos* los subdominios sean HTTPS para siempre — decisión aparte, no un flag de plantilla.
- En `http://localhost` de dev **no** enviar HSTS (los navegadores lo ignoran sobre HTTP, pero enviarlo en artefactos de prueba contamina tests y puede colarse a staging HTTP). HSTS vive en el borde HTTPS (proxy/plataforma) o en Next solo cuando `NODE_ENV=production` **y** la app se sirve por HTTPS; si hay proxy TLS que termina la conexión, documentar quién pone la cabecera para no ponerla dos veces ni creerse que está y no está.
- HSTS no sustituye la redirección HTTP→HTTPS en el borde; sin redirect, el primer HTTP sigue siendo interceptable aunque la cabecera exista después.
- Aceptación: `curl -I https://…` muestra las cabeceras en `/`, `/panel`, una `/api/*` y la descarga PDF; `curl -I http://localhost:3000` en dev no rompe por HSTS.

### 5.3 Dónde se aplican (y dónde se suelen olvidar)

- En `next.config.mjs` (`headers()`) cubre rutas de la app; el **middleware** cubre el resto. Elegir un único punto que cubra páginas + API + estáticos propios, y testearlo: es clásico que CSP/HSTS queden en HTML pero falten en `/api/auth/*` (donde precisamente hay sesión) o en la respuesta PDF.
- La API JSON no necesita CSP para funcionar, pero enviarla no cuesta y evita sniffing de respuestas con `nosniff`. La descarga PDF: `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, y CSP `default-src 'none'; sandbox` en esa respuesta si el navegador la renderiza inline en algún flujo (preferir descarga, ver §7).

## 6. Revocación de sesiones por versión y logout

### 6.1 7B-08 · Alta — La versión sin reconsulta en BD es decoración; con reconsulta, semántica a decidir

Hoy el token es autocontenido (`auth.ts:67-88`): rol/org del payload se creen durante 7 días. La versión 7b ("`sessionVersion`/`tokenVersion` en el payload, comparado contra el del usuario en BD") solo funciona si:

1. `verifySessionToken` (o su sucesor en la capa de rutas) **relee al usuario activo en cada request** (o al menos al inicio de cada request autenticado): existe, no está deshabilitado, membresía/org vigentes, y `payload.ver === user.sessionVersion`. Si la versión coincide pero el rol se rebajó sin bump, el payload viejo seguiría mandando: el bump debe ocurrir en **toda** mutación de privilegio (rol, org, baja, cambio de contraseña, enrolar/deshabilitar/rotar MFA, recuperación usada) — o, más robusto, derivar rol/org **de la BD** y usar el payload solo como transporte de identidad+versión+exp. Preferido: lo segundo; el payload deja de ser fuente de verdad.
2. `exp` sigue existiendo como techo (versión no sustituye caducidad): mantener TTL razonable (revisar los 7 días actuales `auth.ts:38` para roles sensibles; y añadir **idle timeout** si el perfil lo permite, anotado como decisión).
3. **Semántica de logout a decidir y documentar** (no ambas a la vez en silencio):
   - *Versión global por usuario*: logout en un dispositivo bumpa versión → **todas** las sesiones del usuario mueren (en todos sus dispositivos). Seguro ante robo, sorpresivo en uso real (cerrar en el móvil echa de la oficina). Es la semántica natural de "versión por usuario" y la que el enunciado 7b sugiere.
   - *Sesión por dispositivo* (`jti` + fila/token hasheado por sesión, ADR-003 `ARCHITECTURE.md:114`): logout revoca solo la suya; "cerrar todas" = bump global pontual. Más trabajo (BD de sesiones), mejor seguridad/UX y es el diseño declarado en arquitectura.
   Cualquiera de las dos es defendible en el perfil interim; lo indefendible es logout que **no** invalida la propia sesión en servidor (estado actual) o una versión que se comprueba solo al login. Si se adopta versión global, el copy de logout debe decirlo ("se cerrarán tus sesiones en otros dispositivos") para que QA no lo marque como bug al revés.
4. **Atomicidad del bump**: bumping = leer usuario, `version++`, escribir BD. Con el JSON sin lock (`db.ts:42-60`, escrituras read-modify-write de todo el fichero) dos bumps concurrentes pueden pisarse y resucitar la versión anterior (la sesión robada vuelve a valer). Exigible: serializar escrituras (cola/cerrojo en proceso) para las operaciones de auth, o al menos test de concurrencia logout+login que demuestre que la versión nunca retrocede. En el perfil interim un solo proceso con una cola de escritura basta; documentar que multi-instancia exige BD transaccional (PostgreSQL, `SECURITY.md:26`).
5. **Logout bien hecho** (`logout/route.ts` hoy: sin `Secure`, sin verificar nada):
   - Verificar la sesión presentada (si es válida, bump/revoca; si no, limpiar cookie igual e idempotente 200 — un logout sin sesión no debe dar 500 ni filtrar si el token era "de otro").
   - Limpiar la cookie con **exactamente los mismos atributos** con que se creó (`Path=/`, `SameSite=Lax`, `HttpOnly`, `Secure` en prod, mismo nombre y prefijo si se adopta `__Host-`): si no, el navegador conserva la cookie `Secure` y el "logout" es visual.
   - CSRF en logout: un logout forzado cross-site es nuisance/DoS menor, pero con cookie-based auth el POST de logout debería exigir el mismo Origin/token que el resto de mutaciones (Fase 7 R-03 sigue abierto); al menos validar `Origin`/`Sec-Fetch-Site` en mutaciones (check de §8).
   - Tras logout, la cookie vieja (copiada por un "atacante" de prueba) → 401 en todo (el test AUTH-07/SES-07 de `QA_CHECKLIST_FASE7.md`, ahora ejecutable de verdad contra servidor).
6. **Rotación** al login (incl. tras MFA) y tras cambio de privilegio: la cookie pre-login y la pendiente mueren; no se reusa `jti`/secreto entre sesión y desafío MFA (§3.2).
7. **Comparaciones y formato**: mantener HMAC con comparación en tiempo constante sobre **bytes decodificados** (hoy compara strings `base64url` en `auth.ts:78-80`: funcional, pero unificar criterio); rechazar payloads sin `ver`/`exp`/`user.id` → 401 genérico; nunca devolverle al cliente el porqué (firma vs versión vs exp) en el body.

## 7. Auditoría hash-chain y PDF con `pdf-lib`

### 7.1 7B-09 · Media-Alta — Hash-chain: qué prueba y qué no, y cómo no bifurcarla

Diseño mínimo creíble (sobre `ARCHITECTURE.md:141-144`):

- Por organización (o cadena global con `orgId` en el evento si el perfil interim aún no separa almacenes; preferido por org para poder verificar/ceder sin mezclar tenants): `hash = HMAC-SHA256(claveCadena, prevHash ‖ canonical(evento))`.
- `evento` canónico = JSON con claves ordenadas y campos fijos: `seq`, `orgId`, `actorUserId`, `action`, `entityType/entityId`, `at` (UTC ISO), `result` (ok/denegado), diff redactado cuando aplique. **Nunca** en el evento: contraseñas, códigos TOTP presentados, secretos TOTP/recuperación, tokens, contenido de documentos, PII bruta innecesaria (emails completos como actor: usar `actorUserId`; si hay que guardar email para forense, hasheado). IP: solo hash truncado con clave o últimos octetos — la auditoría también es dato personal.
- **Clave de cadena fuera de la BD** (env/KMS, distinta de sesión y de MFA): sin ella, quien edita la BD recalcula la cadena y "verifica" perfecta. Con ella, editar un evento pasado rompe la verificación salvo que también tenga la clave. Es *tamper-evident*, no *tamper-proof* — decirlo así en `SECURITY.md`.
- **Serialización**: `seq` y `prevHash` se asignan bajo el mismo cerrojo de escritura (§6.1.4); dos procesos/peticiones concurrentes no pueden tomar el mismo `prevHash` (bifurcación = cadena inútil aunque cada rama "cuadre"). Test de concurrencia con eventos paralelos y verificación posterior.
- **Verificación**: función standalone (script/test) que recorre la cadena por org y falla ante hueco de `seq`, `prev_hash` roto o firma inválida; ejecutarla en tests y dejar el comando documentado para el rol auditor. Anclaje periódico recomendado: exportar `headHash+seq+timestamp` fuera del servidor (fichero firmado/otro sistema) para detectar reescritura completa posterior.
- **Eventos mínimos 7b**: login ok/fallo, desafío MFA creado/ok/fallo/replay-rechazado, enrolar/rotar/deshabilitar MFA, recuperación usada, logout, bump de versión (causa), cambio de rol/org/baja, rate-limit disparado, PDF generado/descargado (con expediente, sin contenido), y los de dominio existentes (CRUD/estado/documentos). Denegaciones cross-tenant también (con `result=denied` y sin confirmar existencia al cliente).
- La cadena vive con la misma atomicidad que el resto: en el interim, mismo fichero atómico tras lock único; una escritura parcial no deja evento "a medias" verificado como bueno. Y el seed corrupto de `db.ts:48-52` (§2) es aquí crítico: ante parseo malo, **fallar en voz alta y no sembrar**, o la "cadena" renace con cuentas semilla conocidas (ya señalado en Fase 7; 7b no debe perpetuarlo en silencio).

### 7.2 7B-10 · Media — PDF con `pdf-lib`: el informe es un artefacto con PII, no un `print` bonito

- **Fuente autoritativa**: el PDF se genera desde el snapshot del servidor (recalculado/persistido), jamás desde campos que mande el cliente en la petición de generación (misma regla que `/api/evaluate`: si el cliente puede fijar cifras, puede fabricarse el PDF "oficial" — V-07/R-05 de Fase 7). Incluir: disclaimer exacto de precalificación (sin "aprobado/preaprobado/oferta"), fecha/hora UTC, `engineVersion`, código/versión del informe, fuentes FX con traza si aplica.
- **Inyección de contenido**: `pdf-lib` dibuja texto como texto (no interpreta HTML), pero los campos del expediente (nombre, empleador, notas libres) deben **longitud-caparse y sanitizarse de controles** (saltos, caracteres de control, secuencias que rompan el layout) antes de dibujar; textos enormes = PDF de cientos de MB = DoS de CPU/memoria al generar (síncrono en el proceso web interim). Sin fuentes externas cargadas desde la petición, sin imágenes remotas (`images.remotePatterns: []` se mantiene; no embeber URLs del usuario).
- **Metadatos**: no fijar `Author`/`Subject` con emails o notas del titular más allá de lo necesario; nombre de fichero de descarga sin PII (código del expediente, no nombre de la persona) y con `Content-Disposition` construido solo con valores saneados (sin CRLF inyectable: cualquier string de usuario en una cabecera es inyección de cabecera).
- **Acceso y ciclo**: generar/descargar exige sesión + permiso sobre el expediente (mismo org/titular; cross-tenant → 404, §6 QA INF-04), queda en auditoría (§7.1), `Cache-Control: private, no-store`, y el PDF **no** se persiste en ruta pública ni se sirve por URL predecible (si se cachea en disco: storage privado, nombre UUID, TTL y borrado — o generar al vuelo sin persistir, preferido en interim).
- **Abuso**: generación repetida = CPU gratis; entra en rate-limit (§4.2) y en límite de tamaño de entrada. Un PDF con JavaScript/acciones embebidas no debe poder producirse desde datos de usuario: `pdf-lib` no añade JS por sí solo; no añadir APIs de anotaciones/acciones alimentadas por input.
- Dependencia: fijar `pdf-lib` a versión concreta, `npm audit` limpio de críticos/altos sin plan, y que el build no arrastre la librería al bundle cliente si solo se usa en servidor (importarla solo en rutas servidor; verificar que no acaba en JS de `/panel`).

## 8. Checklist concreto de aceptación (gate de Fase 7b)

Marcar `P/F/N-A` con evidencia (commit/build, comando, respuesta redactada). **Cualquier P0 en F = Fase 7b no terminada**, aunque el resto pase. Repetir negativos clave vía `curl` sin UI (la UI no es la barrera).

### P0 — Bloqueantes

- [ ] **B-MFA-01 (7B-01):** Secreto TOTP almacenado cifrado AEAD con clave dedicada ≠ `SESSION_SECRET`, nonce único por registro, AAD=userId, formato versionado con `kid`; arranque en producción **falla cerrado** sin clave MFA válida o con placeholder. Test: volcar la BD de prueba y comprobar que no aparece ningún secreto utilizable (ni en claro ni reutilizable trasplantado a otro usuario).
- [ ] **B-MFA-02 (7B-01/§2):** `publicUser()` filtra por **allowlist**; test recursivo sobre login, `/me`, enrolamiento y verify: cero claves `totp*|mfa*Secret|recovery*` y cero valores Base32 del secreto en respuestas/logs de prueba.
- [ ] **B-MFA-03 (7B-02):** Con cookie pendiente (o sin completar TOTP), todo endpoint de datos y `/me` → 401 sin datos; el token pendiente no viaja en body JSON (solo cookie `HttpOnly` separada); consumo único verificado (reusar el desafío tras éxito/fallo/expiración → 401).
- [ ] **B-MFA-04 (7B-02/04):** Intentos: el 6.º código erróneo por desafío lo destruye; pedirlogin nuevo no regala presupuesto global (contador por cuenta/IP de §4.2 salta). Tras 5 fallos TOTP, ni el código correcto del desafío muerto sirve.
- [ ] **B-TOTP-01 (7B-03 §3.7):** Vectores RFC 6238 (SHA-1) en verde, incluido paso exacto de 30 s y códigos con cero a la izquierda aceptados como string; entrada no-`^\d{6}$` rechazada sin 500.
- [ ] **B-TOTP-02 (7B-04):** Replay: mismo código dos veces seguidas → segunda rechazada (genérico), incluso tras reiniciar el proceso de prueba (`lastStep` persistido). Doble-submit simultáneo → un solo éxito.
- [ ] **B-TOTP-03 (7B-05):** Ventana: t-1/t/t+1 aceptados (1ª vez), t-2/t+2 rechazados; paso aceptado bloquea él y anteriores, no los posteriores legítimos.
- [ ] **B-ENUM-01 (7B-03):** Login: usuario inexistente vs. contraseña mala — mismo status/body y latencia del mismo orden (scrypt dummy; medición adjunta). Password mala nunca menciona MFA; error TOTP genérico entre inválido/expirado/rejugado.
- [ ] **B-RL-01 (7B-06 §4.1):** Topología y `TRUST_PROXY` documentados; sin proxy confiado se ignoran `XFF`/`X-Real-IP`; tras proxy, IP derivada caminando desde la derecha. Test con `XFF` rotando/falsificado: el contador **no** se resetea y no entra basura como clave.
- [ ] **B-RL-02 (§4.2):** Bordes de cada presupuesto fijado (N-1 pasa, N→429 con `Retry-After`, tras ventana vuelve a pasar), contador comprobado **antes** de scrypt; claves compuestas cuenta+IP en login/MFA (probar credential stuffing distribuido con IPs distintas contra una cuenta y desde una IP contra cuentas distintas).
- [ ] **B-SES-01 (7B-08):** Token de sesión capturado antes de logout → 401 tras logout (en servidor, no solo cookie limpia); cookie de logout con atributos idénticos a login (incl. `Secure` en prod). Doble logout y logout sin sesión idempotentes sin 500.
- [ ] **B-SES-02 (7B-08):** Bump por cambio de rol/org/baja/contraseña/MFA surte efecto al instante con la cookie vieja (401/403 según rol nuevo leído de BD, nunca del payload); test de concurrencia: la versión de BD **nunca retrocede** tras operaciones paralelas.
- [ ] **B-SES-03:** Semántica de logout (global vs por dispositivo) decidida por escrito y coincidente con el comportamiento probado; copy de UI acorde si es global.
- [ ] **B-CSP-01 (7B-07):** Headers en prod sobre `/`, `/panel`, `/api/auth/*`, una ruta de datos y la descarga PDF (evidencia `curl -I`): CSP sin `unsafe-inline`/`unsafe-eval` en `script-src` (o excepción nonce documentada), `object-src 'none'`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`; fuentes auto-alojadas **o** `style-src`/`font-src` con solo `fonts.googleapis.com`/`fonts.gstatic.com`, y el `@import` de `globals.css:1` retirado en el primer caso. Página usable sin errores CSP en consola (build de producción, no dev).
- [ ] **B-CSP-02 (§5.2):** HSTS solo en HTTPS de producción (`max-age≥31536000; includeSubDomains`, sin `preload` salvo decisión firmada), redirect HTTP→HTTPS en el borde documentado, dev en `localhost` sin romper.
- [ ] **B-AUD-01 (7B-09):** Cadena verificable con comando documentado; editar un evento pasado en la BD de prueba → verificación **falla**; concurrencia de eventos no bifurca `seq`/`prevHash`; clave de cadena fuera de la BD; eventos 7b presentes (MFA enrolar/verificar/replay, logout, bumps, 429, PDF) sin secretos/códigos/PII bruta.
- [ ] **B-PDF-01 (7B-10):** PDF solo desde snapshot servidor con disclaimer/engineVersion/fecha; cross-tenant y sin permiso → 404/403 sin fichero; descarga auditada, `no-store`, `attachment`, nombre sin PII ni CRLF; campos hostiles (10× longitud, controles, `<script>`) no rompen ni disparan el tamaño; `npm audit` sin críticos/altos nuevos por `pdf-lib`.

### P1 — Antes de piloto con datos reales

- [ ] **B-MFA-05 (§3.6):** Enrolamiento exige contraseña reciente (+ código viejo si rotaba); el secreto solo activa tras verificar un código; códigos de recuperación hasheados de un uso (o decisión firmada sin ellos + procedimiento break-glass fuera de banda); `SUPERADMIN`/`ADMINISTRADOR` con MFA obligatorio para acceder a datos.
- [ ] **B-RL-03 (§4.3):** Mapa en memoria con TTL, tope de entradas y claves validadas/sanitizadas (test: 10 000 `XFF`/emails inventados no disparan memoria ni claves); salvedad "en memoria = por instancia, se reinicia" escrita en `SECURITY.md` y ruta a contador compartido anotada.
- [ ] **B-SES-04:** CSRF en mutaciones con cookie (token u `Origin`/`Sec-Fetch-Site` verificados también en logout y en `verify` MFA si la cookie pendiente viaja sola); TTL de sesión revisado para roles sensibles e idle timeout decidido.
- [ ] **B-AUD-02:** Ancla periódica de `headHash` fuera del servidor y procedimiento de verificación para rol auditor; `db.ts` deja de sembrar ante parseo corrupto (falla en voz alta) o queda como riesgo P0 aceptado por escrito con backup probado.
- [ ] **B-GEN-01:** `npm test && npm run typecheck && npm run build` en verde en el commit exacto; tests nuevos de vectores TOTP, replay, ventana, proxy-IP, revocación y cadena incluidos en la suite (no solo manuales); `CHANGELOG.md` actualizado por el implementador (qué hizo, qué quedó, riesgos — regla de handoff).

> Fuera de alcance 7b pero no olvidados: passkeys/WebAuthn como sustituto phishing-resistente del TOTP, sesiones por dispositivo con revocación individual (ADR-003 completo), PostgreSQL con contador de rate-limit compartido y clave de cadena en KMS. Si 7b se despliega con el perfil interim, `SECURITY.md` debe decirlo en la misma línea que presume los controles.

---
*Fin de la revisión de diseño de Fase 7b — alcance limitado al estado en disco citado a 2026-12-18; no incluye pentest dinámico ni revisión de la implementación 7b cuando exista (re-verificar cada B-… contra código y respuestas reales al merge).*
