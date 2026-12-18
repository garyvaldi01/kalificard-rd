# QA_CHECKLIST_FASE7B.md — KalificaRD: MFA, revocación, rate-limit, cabeceras, auditoría hash-chain, consentimiento y PDF (Fase 7B)

> **Fecha:** 2026-12-18 · **Alcance:** SOLO casos ejecutables para el incremento Fase 7B que implementa otro agente. Esta checklist **no declara resultados**: cada caso se marca `P` / `F` / `N/A justificado` con evidencia redactada.
> **Relación con Fase 7:** complementa `QA_CHECKLIST_FASE7.md` (no la sustituye). Su §2 (legal Ley 172-13) sigue vigente; aquí se re-marca lo aplicable. Desviación conocida y aceptada solo para MVP: PDF por **código exacto sin sesión** (§7, PDF-04).
> **Fuentes:** `QA_CHECKLIST_FASE7.md` §2 y matriz de convenciones; `LEGAL_COMPLIANCE.md` (verificado 2026-12-18: Ley 172-13 arts. 5, 7–8, 30–31, 41–43, 75, 80); `SECURITY.md` pendientes 1, 4 y 5; código actual revisado al escribir esta checklist (ver §0.1).
> **Advertencia:** esto no es asesoría legal. Todo lo marcado **REQUIERE REVISIÓN JURÍDICA DOMINICANA** exige counsel dominicano habilitado antes de producción.

## 0. Cómo ejecutar

### 0.1 Foto previa (contrastar con la entrega; si el incremento no lo cubre, el caso es `F`, no se asume)

Al revisar el repo el 2026-12-18 constaba: MFA declarado «pendiente, no se simula» (`src/lib/server/auth.ts`); sesión stateless firmada HMAC y logout que solo limpia la cookie (`src/app/api/auth/logout/route.ts`) — un token viejo seguiría siendo criptográficamente válido si no se añade revocación server-side; login sin rate-limit (`src/app/api/auth/login/route.ts`); `next.config.mjs` sin `headers()`; auditoría como arreglo plano sin hash-chain (`audit: AuditEntry[]` en `src/lib/types.ts`); PDF generado en navegador con `window.print()` (`src/app/informe/page.tsx`), sin endpoint PDF server-side; consentimiento como booleanos `consentData`/`consentCredit` sin registro estructurado versión/fecha/canal. **Nada de esto se da por bueno ni por malo para 7B**: se verifica contra el incremento entregado.

### 0.2 Contrato a capturar del implementador ANTES del primer caso (si falta alguno = hallazgo previo; no improvisar URLs ni umbrales)

| # | Debe entregar | Valor entregado (rellenar) |
|---|---|---|
| C-1 | URLs/métodos MFA: setup/iniciar enrolamiento, enroll/confirmar, verificar en login, (desactivar/recuperar si existen) | |
| C-2 | Ventana TOTP y skew admitido (p. ej. 30 s ±1), longitud de código, nº máx. de intentos de código por desafío/login | |
| C-3 | Alcance del logout: ¿revoca solo la sesión actual o todas las sesiones del usuario? Mecanismo (denylist / sesión server-side / versión de token) y TTL | |
| C-4 | Rate-limit login: N intentos, ventana, clave (cuenta / IP / cuenta+IP), status al exceder (esperado 429), `Retry-After` sí/no, si éxito resetea contador | |
| C-5 | Lista mínima de cabeceras declaradas y valores exactos por tipo de respuesta (HTML, API, PDF, errores) | |
| C-6 | Auditoría hash-chain: algoritmo y serialización canónica (qué campos entran al hash), campo `prev_hash`/secuencia, comando o endpoint de verificación y su salida «OK» | |
| C-7 | Consentimiento: nombres exactos de campos en la API de creación de expediente, enums de canal y finalidad, `consent_text_version` vigente y hash del texto mostrado | |
| C-8 | PDF: URL/método exactos, auth (sesión y/o código exacto), status por clase (200/403/404), extractor de texto usado para verificar contenido (p. ej. `pdftotext`) | |

### 0.3 Fixtures obligatorios (entorno de prueba, solo datos ficticios)

| Fixture | Uso |
|---|---|
| `USER_MFA` | Usuario ficticio **con MFA ya enrolado** (rol AGENTE, org A), con su app TOTP de prueba |
| `USER_NO_MFA` | Usuario ficticio misma org **sin MFA enrolado** (regresión: no debe quedar bloqueado) |
| `USER_B` | Usuario de otra org B (sin permiso sobre expedientes de A) |
| `COMPRADOR_A2` | Comprador de A sin titularidad sobre `EXP_A1` |
| `EXP_A1` / `COD_A1` | Expediente ficticio de A con snapshot, creado vía API con consentimiento (§6) |
| Clientes separados | `jar1`, `jar2` (cookie jars / navegadores distintos) para todas las pruebas de sesión/replay |

### 0.4 Convenciones y comandos base

- Registrar por caso: ID, fecha/hora, ejecutor, commit/build, resultado y evidencia **redactada** (sin contraseñas, tokens completos, secretos TOTP, PII).
- Gate previo: `npm test`, `npm run typecheck` y `npm run build` verdes en el commit evaluado; sin esto, ningún caso se marca `P` de cierre de fase.
- Cliente API directo siempre (`curl.exe` en Windows), además de UI cuando aplique: la UI no es la barrera.
- Patrón sesión: `curl.exe -s -i -c jar1 -b jar1 -X POST <BASE>/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"...\",\"password\":\"...\"}"`. Endpoints nuevos = los de C-1…C-8, sin sustituir por URLs adivinadas.
- Repetir los casos de replay/revocación una segunda vez con cliente limpio y jar nuevo.

---

## 1. MFA (MFA)

> Precondición general: `USER_MFA` con enrolamiento completado salvo en MFA-01…03. «Sin sesión completa» = ningún endpoint protegido responde datos (401 en `GET /api/auth/me` y `GET /api/expedientes`); un estado intermedio tipo `mfa_required`/challenge temporal **no** es sesión de acceso.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| MFA-01 | Setup/inicio de enrolamiento | 1) Con sesión válida de prueba desechable de `USER_NO_MFA`: llamar setup (C-1). 2) Sin confirmar nada, intentar login y un endpoint protegido. | Devuelve el material de enrolamiento **solo a esa sesión** (secreto/QR/`otpauth` una vez); la cuenta sigue **sin MFA activo** hasta confirmar: el login normal sigue funcionando y ningún dato queda a medias. Respuesta sin contraseña ni hash. |
| MFA-02 | Enroll con código bueno | 1) Setup. 2) Confirmar con el código TOTP **correcto** del enrolamiento. 3) Logout y login nuevo solo con contraseña. 4) Completar el código. | 2xx al confirmar; MFA activo persiste tras re-login (no «se olvida» al cerrar sesión); paso 3 **no** da acceso hasta completar MFA; paso 4 sí (200 + cookie de sesión). |
| MFA-03 | Enroll con código malo no activa | 1) Cuenta ficticia desechable sin MFA. 2) Setup. 3) Confirmar con código erróneo (000000 o código de otra cuenta). 4) Login solo con contraseña. | Confirmación rechazada (400/401/422 según C-1, genérico, sin filtrar cuál parte falló); la cuenta **no** queda con MFA activo: el login posterior sin código funciona; sin 500. Reintentar con el código bueno después sí activa (control positivo). |
| MFA-04 | Login con MFA: contraseña sola no basta | `USER_MFA`: login con contraseña correcta y **sin** código; inmediatamente llamar `GET /api/auth/me` y `GET /api/expedientes` con cualquier cookie recibida. | No hay sesión de acceso: 401 en protegidos; como máximo un desafío MFA temporal y corto. Cero datos del panel/expedientes. |
| MFA-05 | Login con código bueno completa | Repetir MFA-04 y enviar el código correcto en el paso MFA (C-1) dentro de ventana. | 200 con cookie de sesión (`HttpOnly`, `SameSite=Lax`, `Secure` fuera de loopback); `me` devuelve al usuario correcto; protegidos responden solo su org. |
| MFA-06 | Login con código malo | `USER_MFA`: contraseña correcta + código erróneo, código vacío, código con letras/espacios y código de 5 dígitos. Tras cada intento, probar un protegido. | Ningún intento crea sesión (401 en protegidos); error genérico indistinguible de «código incorrecto» vs. «expirado» si C-2 no declara lo contrario; sin 500; los intentos no abren sesión «a medias» reutilizable. |
| MFA-07 | **Replay**: mismo código dos veces | 1) `USER_MFA`: login completo con un código válido (MFA-05). 2) Logout. 3) Login nuevo y reenviar **exactamente el mismo código** (misma ventana) en el paso MFA. 4) Repetir también el reenvío inmediato del código ya aceptado sobre el mismo desafío si la API lo permite. | El código ya usado/inutilizado es rechazado aunque siga «en ventana» (control por uso/timestep consumido); un código **nuevo** de la ventana siguiente sí funciona (control positivo). Si el mismo código se acepta dos veces = **F** bloqueante. |
| MFA-08 | **Código expirado** | 1) Generar un código, esperar a que salga de la ventana admitida según C-2 (o usar un código de una ventana anterior en la app de prueba). 2) Login `USER_MFA` con ese código viejo. 3) Confirmar con el código vigente. | El expirado es rechazado (401 genérico, sin sesión); el vigente completa el login. Nunca «aceptar el último código conocido». |
| MFA-09 | Usuario **sin MFA no bloqueado** (regresión) | `USER_NO_MFA`: login solo con contraseña (sin paso TOTP), luego `me` y un protegido. Repetir con la cuenta semilla de desarrollo si el entorno la conserva. | Login y acceso normales, sin exigir enrolamiento ni bloquearlo; no aparece desafío MFA para cuentas sin enrolar. (Si la política exigiera enrolamiento obligatorio por rol, debe constar en C-1/C-2 antes de ejecutar; sin esa nota, exigirlo = `F`.) |
| MFA-10 | Setup/enroll ajeno o sin sesión | 1) Sin cookie: llamar setup y enroll. 2) Con sesión de `USER_NO_MFA`(A): intentar enrolar/confirmar para otra cuenta (id/email ajeno en body si la API lo acepta). | 401 sin sesión; con sesión ajena: 403/404 sin activar nada en la otra cuenta; el propietario legítimo puede enrolar después (control positivo). El secreto de un usuario nunca se entrega a otro. |
| MFA-11 | Secreto TOTP no expuesto tras enrolar | Tras MFA-02: revisar respuestas de login/`me`/listados, HTML y logs observables del entorno de prueba. | El secreto semilla/`otpauth` **no** reaparece en ninguna respuesta posterior ni en logs; enmascarado/ausente. Filtración = **F** bloqueante. |
| MFA-12 | Fuerza bruta de códigos | `USER_MFA`: enviar códigos malos repetidos superando el máximo de C-2 en un mismo login/desafío; luego intentar con el código bueno. | Al superar el máximo: desafío/login cortado según C-2 (rechazo/429/bloqueo temporal documentado), sin sesión; recuperado el acceso legítimo según política (no bloqueo permanente de la cuenta sin salida). |
| MFA-13 (condicional) | Códigos de recuperación, si existen | Si C-1 declara recovery codes de un solo uso: usar uno válido en login, reutilizarlo, y revisar que no se muestran de nuevo tras su emisión inicial. | Uno válido completa una vez; la reutilización se rechaza; no constan en logs; `N/A justificado` si el incremento no los emite. |

## 2. Revocación de sesión (REV)

> Corre `QA_CHECKLIST_FASE7.md` AUTH-07/SES-07/SES-10 con el mecanismo nuevo (ver §0.1: hoy el logout solo limpia la cookie). «Otra llamada» = replay de la cookie capturada desde un cliente/jar distinto, no solo el navegador que hizo logout.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| REV-01 | Logout invalida la sesión previa en otra llamada | 1) Login en `jar1`, capturar cookie `C1`; verificar `me` con `jar1` (200, control). 2) `POST /api/auth/logout` con `jar1`. 3) Desde **cliente limpio** (`jarX` nuevo, solo la cookie `C1` pegada a mano vía `-b "kc_session=C1"` o header equivalente): `GET /api/auth/me` y `GET /api/expedientes`. 4) Repetir paso 3 recargando el panel con la cookie vieja. | `me` y protegidos devuelven **401** en el cliente limpio (revocación server-side, no solo cookie borrada); el panel vuelve a login sin datos cacheados. Si `C1` sigue válida tras logout = **F** bloqueante. |
| REV-02 | Dos dispositivos: alcance declarado del logout | 1) Login misma cuenta en `jar1` y `jar2` (cookies `C1`,`C2` distintas). 2) Logout desde `jar1`. 3) Probar `C1` y `C2` en clientes limpios. | Coincide **exactamente** con C-3: si logout revoca solo la sesión actual → `C1`=401 y `C2`=200 (solo su org); si revoca todas → ambas 401. Sin C-3 escrita antes = hallazgo previo; cualquier comportamiento distinto = `F`. |
| REV-03 | Re-login no resucita el token revocado | Tras REV-01: nuevo login (cookie `C3`); volver a replayar `C1` en cliente limpio. | `C3` funciona (≠ `C1`, rotación) y `C1` sigue 401. El token nuevo no «reactiva» la lista de revocados. |
| REV-04 | Doble logout / logout sin sesión | `POST` logout sin cookie; dos veces seguidas con la misma sesión ya cerrada. | Respuesta idempotente sin 500 (200/401 documentado); no crea sesión nueva ni devuelve datos. |
| REV-05 | Clausura de la cookie de respuesta | Inspeccionar `Set-Cookie` de logout: valor vacío/`Max-Age=0` (o `Expires` pasado), mismo `Path`/`HttpOnly`/`SameSite` que al crear la sesión. | La cookie desaparece del cliente (jar limpio tras logout) **y además** REV-01 pasa por revocación server-side: borrar la cookie en el navegador nunca es la única defensa. |
| REV-06 | Token revocado en mutaciones | Con `C1` revocada (REV-01): intentar `POST /api/expedientes` y `PATCH` estado con `Origin` del host. | 401 y **sin cambio de estado** en el servidor (releer como usuario autorizado). Revocación aplica también a mutaciones, no solo a lecturas. |
| REV-07 (condicional) | Revocación por admin/deshabilitar cuenta, si el incremento la expone | Admin deshabilita cuenta ficticia con sesión abierta; replay de su cookie en cliente limpio; intento de login nuevo. | 401 inmediato en la sesión existente y login nuevo rechazado; `N/A justificado` si 7B no incluye esta acción (queda como deuda registrada, enlaza §2.1 Fase 7 AUTH-09). |

## 3. Rate-limit de login (RL)

> Umbral, ventana y clave salen de C-4. Parar en N+3: nunca hacer fuerza bruta abierta ni contra cuentas reales.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| RL-01 | 429 tras N intentos fallidos | Con cuenta ficticia `USER_NO_MFA`: repetir login con contraseña errónea (1…N+3) registrando status de cada respuesta. | Los intentos ≤N devuelven 401 genérico; al superar N, **429** (sin cookie de sesión, cuerpo genérico, `Retry-After` si C-4 lo declara). Sin 429 ni límite alguno = **F**. |
| RL-02 | Contraseña correcta durante el bloqueo | Inmediatamente tras RL-01, login con la contraseña **correcta** de la misma cuenta; luego esperar la ventana de C-4 y repetir. | Durante el bloqueo: 429 (o el rechazo documentado), sin sesión; tras la ventana: login correcto 200 (control positivo, la cuenta no queda bloqueada para siempre). |
| RL-03 | Clave del límite y no-bloqueo a terceros | Tras bloquear `USER_NO_MFA`: intentar login correcto de otro usuario ficticio (a) desde la misma IP de prueba y (b) —si C-4 distingue— variando el correo (mayúsculas/espacios). | Otro usuario legítimo **no** queda bloqueado permanentemente: o entra, o solo se bloquea según la clave declarada en C-4 (documentar el impacto NAT/IP compartida si la clave es solo IP). Variar casing del correo **no** evade el límite de la misma cuenta. |
| RL-04 | Reseteo con éxito (según contrato) | 1) N−1 fallos. 2) Login correcto. 3) N−1 fallos más y un 429-ésimo fallo. | Coincide con C-4: si el éxito resetea, el 429 llega recién tras N fallos **posteriores** al éxito; si no resetea, llega al N acumulado. Registrar el comportamiento observado; contradecir C-4 = `F`. |
| RL-05 | Sin enumeración en el 429/401 | Comparar respuestas (status, cuerpo, headers) para: correo inexistente, correo válido con clave mala, cuenta bloqueada. | Mismo mensaje genérico en 401; el 429 tampoco revela si la cuenta existe ni cuándo se desbloquea una cuenta ajena. |
| RL-06 | Rastro sin secretos | Revisar auditoría/logs observables tras RL-01…04. | Intentos y bloqueos constan sin contraseña ni token en texto; actor/IP/fecha-hora UTC según la política de logs (sin PII innecesaria). |
| RL-07 | Rate-limit no rompe el login normal | Login correcto de `USER_MFA` (con su código) y de `USER_NO_MFA` sin ráfaga previa, en uso normal. | Ambos entran a la primera (MFA-05/MFA-09); el límite no penaliza el uso legítimo a ritmo humano. |

## 4. Cabeceras de seguridad (HDR)

> Lista mínima a contrastar con C-5. Referencia `SECURITY.md` pendiente 4 (CSP/HSTS). Valores exactos se anotan en la evidencia; «presente pero vacía/`*`» no cuenta como presente.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| HDR-01 | Cabeceras en API | `curl.exe -s -i` a: `GET /api/auth/me` (401 y 200 con sesión), login 200, login 401, y un protegido 200. | En **todas**: `X-Content-Type-Options: nosniff` y `Cache-Control: no-store` (o `private, no-cache` documentado) en respuestas con datos/sesión; `Referrer-Policy` presente; sin `Server` con versión detallada si C-5 lo declara. |
| HDR-02 | Cabeceras en HTML (panel/informe/login) | `curl.exe -s -i <BASE>/panel` (y `/informe?exp=COD_A1`), con y sin sesión. | `Content-Security-Policy` presente y no permisiva (`default-src` restrictivo; sin `*`, sin `'unsafe-inline'`/`'unsafe-eval'` salvo excepción escrita en C-5); protección anti-encuadre (`X-Frame-Options: DENY/SAMEORIGIN` o `frame-ancestors` en CSP); `X-Content-Type-Options: nosniff`. Ausencia total = **F** vs. pendiente 4. |
| HDR-03 | Cabeceras en errores | Provocar 401/403/404/422/429 (RL-01, PDF-05) e inspeccionar headers. | Las cabeceras de seguridad aplican **también en errores** (nada de APIs cacheables en error); cuerpo genérico sin stack/SQL/rutas internas. |
| HDR-04 | HSTS solo en producción HTTPS | En despliegue HTTPS (si el entorno 7B lo incluye): petición a la raíz/login. En loopback HTTP local: anotar si aparece (no debe romper local). | `Strict-Transport-Security` con `max-age` razonable **solo** sobre HTTPS de producción; en local HTTP su ausencia no es `F`, pero su presencia forzando HTTPS en loopback queda anotada como hallazgo de entorno. Marcar `N/A justificado` si 7B aún no despliega HTTPS, citando `SECURITY.md`. |
| HDR-05 | Cabeceras del PDF | Descargar un PDF válido (PDF-01) y revisar headers. | `Content-Type: application/pdf`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Content-Disposition: attachment` (con nombre de fichero sin datos personales innecesarios; el código es aceptable) y CSP/`default-src 'none'` o `sandbox` si C-5 lo declara para descargas. |
| HDR-06 | Sin degradación tras la batería | Repetir HDR-01 tras ejecutar MFA/REV/RL: ¿alguna ruta nueva (MFA, PDF, verificación de auditoría) responde sin las cabeceras de C-5? | Las rutas nuevas cumplen la misma política; una ruta sin `nosniff`/`no-store`/`CSP` declarada = `F` en esa ruta (anotar URL exacta). |

## 5. Auditoría hash-chain (AUD)

> Precondición: C-6 entregado (algoritmo, serialización canónica, comando/endpoint de verificación). **Toda manipulación se hace sobre una copia** del registro/entorno de prueba — nunca sobre la auditoría de un entorno con datos reales, y la copia se restaura/desecha al terminar. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**: suficiencia probatoria y plazo de conservación de la cadena (Fase 7 §2.1/§2.3; Ley 172-13 arts. 41–42 deber de seguridad) — el QA verifica integridad técnica, no validez legal.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| AUD-01 | Cadena íntegra verifica OK | 1) Generar ≥3 eventos encadenados (p. ej. login, creación `EXP_A1`, cambio de estado o descarga PDF). 2) Ejecutar la verificación de C-6. 3) Inspeccionar secuencia. | Verificación OK: secuencia continua sin huecos ni duplicados, cada `hash` = H(previo + campos canónicos de C-6) recalculado, primer registro enlazado al génesis/'prev' declarado, timestamps UTC no decrecientes. Salida del verificador archivada como evidencia. |
| AUD-02 | **Detecta manipulación de contenido** | En la copia: alterar un campo (actor, acción o timestamp) de un registro **intermedio**; ejecutar el verificador. Repetir restaurando y alterando el último registro. | El verificador **falla** y señala ese registro/la rotura de enlace (no un OK en silencio); en el último registro también detecta si C-6 incluye ancla/checkpoint — si no puede detectarlo, se registra como limitación explícita (ver AUD-05), no como pase. |
| AUD-03 | Detecta borrado intermedio | En la copia: eliminar un registro del medio (conservando los hashes de los demás); verificar. | Falla: salto de secuencia o `prev_hash` huérfano en el registro siguiente. Verificar OK tras borrado = **F** bloqueante. |
| AUD-04 | Detecta reordenación / duplicación | En la copia: (a) intercambiar dos registros contiguos; (b) duplicar un registro; verificar tras cada cambio. | Ambas manipulaciones hacen fallar la verificación (orden/posición entran en la cadena según C-6). |
| AUD-05 | Truncado/inserción al final (alcance honesto) | En la copia: (a) quitar el último registro; (b) añadir un registro falso al final con hash calculado «a mano» sin la clave/procedimiento declarado. | (a) Se detecta **solo si** existe ancla externa/checkpoint en C-6; si no existe, se marca riesgo residual y queda **REQUIERE REVISIÓN JURÍDICA DOMINICANA**/arquitectura (sin ancla, cualquier cadena truncable por cola es indetectable por diseño — no declarar pase). (b) El registro insertado sin el procedimiento/clave de C-6 no verifica como válido. |
| AUD-06 | Solo-append por API | Intentar editar/borrar auditoría vía API/UI (PATCH/PUT/DELETE sobre la ruta de auditoría si existe; si no existe, constatar que no hay ruta) con sesión admin de prueba. | Sin endpoint de mutación (404/405) o rechazado 403; la cadena re-verifica OK después (AUD-01). Ningún rol de la app puede «limpiar» auditoría para ocultar un evento. |
| AUD-07 | Cobertura de eventos del incremento | Tras ejecutar §§1–4 y 6–7, consultar auditoría server-side como admin de la org y comprobar: login OK/fallido, logout/revocación, enroll/uso MFA, creación con consentimiento, cambio de estado, descarga PDF. | Cada acción ejercida tiene evento con actor/entidad/fecha-hora UTC y antes–después redactado cuando aplique (enlaza Fase 7 RBAC-07/NEG-09). Eventos denegados de seguridad constan sin romper la cadena. |
| AUD-08 | Sin secretos ni PII bruta en la cadena | Revisar los eventos de AUD-07 y los hashes: buscar contraseñas, tokens, secreto TOTP/códigos, documentos y datos financieros completos. | La cadena contiene metadatos (actor, acción, entidad, resultado), **no** secretos ni payload sensible; el hash no se calcula sobre secretos que luego queden en claro en el registro. |
| AUD-09 | Concurrencia sin bifurcación | En entorno de prueba: dos creaciones/cambios simultáneos (dos clientes) y verificar la cadena. | Secuencia única y continua, sin dos registros con el mismo `prev_hash`/posición; verificación OK. Fork silencioso = `F`. (Si el almacenamiento 7B es de un solo proceso, anotarlo como limitación de entorno, no como pase de concurrencia real.) |
| AUD-10 | Cadena sobrevive a la batería negativa | Re-ejecutar el verificador (AUD-01) tras §§1–4, 6–7 completos, incluidos intentos denegados (403/429/401). | Sigue OK; los intentos denegados no insertan registros corruptos ni rompen enlaces. Cualquier desvío se aísla al registro exacto en la evidencia. |

## 6. Registro de consentimiento en expediente creado vía API (CON)

> Base legal: Ley 172-13 art. 5 (información previa y consentimiento libre, expreso, destacado, no embebido; finalidad; minimización) — ver `LEGAL_COMPLIANCE.md` filas arts. 5 y 5.3-5.4 y Fase 7 §2.1. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** en: texto final y validez del mecanismo, suficiencia de los campos como evidencia, granularidad por finalidad y alcance de la revocación. El QA verifica que lo **diseñado** queda persistido tal cual; no valida el texto.

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| CON-01 | Versión + fecha + canal guardados (camel camino feliz) | 1) Capturar hora del servidor antes (UTC). 2) `POST /api/expedientes` vía API (cliente limpio o sesión de prueba) con expediente ficticio válido y consentimiento(s) otorgados, canal `api`/el declarado en C-7. 3) Releer el expediente (`GET` autorizado) y, en el entorno de prueba, el registro persistido. | 201. Persisten y coinciden en respuesta, relectura y persistencia: **`consent_text_version` = la vigente de C-7** (no vacía/null), **fecha/hora de otorgamiento del servidor** dentro del intervalo antes→después de la llamada (ISO con zona, UTC), **canal** = el real de la llamada (enum de C-7), finalidad(es) otorgadas y enlace a org/expediente/titular. Evento de auditoría de creación/consentimiento presente (AUD-07). |
| CON-02 | Sin consentimiento no se crea | Repetir el POST omitiendo el consentimiento y con `consentData=false` (y equivalente en los campos de C-7). Listar después como usuario autorizado. | 422 (en el contrato actual) con mensaje accionable; **no se persiste** expediente ni registro de consentimiento fingido; el conteo de la org no cambia. |
| CON-03 | Versión manipulada por el cliente | Enviar versión inexistente, vacía, futura y una anterior a la vigente; relecturas tras cada intento. | Rechazado (400/422) **o** el servidor impone la versión vigente ignorando la del cliente — en ambos casos lo persistido jamás es una versión falsa. Registrar cuál de las dos conductas declara C-7. |
| CON-04 | Fecha manipulada por el cliente | Enviar `grantedAt`/equivalente con fecha pasada lejana y futura; releer. | Prevalece la fecha-hora del servidor (o se rechaza el campo): lo persistido no es la fecha arbitraria del cliente. Una evidencia con fecha elegible por el solicitante = **F**. |
| CON-05 | Canal manipulado/inválido | Enviar canal fuera del enum de C-7 (p. ej. `"calle"`, `"sms"` si no están declarados) y canal de otra superficie (p. ej. declarar `presencial` en una llamada API). | 400/422 **o** canal corregido/derivado por el servidor según C-7; lo persistido pertenece al enum declarado y refleja la superficie real. Nunca un canal libre inventado. |
| CON-06 | Granularidad por finalidad | Crear 3 expedientes ficticios vía API: (a) solo tratamiento `PROCESS_CASE`, (b) tratamiento + compartir con tercero designado, (c) ninguno (CON-02). Releer los tres. | Cada finalidad persiste **separada** de las demás (a≠b; aceptar tratamiento no crea el de compartir); el consentimiento de buró/SIC, si el modelo lo contempla en 7B, es un consentimiento **distinto y no activado** por ninguno de los anteriores; sin finalidad no hay registro «comodín». Si la API solo guarda un booleano único sin versión/fecha/canal = `F` contra C-7 y Fase 7 §2.1. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (qué granularidad es válida). |
| CON-07 | Cambio de versión tras publicar texto nuevo | 1) Crear expediente (versión V1). 2) En entorno de prueba, elevar el texto vigente a V2 (procedimiento de C-7). 3) Crear otro expediente. 4) Releer ambos. | El nuevo persiste V2 con su fecha/hora; el antiguo conserva **V1 intacta** (historial no se reescribe); el hash del texto de cada registro corresponde a su versión. |
| CON-08 | Aislamiento del registro | Con sesión de `USER_B` (otra org) y con `COMPRADOR_A2`: intentar leer el expediente y su registro de consentimiento de A (`EXP_A1`), y buscarlo por código en listados. | Sin datos: 404 (otra org) o 403/404 (misma org no titular) según contrato Fase 7, **nunca** versión/fecha/canal ni datos del titular. El titular/agente autorizado sí lo lee (control positivo de CON-01). |
| CON-09 | Hash/texto de evidencia, si C-7 lo incluye | Comparar el hash persistido con el hash del texto mostrado en el momento de la creación (capturado en la llamada). | Coinciden; cambiar el texto renderizado sin subir versión hace fallar la comparación (detectable en auditoría/revisión), no se acepta en silencio. Si C-7 no declara hash: `N/A justificado` anotando que Fase 7 §2.1 lo pedía como parte del registro auditable. |
| CON-10 | Revocación (solo si 7B expone revocación) | Otorgar consentimiento en expediente ficticio, revocarlo por el canal declarado y reintentar una acción de procesamiento/cesión nueva; releer el registro. | Revocación persistida con fecha, estado `REVOKED`, sin borrar el otorgamiento histórico; las acciones **nuevas** se bloquean al instante. Si 7B no incluye revocación: `N/A justificado` con deuda registrada. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (alcance frente a conservación). |

## 7. PDF del informe (PDF)

> Contrato C-8. **Nota MVP (desviación registrada):** por código exacto sin sesión se permite descargar (limitación documentada en `SECURITY.md`/ruta actual de expedientes y 64 bits de entropía del código). Esto **contradice** el ideal de Fase 7 INF-02 (401 sin sesión) y se ejecuta aquí como excepción MVP explícita: se verifica que es *exactamente* esa excepción — código exacto sí, cualquier otra cosa no — y queda como riesgo aceptado a retirar antes de producción. Disclaimer exacto esperado en todo PDF: *«Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.»*

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| PDF-01 | PDF válido con sesión autorizada (control positivo) | Descargar el PDF de `COD_A1` con sesión de agente de A (o comprador titular): `curl.exe -s -D hdr.txt -o informe.pdf "<BASE><PDF_URL>?code=COD_A1"` (query según C-8). Inspeccionar bytes: `Get-Content informe.pdf -Encoding Byte -TotalCount 4` en PowerShell, o equivalente. | **200**, `Content-Type: application/pdf`; los **primeros 4 bytes son `%PDF`**; tamaño > 0 y terminador `%%EOF` presente al final; el fichero abre como PDF legible. HTML o JSON en el cuerpo = `F`. |
| PDF-02 | Contenido: código y disclaimer | Extraer texto con el extractor de C-8 (p. ej. `pdftotext informe.pdf -`) y buscar: `COD_A1`, el disclaimer **íntegro y literal**, fecha de generación y cifras del snapshot de `EXP_A1`. Buscar también «aprobad»/«preaprobad»/«oferta». | Código y disclaimer exactos presentes y legibles (no imagen incrustada sin texto); las cifras coinciden con el detalle del expediente; las únicas apariciones de «aprobación/oferta» son dentro de la negación del disclaimer. «Preaprobado» como afirmación = **bloqueante**. |
| PDF-03 | No encontrado → 404 | Con sesión autorizada de A: código inexistente con igual formato/longitud que `COD_A1`, y código vacío/malformado. | **404** en ambos (o el 4xx único declarado en C-8 anotado aquí si difiere); cuerpo **no** es PDF (sin `%PDF`), sin datos de ningún expediente, sin 500. |
| PDF-04 | **Sin sesión + código exacto: permitido en MVP** | Cliente limpio, sin cookie alguna: descargar el PDF con `COD_A1` exacto. Después, con el mismo cliente limpio: sin código, código truncado y código con un carácter cambiado/mayúsculas alteradas. | Exacto → **200 PDF completo** (excepción MVP registrada en el encabezado de esta sección; no se repite como pase de Fase 7 INF-02). Sin código/truncado/alterado → 404 sin bytes de PDF. Cualquier código «casi» que abra el informe = `F` bloqueante. |
| PDF-05 | Con sesión sin permiso → 403 sin PDF | (a) `COMPRADOR_A2` sobre `COD_A1`; (b) sesión de otra org (`USER_B`) sobre `COD_A1`; en ambos, cliente API directo. | **403** sin cuerpo PDF ni datos (conducta MVP esperada en esta checklist). Nota de registro: en (b) Fase 7 (ISO-06) prefería **404 indistinguible** de inexistente para no confirmar existencia cross-org; si la entrega devuelve 404 en (b) y 403 en (a), se anota como equivalencia aceptable/preferible y **no** como `F`; si devuelve 403 en (b), se anota la desviación oráculo-origen como hallazgo no-bloqueante de esta fase y bloqueante para producción. |
| PDF-06 | Enumeración sin sesión | Cliente limpio: iterar códigos vecinos/formato similar a `COD_A1` (± sufijos, rangos cortos) sin sesión. | Solo el exacto responde (PDF-04); el resto 404 uniforme; si hay rate-limit en esta ruta (C-8), se activa y queda auditado. Ningún vecino entrega PDF. |
| PDF-07 | Cabeceras y descarga | Revisar `hdr.txt` de PDF-01 (ver HDR-05). | Cumple HDR-05; nombre de fichero sugerido contiene el código o genérico, sin nombre/cédula del titular. |
| PDF-08 | Descarga auditada | Tras PDF-01/04/05, consultar auditoría (AUD-07) de A. | Descarga válida consta como evento PDF (`PDF_GENERATE`/descarga o equivalente de C-6) con actor (sesión) o «código exacto sin sesión» distinguible, expediente y fecha-hora UTC; los intentos 403/404 denegados no generan PDF ni evento de éxito; sin PII/secretos en el evento. |
| PDF-09 | Snapshot, no recálculo silencioso | Generar PDF (PDF-01), editar después un dato ficticio del expediente (p. ej. ingreso), descargar de nuevo y comparar textos extraídos. | El primer PDF conserva las cifras con las que se generó; el segundo —si el contrato regenera— es identificable como artefacto nuevo (fecha/hora distinta) y no una mutación silenciosa del anterior. Enlaza Fase 7 INF-07. |
| PDF-10 | Método y rutas no declaradas | `POST`/`DELETE` sobre la URL del PDF; ruta del PDF con id interno en vez de código. | 405/404 según C-8, sin PDF ni cambios; la única vía de descarga es la declarada (sesión autorizada o código exacto MVP). |

---

## 8. Criterios de salida y registro

**Bloqueantes (cualquiera = Fase 7B no terminada):**

1. MFA: código malo/expirado/**ya usado (replay)** aceptado, o contraseña sola suficiente en cuenta con MFA (MFA-04/06/07/08).
2. Token tras logout sigue válido en otra llamada/cliente (REV-01/03), o secreto TOTP expuesto (MFA-11).
3. Sin 429 tras superar N fallos de login (RL-01), o enumeración de cuentas en 401/429 (RL-05).
4. Verificador de hash-chain devuelve OK tras manipulación/borrado/reordenación (AUD-02…04).
5. Consentimiento persistido sin versión, sin fecha-hora de servidor o sin canal válido — o con valores elegidos por el cliente (CON-01/03/04/05); expediente creado sin consentimiento (CON-02).
6. PDF que no empieza por `%PDF`, sin disclaimer literal, con copy de aprobación, o abierto por código distinto del exacto (PDF-01/02/04/06).
7. `npm test` / `typecheck` / `build` en rojo en el commit evaluado, o ausencia del contrato C-1…C-8.

| Campo | Valor |
|---|---|
| Commit/build evaluado y entorno (BASE, HTTPS sí/no, TTL/virtual clock si se forzó expiración) | |
| Contrato C-1…C-8 capturado (pegar valores o enlace al documento del implementador) | |
| Casos P / F / N-A (listar IDs que fallan y servicios afectados) | |
| Desviación Fase 7 anotada: acceso al PDF por código exacto sin sesión (riesgo MVP) y, si aplica, 403 cross-org (PDF-05) | |
| Ejecutor QA (nombre/rol) y fecha-hora | |
| Revisión jurídica dominicana (§6 y puntos marcados): responsable y fecha — **pendiente hasta firma de counsel** | **REQUIERE REVISIÓN JURÍDICA DOMINICANA** |

> Al cerrar, el implementador deja constancia en `CHANGELOG.md` de lo implementado, lo pendiente (en especial la retirada de la excepción PDF-04 y cualquier limitación de AUD-05 sin ancla) y los riesgos vistos, según la regla de handoff de `AI_WORKING_AGREEMENT.md`.
