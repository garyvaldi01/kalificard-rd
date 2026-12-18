# QA_CHECKLIST_FASE7.md — KalificaRD: QA ejecutable + cumplimiento mínimo (Fase 7)

> **Fecha:** 2026-12-18 · **Alcance:** incremento Fase 7 (seguridad/auditoría) que implementa otro agente: login/logout, sesión server-side revocable, aislamiento entre organizaciones, RBAC, CRUD de expedientes vía API e informe por código.
> **Estado:** checklist para ejecutar contra el incremento entregado. **No declara ningún resultado**: cada caso se marca `P` (pasa) / `F` (falla) / `N/A justificado` con evidencia.
> **Fuentes leídas:** `AI_WORKING_AGREEMENT.md` (reglas duras: precalifica ≠ aprueba, aislamiento multiempresa, sin PII en logs), `LEGAL_COMPLIANCE.md` (matriz Ley 172-13 verificada 2026-12-18), `TESTING.md` (sin fase terminada sin tests + build verdes; solo datos ficticios), `SECURITY.md` (pendientes Fase 7), `ARCHITECTURE.md` §4–6 (sesión opaca, `org_id` nunca confiado del cliente, 404 cruzado) y `DATABASE_SCHEMA.md` §2.3, §2.9 (matriz de permisos, `consent_record`).
> **Advertencia legal:** la §2 es una checklist mínima de diseño/QA, **no asesoría legal**. Todo lo marcado **REQUIERE REVISIÓN JURÍDICA DOMINICANA** no puede darse por válido para producción sin counsel dominicano habilitado.

## 0. Cómo ejecutar (obligatorio antes de marcar el primer caso)

### 0.1 Reglas de ejecución
- [ ] Ejecutar contra el **incremento Fase 7 server-side** (API + BD), no contra el MVP local de `localStorage`/cuentas de desarrollo de `/panel` (`src/lib/store.ts`): un pase ahí **no** cuenta como pase Fase 7. Si el incremento conserva login local o tokens en `localStorage`, registrarlo como hallazgo (contradice `SECURITY.md` pendiente 1 y `ARCHITECTURE.md` §4.1).
- [ ] Solo **datos ficticios** (nombres, cédulas, correos, documentos e ingresos inventados). Nada de información financiera real de terceros (`TESTING.md`).
- [ ] Nunca aprobar/afirmar «aprobación/preaprobación bancaria»: todo resultado e informe debe llevar el disclaimer: *«Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.»* Su ausencia o un copy de aprobación = **bloqueante**.
- [ ] Registrar por caso: ID, fecha/hora, ejecutor, commit/build, resultado y evidencia **redactada** (captura o extracto de respuesta sin contraseñas, tokens completos, PII ni stack traces).
- [ ] Repetir 2 veces los casos negativos de aislamiento y sesión (AUTH/SES/ISO) la segunda vez con `curl`/cliente API directo, sin UI: la UI no es la barrera.

### 0.2 Fixtures obligatorios (crear en entorno de prueba, nunca en producción)
| Fixture | Dato ficticio | Rol / org |
|---|---|---|
| `ORG_A` | Inmobiliaria ficticia A | — |
| `ORG_B` | Inmobiliaria ficticia B | — |
| `ADMIN_A` | `admin-a@` ficticio | ADMINISTRADOR en A |
| `AGENTE_A` | `agente-a@` ficticio | AGENTE en A |
| `ANALISTA_A` | `analista-a@` ficticio | ANALISTA en A |
| `COMPRADOR_A` | titular del expediente A1 (correo = el del expediente) | COMPRADOR en A |
| `COMPRADOR_A2` | otro comprador de la **misma** org A, sin expediente propio creado | COMPRADOR en A |
| `AGENTE_B` / `ADMIN_B` | homólogos en B | AGENTE/ADMINISTRADOR en B |
| `SUPER_A` (opcional) | operador plataforma/plataforma-admin según nomenclatura del incremento | SUPERADMIN / PLATFORM_ADMIN |
| `EXP_A1` | expediente de `COMPRADOR_A`, estado inicial `BORRADOR`, con resultado/snapshot si el flujo lo genera | pertenece a A, código `COD_A1` |
| `EXP_A2` | segundo expediente de A (de otro titular) | pertenece a A |
| `EXP_B1` | expediente equivalente en B | pertenece a B, código `COD_B1` |
| Usuario deshabilitado o sin membresía | cuenta creada y luego desactivada/expulsada de la org | cualquiera |

> Nomenclatura de roles/estados: el repo convive con `SUPERADMIN/ADMINISTRADOR/AGENTE/ANALISTA/COMPRADOR` + `BORRADOR/EN_REVISION/COMPLETADO` (MVP, `store.ts`) y con `PLATFORM_ADMIN/ORG_OWNER/ORG_ADMIN/ANALYST/VIEWER_AUDITOR/CLIENT_INVITED` + `DRAFT/IN_REVIEW/READY_FOR_SCENARIOS/ARCHIVED` (`DATABASE_SCHEMA.md`). Antes de ejecutar, el implementador entrega la **tabla de equivalencias** usada en este incremento y se anota aquí; los casos siguientes usan la nomenclatura MVP y se interpretan según esa tabla.

### 0.3 Contrato a capturar del implementador (si falta alguno = hallazgo previo, no se improvisa)
- [ ] URLs/métodos exactos: login, logout, CRUD expedientes (crear/listar/ver/editar/borrar o archivar), cambio de estado, informe por código, documentos (si el incremento los toca).
- [ ] Nombre y atributos de la cookie de sesión; TTL absoluto (y de inactividad si existe); mecanismo CSRF en mutaciones; política de bloqueo/backoff y rate-limit de login.
- [ ] Códigos HTTP y forma de error por clase: sin sesión, recurso ajeno, sin permiso en la misma org, validación, conflicto, no encontrado.
- [ ] Qué rol exacto ve la plataforma global (ver decisión previa en ISO-09) y qué roles pueden crear/editar/borrar/cambiar estado/exportar según la matriz entregada.
- [ ] Versión de texto de consentimiento vigente (`consent_text_version`) y finalidad(es) registradas por expediente.

### 0.4 Convenciones de resultado esperado (de `ARCHITECTURE.md` §4.2 y `DATABASE_SCHEMA.md` §2.3)
- **401** = sin sesión válida (ausente, manipulada, expirada, revocada, de usuario deshabilitado).
- **404 idéntico a «no existe»** = recurso de **otra organización**: nunca 403, nunca confirmar que el código/id existe en otra org (sin oráculo de existencia).
- **403** = misma organización pero rol sin permiso para esa acción.
- **400/422** = validación (el que declare el contrato; nunca 2xx, nunca 500, sin persistir nada parcial).
- Éxito de creación = **201** salvo contrato documentado en contrario; borrado/archivado = el 2xx documentado, verificándose el efecto (fuera de listados/detalle).

### 0.5 Gate previo al ejecutar casos
- [ ] `npm test` verde y `npm run typecheck` verde en el commit del incremento (`TESTING.md`: no declarar terminado sin ambos).
- [ ] `npm run build` verde (o el build declarado por el implementador para API/web).
- [ ] Suites nuevas de permisos/aislamiento del incremento en verde; si no existen tests automatizados de aislamiento cruzado, marcarlo como deuda bloqueante para dar por cerrada la fase (`TESTING.md` plan Fase 7/9).

---

## 1. Login / logout (AUTH)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| AUTH-01 | Login válido (control positivo) | 1) Ir a login sin sesión. 2) Entrar con `AGENTE_A`. 3) Inspeccionar respuesta y cookies. | Acceso al panel/API con su org; cookie de sesión opaca `HttpOnly`, `SameSite=Lax`, `Secure` fuera de loopback, con expiración; **sin** token ni credencial en `localStorage`/body visible; rol/org mostrados coinciden con A/AGENTE. |
| AUTH-02 | Contraseña incorrecta | 1) Login con correo válido y contraseña ficticia errónea. 2) Intentar luego un endpoint protegido reutilizando cualquier cookie recibida. | Error genérico 401, sin crear sesión válida; ningún endpoint protegido responde datos. |
| AUTH-03 | Correo inexistente vs. contraseña mala (enumeración) | Repetir AUTH-02 con un correo que no existe y comparar status, texto y forma de respuesta. | Respuesta indistinguible (mismo status y mensaje genérico); no se revela si la cuenta existe. |
| AUTH-04 | Campos vacíos/mal formados | Login con correo vacío, sin `@`, solo espacios y contraseña vacía (vía UI y vía API). | 400/422 o error de formulario; sin sesión; sin 500. |
| AUTH-05 | Fuerza bruta / bloqueo | Repetir login fallido con la misma cuenta hasta superar el umbral documentado en 0.3 (incl. variar mayúsculas/espacios del correo). | Bloqueo temporal o backoff/rate-limit (p. ej. 429) según política; la cuenta legítima no queda bloqueada más allá de la política; los intentos quedan auditados sin contraseña en logs. Si no hay ningún mecanismo = **F**. |
| AUTH-06 | Fijación de sesión (rotación al login) | 1) Obtener una cookie pre-login (visitar el sitio / login fallido). 2) Login válido. 3) Reutilizar la cookie pre-login en un endpoint protegido. | La cookie cambia al iniciar sesión (rotación); la anterior es rechazada (401). |
| AUTH-07 | Logout invalida la sesión (control positivo) | 1) Login como `AGENTE_A`. 2) Logout. 3) Reutilizar la cookie anterior en API y recargar el panel (incl. botón atrás). | Logout responde OK y limpia/expira la cookie; la cookie vieja da 401 en todo endpoint protegido; la UI vuelve a login sin mostrar datos en caché. |
| AUTH-08 | Logout sin sesión / doble logout | `POST` logout sin cookie y dos veces seguidas con la misma sesión. | Respuesta idempotente sin 500; no crea sesión nueva. |
| AUTH-09 | Usuario deshabilitado o expulsado de la org | 1) Crear/abrir sesión de `AGENTE_A` de prueba (cuenta desechable). 2) ADMIN lo deshabilita o retira la membresía. 3) Reutilizar su cookie; intentar login nuevo. | La sesión existente queda revocada al instante (401) y el login nuevo es rechazado; no se accede a datos de A. (Si el incremento no revoca al instante, documentarlo como hallazgo: `ARCHITECTURE.md` §4.1 exige revocación inmediata.) |
| AUTH-10 | Cambio de rol a mitad de sesión | 1) Login como `ANALISTA_A` de prueba. 2) ADMIN le cambia el rol (p. ej. a solo lectura). 3) Reutilizar la cookie para una mutación propia del rol anterior. | La mutación es rechazada (403) según el rol **nuevo** sin exigir re-login; el cambio queda en auditoría. |
| AUTH-11 (condicional) | MFA si el incremento lo habilita | Login sin segundo factor, con código erróneo y con código válido. | Sin completar MFA no hay sesión de acceso; código erróneo no crea sesión; código válido completa el login. Si MFA no está en este incremento, marcar `N/A justificado` citando `SECURITY.md` (queda pendiente pre-producción). |

## 2. Sesión manipulada / expirada (SES)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| SES-01 | Sin cookie | Llamar listar/ver/crear/editar/borrar/informe sin cookie (API directa). | 401 en **todos**; la UI redirige a login; cero datos en la respuesta. |
| SES-02 | Cookie basura o truncada | Enviar cookie con valor vacío, `"abc"`, truncado a la mitad y con un carácter cambiado del real. | 401 en todos los intentos; sin 500 ni mensaje que distinga el tipo de manipulación. |
| SES-03 | Sesión robada de otro usuario | Copiar la cookie de `AGENTE_B` (prueba) y usarla en el navegador/cliente de trabajo. | Solo se ve lo de B (su propia org); nunca datos de A: la sesión arrastra su identidad, no la del navegador. (Control de que el scope viene de la sesión.) |
| SES-04 | Manipulación cliente: rol/org falsificados | 1) Con sesión de `COMPRADOR_A`, editar en el cliente cualquier estado persistido (p. ej. `localStorage`, payload o campos `role`/`orgId`) poniéndolo en SUPERADMIN/org B. 2) Llamar listar, detalle, cambio de estado e informe ajeno. | El servidor ignora los valores del cliente: responde con alcance de `COMPRADOR_A` (403/404 según caso); jamás eleva rol ni cambia de org. Si aún existe sesión en `localStorage` como fuente de verdad = **F**. |
| SES-05 | `orgId` enviado por el cliente | Con sesión de A, añadir `organization_id`/`orgId` de B (y luego un id inexistente) a query y a body de listar/crear/ver. | El `org_id` se deriva de la sesión: se ignora o se rechaza (400/403 según contrato), y nunca devuelve ni crea filas en B. |
| SES-06 | Sesión expirada (TTL absoluto) | 1) Con el entorno de prueba en TTL corto (configuración documentada) o forzando el vencimiento de la fila de sesión ficticia en BD de pruebas. 2) Reutilizar la cookie. | 401; la UI vuelve a login; no se sirve contenido cacheado del expediente. |
| SES-07 | Sesión revocada en servidor | Revocar/borrar la fila de sesión de la cuenta de prueba (o logout desde otro dispositivo si el incremento soporta «cerrar todas») y reutilizar la cookie. | 401 inmediato en el siguiente request. |
| SES-08 | CSRF en mutaciones con cookie | 1) Con sesión de `AGENTE_A`, repetir un `POST/PATCH/DELETE` válido **sin** token CSRF y con token inválido/de otra sesión. 2) Repetir con el token válido. | Sin token o con token inválido: rechazado (403/401 según contrato) y **sin cambio de estado**; con token válido: funciona (control positivo). |
| SES-09 | Token por URL/query | Intentar acceder a un endpoint protegido pasando el identificador de sesión como parámetro `?token=`/header inventado en lugar de la cookie. | Rechazado (401): la única vía aceptada es la cookie de sesión; el token no debe constar en URLs ni logs. |
| SES-10 | Cookie post-logout reutilizada en otro origen/contexto | Tras AUTH-07, reutilizar la cookie vieja desde un cliente API limpio. | 401 (equivalente a SES-07; registrar una sola evidencia reutilizable). |

## 3. Aislamiento entre organizaciones (ISO)

> Criterio rector (`AI_WORKING_AGREEMENT.md` regla 6): ningún agente ve expedientes fuera de su organización. En recurso ajeno la respuesta es **404 idéntico a inexistente** (`ARCHITECTURE.md` §4.2).

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| ISO-01 | Listado solo de su org (control positivo) | Login `AGENTE_A` → listar expedientes (UI y API). Inspeccionar body completo y conteos. | Solo filas de A (`EXP_A1`, `EXP_A2`); no aparece código, nombre, id ni total de B en cuerpo, HTML, red ni KPIs/totales de paginación. |
| ISO-02 | Detalle de expediente B con sesión A | `AGENTE_A` pide el detalle de `EXP_B1` por id y por código. Comparar con pedir un id/código que no existe. | 404 en ambos, con cuerpo/forma indistinguibles; no se confirma que `EXP_B1` exista. |
| ISO-03 | Editar expediente B con sesión A | `AGENTE_A` envía `PATCH/PUT` válido sobre `EXP_B1`. Luego `AGENTE_B` verifica su fila. | 404 para A; `EXP_B1` queda byte a byte igual (campos, estado, `updated_at`). |
| ISO-04 | Borrar/archivar expediente B con sesión A | `AGENTE_A` intenta borrar/archivar `EXP_B1`, también forzando método y campos silenciosos. | 404 para A; `EXP_B1` sigue visible para B sin cambios. |
| ISO-05 | Crear un expediente «en B» desde sesión A | `AGENTE_A` crea un expediente incluyendo `orgId=ORG_B` (y una org inexistente) en el payload. | 400/403 o se ignora el campo: si se crea, pertenece a **A** (verificable como `AGENTE_A`, invisible para B); nunca nace en B. |
| ISO-06 | Informe por código de B con sesión A | `AGENTE_A` abre el informe de `COD_B1` (ver también INF-04). | «No encontrado» genérico e idéntico al de un código inexistente; cero datos de B. |
| ISO-07 | Documentos de B con sesión A | `AGENTE_A` intenta subir un documento a `EXP_B1` y descargar uno existente de `EXP_B1` (si el incremento toca documentos). | 404 en ambos; no se crea ni se entrega ningún archivo; `AGENTE_B` no ve filas nuevas en `EXP_B1`. |
| ISO-08 | Filtros, búsqueda, orden y paginación no fugan B | Con sesión A: buscar por nombre/código de `EXP_B1`, filtrar por org B, pedir `limit` enorme y offsets extremos; revisar totales. | Resultados vacíos o solo de A; totales/KPIs solo cuentan A; sin 500 ni volcado completo de ninguna org. |
| ISO-09 | **Decisión previa obligatoria:** rol plataforma global | Antes de ejecutar registrar qué aplica en este incremento: (a) `PLATFORM_ADMIN` sin lectura de expedientes (`ARCHITECTURE.md` §4.3/DATABASE_SCHEMA) o (b) `SUPERADMIN` con acceso total (MVP `store.ts`). Ejecutar el caso contra esa decisión: login plataforma → intentar detalle/listado/descarga de `EXP_A1`. | Coincide **exactamente** con la decisión documentada; cualquier acceso a contenido de expediente por la plataforma queda auditado. Sin decisión escrita previa = hallazgo bloqueante de alcance (no elegir en caliente). |
| ISO-10 | Auditoría aislada por org | `AGENTE_A` consulta el registro de auditoría de su org y busca eventos de B; `ADMIN_B` genera un evento nuevo en B y A vuelve a consultar. | A solo ve eventos de A; ningún evento, actor ni conteo de B aparece; el evento nuevo de B no altera lo visible para A. |
| ISO-11 | Misma org, otro titular (comprador) | `COMPRADOR_A2` intenta ver el detalle y el informe de `EXP_A1` (de `COMPRADOR_A`). | 403 o 404 según contrato, pero **sin datos** de `EXP_A1`; `COMPRADOR_A` sí los ve (control positivo). Un comprador solo accede a su propio expediente. |
| ISO-12 | IDs cruzados en hijos/subrecursos | Con sesión A, pedir/crear un subrecurso (perfil, escenario, documento, auditoría) referenciando ids de `EXP_B1` en la ruta o el body. | 404 o 400 según capa, sin persistir nada y sin revelar datos de B; la FK compuesta `(organization_id, padre)` lo impide aunque el servicio falle (verificar en PG si aplica). |

## 4. RBAC: `COMPRADOR` no cambia estados (RBAC)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| RBAC-01 | UI sin acción de estado para comprador | Login `COMPRADOR_A` → su expediente A1 en el panel. | Ve su expediente y su informe, pero **no** aparece acción de cambiar estado («Marcar en revisión/completado» u equivalente). |
| RBAC-02 | API: comprador intenta pasar `BORRADOR → EN_REVISION` | `COMPRADOR_A` envía la transición sobre su **propio** `EXP_A1` por el endpoint de estado y por el `PATCH` genérico (mass-assignment del campo estado). | 403 (misma org, sin permiso) en ambas vías; estado de `EXP_A1` intacto verificado releyendo con `AGENTE_A`. |
| RBAC-03 | API: comprador intenta `EN_REVISION → COMPLETADO` y reversas | Repetir RBAC-02 con cada transición del ciclo (incl. volver atrás y saltarse estados). | Todas rechazadas; estado intacto. Ninguna transición queda aplicada «en silencio». |
| RBAC-04 | Estado inválido con rol autorizado | `AGENTE_A` envía estado inexistente, vacío, nulo y con mayúsculas/espacios sobre `EXP_A1`. | 400/422; sin cambio de estado; sin 500. (El 403 de RBAC-02 y el 400 de este caso no deben confundirse: precedencia documentada, sin filtrar datos.) |
| RBAC-05 | Transición válida con rol autorizado (control positivo) | `AGENTE_A` (y, según matriz, `ANALISTA_A`) cambia el estado de `EXP_A1` paso a paso por las transiciones permitidas. | 200; el nuevo estado se refleja en panel e informe; queda evento de auditoría con actor, antes/después y fecha/hora UTC. |
| RBAC-06 | Precedencia tenant sobre rol | `COMPRADOR_A` intenta cambiar el estado de `EXP_B1` (ajeno) y de un id inexistente. | 404 indistinguible en ambos (no 403): el intento cruzado no revela existencia ni rol necesario. |
| RBAC-07 | Intento denegado deja rastro sin romper nada | Tras RBAC-02/03, consultar auditoría como `ADMIN_A` y releer el expediente con `AGENTE_A`. | El intento denegado puede constar como evento de seguridad **sin** datos personales ni payload sensible; el expediente y su historial de estados válidos quedan íntegros. |
| RBAC-08 | Matriz spot-check de otros roles | Con `ADMIN_A`, `ANALISTA_A`, `AGENTE_A` y vista de solo lectura si existe: intentar crear, editar, borrar/exportar e informe, contra la matriz entregada en 0.3. | Cada acción coincide con la matriz (incl. «exportar/borrar» solo OWNER/ADMIN según `DATABASE_SCHEMA.md` §2.3); toda desviación se registra como **F** con la celda exacta. |

## 5. CRUD de expedientes vía API (CRUD)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| CRUD-01 | Crear (control positivo) | `AGENTE_A` crea un expediente ficticio mínimo válido. | 201; código legible único **por org**, estado inicial, `created_by` y timestamps del servidor; org = A derivada de la sesión; evento `CASE_CREATE` en auditoría. |
| CRUD-02 | Crear sin requeridos / tipos inválidos | Omitir obligatorios; enviar números como texto arbitrario, negativos donde no aplican, `null` y payload vacío; tras cada intento, listar. | 400/422 por campo; **no se persiste nada** (el conteo de A no cambia); sin 500. |
| CRUD-03 | Leer detalle y lista | `AGENTE_A` lee `EXP_A1` y la lista con paginación por defecto. | 200 con los datos creados; la lista respeta paginación/orden documentados y solo trae A (ver ISO-01/08). |
| CRUD-04 | Actualizar campos permitidos | `AGENTE_A` edita campos válidos de `EXP_A1` (p. ej. contacto/propósito ficticio). Releer y revisar auditoría. | 200; solo cambian esos campos; `updated_at` avanza; auditoría con diff redactado (sin secretos ni PII innecesaria) y actor correcto; el resto del expediente queda intacto. |
| CRUD-05 | Mass-assignment prohibido | En crear y en editar incluir campos que el cliente no debe fijar: `organization_id` ajeno, `status`, `result/snapshot`, `id`, `created_by`, autoría de auditoría. | Rechazado o ignorado según contrato: los valores del servidor prevalecen siempre; jamás se puede fijar org, estado, resultado ni autoría desde el cliente. (Cubre también RBAC-02 por la vía genérica.) |
| CRUD-06 | Código duplicado en la misma org | Crear dos expedientes con el mismo código visible en A (forzando el campo si el cliente lo sugiere). | 409 (o rechazo equivalente); queda un solo expediente con ese código en A; el segundo intento no sobrescribe al primero. El mismo código en B, si el contrato lo permite, no debe generar colisión ni fuga entre orgs (ver INF-02). |
| CRUD-07 | Borrar/archivar (rol autorizado) | `ADMIN_A` borra/archiva un expediente ficticio desechable de A. Verificar detalle, lista e informe. | Efecto según contrato (2xx documentado); excluido de listados y detalle **404**; la auditoría histórica se conserva; agentes invitados/compradores pierden acceso. Borrado físico, si existe, exige la confirmación definida en el incremento. |
| CRUD-08 | Borrar sin permiso | `COMPRADOR_A` y `ANALISTA_A` (según matriz) intentan borrar `EXP_A1` y `EXP_A2`. | 403 en su org; los expedientes siguen intactos para `ADMIN_A`. |
| CRUD-09 | JSON malformado, campos desconocidos y payload gigante | Enviar JSON roto, claves extra en endpoints financieros/de expediente, y un payload por encima del límite documentado. | 400/413/422 según caso; nunca 500 ni stack trace; no se persiste escritura parcial; la respuesta de error no incluye SQL, rutas internas ni datos. |
| CRUD-10 | Puerta de consentimiento (enlace con §2.1) | Con un expediente ficticio **sin** consentimiento de tratamiento vigente (`PROCESS_CASE`): intentar crear escenario, compartir/enviar a banco y generar/seleccionar informe según aplique; luego registrar el consentimiento y repetir. | Sin consentimiento vigente: las acciones de proceso/cesión se bloquean (la UI lo advierte como borrador, no calcula ni comparte); con consentimiento: fluyen y queda auditoría. Revocar vuelve a bloquear usos nuevos al instante. |
| CRUD-11 | Concurrencia / doble envío | 1) Doble clic/doble `POST` idéntico de creación. 2) Dos usuarios de A editando `EXP_A1` a la vez (si hay control de versión, uno con versión vieja). | Sin duplicados corruptos: o idempotencia/409 documentado, o conflicto explícito sin perder en silencio la edición ajena; el expediente final es consistente y auditable. Si no hay control de concurrencia, documentar el comportamiento observado como riesgo, no como pase. |
| CRUD-12 | Métodos no permitidos | `DELETE` sobre la colección, `PUT` de creación masiva y métodos no definidos en rutas de detalle/informe. | 405 (o el documentado); ningún dato cambia tras los intentos. |

## 6. Informe por código (INF)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| INF-01 | Informe válido de su org (control positivo) | Con sesión de `AGENTE_A`/`COMPRADOR_A` titular, abrir el informe por `COD_A1`. | 200 con los datos de `EXP_A1`: código, fecha, estado, cifras del **snapshot** y disclaimer exacto de precalificación (sin «aprobado/preaprobado/oferta»); coincide con el detalle del expediente. |
| INF-02 | Código como única credencial: no basta | Sin sesión (pestaña nueva/cliente limpio), abrir `/informe?exp=COD_A1` y el endpoint equivalente. | 401 o redirección a login **sin ningún dato** del informe en el HTML/respuesta. El código por sí solo nunca autoriza. |
| INF-03 | Código inexistente / malformado | Probar código vacío, inexistente, con espacios, guiones/guion bajo alterados, distinto casing, sufijo/prefijo extra, `%`, `_`, `../`, `..%2f` y caracteres de comilla. | Misma pantalla/respuesta genérica de «no encontrado»; sin 500, sin SQL filtrado, sin datos de ningún expediente. |
| INF-04 | Código de otra org (oráculo) | Con sesión A, pedir `COD_B1`; pedir también un código inexistente con igual longitud/formato. Comparar status, cuerpo y forma. | Respuestas **indistinguibles** (404/no-encontrado): no se confirma que `COD_B1` exista en B (equivalente a ISO-06/02). |
| INF-05 | Enumeración de códigos secuenciales | Con sesión A, iterar códigos vecinos a `COD_A1`/`COD_B1` (p. ej. ±1…±20 si el formato es secuencial) a ritmo normal. | Solo responde lo de A; lo de B y lo inexistente dan el mismo no-encontrado; si hay rate-limit, se activa y queda auditado. Un código adivinable nunca entrega datos ajenos. |
| INF-06 | Permiso por titular dentro de la org | `COMPRADOR_A` (titular) ve su informe; `COMPRADOR_A2` pide `COD_A1`; `AGENTE_A` pide `COD_A1`. | Titular: 200. Otro comprador: 403/404 **sin datos**. Agente de la org: 200 (salvo matriz distinta documentada en 0.3/ISO-11). |
| INF-07 | Snapshot inmutable | 1) Generar/ver el informe de `EXP_A1`. 2) Editar después datos del expediente (ingresos ficticios). 3) Volver al informe y a un PDF ya generado, si existe. | El informe/PDF previo refleja el snapshot con el que se generó (no se recalcula en silencio ni cambia solo); un informe nuevo, si se genera, es un artefacto/versión nueva identificable. |
| INF-08 | Expediente sin resultado calculable | Usar un expediente ficticio sin snapshot (p. ej. ingreso 0 / datos insuficientes si el flujo lo permite). | Muestra «—»/`No calculable`/insuficiente según el motor; **nunca** inventa un 0% ni una cuota; las advertencias de consentimiento/datos aparecen si aplican. |
| INF-09 | XSS en datos del expediente | Crear (como `AGENTE_A`, con texto ficticio de prueba) un expediente con nombre/notas que contengan `<script>…</script>`, `<img onerror=…>` y comillas; abrir panel e informe. | Todo se muestra como texto escapado: no se ejecuta script ni se rompe el layout; sin `dangerouslySetInnerHTML` con datos de usuario. |
| INF-10 | Tras archivar/borrar y tras revocar consentimiento | 1) Archivar/borrar el expediente ficticio y pedir su informe. 2) En otro ficticio, revocar el consentimiento y pedir informe nuevo/escenario/compartir. | 1) Informe del archivado/borrado: 404 para roles sin privilegio (salvo política documentada). 2) Revocación: bloquea usos **nuevos** al instante; el acceso a informes ya generados sigue solo lo que el contrato/política documente — si no está documentado antes de ejecutar = hallazgo (ver §2.1, **REQUIERE REVISIÓN JURÍDICA DOMINICANA**). |
| INF-11 | PDF/descarga auditada (si el incremento genera PDF) | Generar y descargar el PDF del informe como `AGENTE_A`; descargar como `COMPRADOR_A2` y como sesión A pidiendo el PDF de B; revisar auditoría. | PDF legible con disclaimer, fecha/hora, versión de motor y parámetros/fuentes usados (o `NO DISPONIBLE`); descarga ajena rechazada sin archivo; la descarga válida queda en auditoría (`PDF_GENERATE`/descarga). |

## 7. Pruebas negativas transversales y casos límite (NEG / SMK)

| ID | Caso | Pasos | Resultado esperado |
|---|---|---|---|
| NEG-01 | Errores sin fuga interna | Provocar 400/401/403/404/405 (casos anteriores) y revisar cuerpo, headers y logs observables. | Nunca stack traces, SQL, rutas de servidor, secretos, contraseñas, tokens completos ni PII de terceros; mensajes genéricos y accionables. |
| NEG-02 | Inyección básica en entradas | Enviar en nombre, notas, código y filtros: comillas SQL (`' OR '1'='1`), `<script>`, `../`, `%00` y listas de parámetros repetidos (`orgId=A&orgId=B`). | Tratados como datos: sin volcado de BD, sin ejecución, sin salto de org; validación 400/422 u «sin resultados» según campo. |
| NEG-03 | Límites de longitud y contenido | Nombre con solo espacios, texto muy largo (borde documentado y ×2), unicode/emoji y saltos de línea en campos cortos; clientes que reenvían tras corregir el error. | Acepta lo válido dentro del límite documentado y rechaza el resto con error claro; tras corregir, el envío funciona sin estado corrupto. |
| NEG-04 | Valores monetarios/de cálculo límite (solo si el endpoint los recibe) | `NaN`, `Infinity`, negativos, cero, decimales con coma, montos mixtos de moneda sin FX y números gigantes en campos numéricos ficticios. | 400/422 o resultado `UNKNOWN/insuficiente` del motor según la regla; nunca cifras inventadas ni 500; el servidor recalcula (el número del cliente no es la fuente). |
| NEG-05 | Paginación abusiva | `limit=0`, `limit=-1`, `limit=999999`, `offset` extremo, orden por campo inexistente. | 400 o clamp documentado; jamás devuelve la tabla completa de ninguna org ni 500. |
| NEG-06 | Subida de documentos (condicional: si el incremento toca documentos) | Subir: PDF ficticio válido; archivo vacío; `.exe`/`.zip` renombrado a `.pdf`; PDF con MIME real distinto al declarado; archivo sobre el límite configurado (capturar el valor vigente: el repo muestra 10 MB en `/api/documents` y 25 MB configurables en arquitectura — no asumir ninguno); nombre `../../x.pdf`. | Solo el válido se acepta; el resto 400/413/422 según caso, con sniffing de MIME (no solo extensión), nombre opaco en storage privado, **nunca** en ruta pública, y metadato SHA-256 registrado. «Cargado» ≠ «auténtico»: queda pendiente de verificación humana. |
| NEG-07 | Rate-limit en login e informe | Ejecutar ráfagas documentadas contra login (AUTH-05) y contra códigos de informe (INF-05) con la misma sesión/IP de prueba. | Limitación/backoff según política, sin bloquear permanentemente a otros usuarios; los intentos quedan auditados sin contenido sensible. |
| NEG-08 | Sesión y headers de seguridad | Con sesión válida, inspeccionar respuestas de API/panel: `Cache-Control` en páginas con datos, `X-Content-Type-Options`, CSP/HSTS si el despliegue los declara. | Las vistas con datos no se sirven cacheables en público (`no-store` o equivalente); sin headers prometidos en el contrato = registrar brecha vs. `SECURITY.md` pendiente 4 (no dar por Fase 7 cerrada en producción). |
| NEG-09 | Auditoría íntegra tras la batería negativa | Revisar la auditoría de A: login/logout, CRUD, cambio de estado, informe/descarga y revocaciones de consentimiento ejercidas. | Eventos presentes con actor, entidad, fecha/hora UTC y antes/después redactado; la cadena append-only no se altera por los intentos denegados; nada de contraseñas/PII bruta en los eventos. |
| NEG-10 | Reintento tras caída/error controlado | Simular error 500 controlado o timeout en crear/actualizar (si el entorno lo permite) y reintentar la operación. | Sin escritura parcial duplicada ni corrupta; el usuario puede reintentar y el expediente final coincide con una sola operación exitosa auditada. |
| SMK-01 | Recorrido móvil básico | En viewport ≈360px: login, panel con `EXP_A1`, informe por código y logout (usuario ficticio). | Sin scroll horizontal que oculte acciones, textos legibles y botones operables; el aislamiento y permisos se comportan igual que en escritorio. |
| SMK-02 | Accesibilidad básica | Navegar login/panel/informe solo con teclado; activar `prefers-reduced-motion` si está soportado. | Foco visible en todos los controles, orden lógico y errores anunciados (`role=alert` o equivalente); ninguna acción depende solo de hover. |

### Matriz resumen de autorización esperada (marcar contra 0.3; cualquier desviación = F en su caso)

| Acción | Sin sesión | AGENTE otra org | COMPRADOR_A2 (misma org, no titular) | COMPRADOR_A (titular) | AGENTE_A / ANALISTA_A | ADMINISTRADOR_A |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Ver detalle/informe `EXP_A1` | 401 | 404 | 403/404 sin datos | 200 | 200 | 200 |
| Crear expediente en A | 401 | nace en su org, nunca en A | según matriz | según matriz | 200/201 | 200/201 |
| Cambiar estado de `EXP_A1` | 401 | 404 | 403 | **403** | 200 (RBAC-05) | 200 |
| Editar `EXP_A1` | 401 | 404 | 403/404 | solo lo que la matriz permita | 200 | 200 |
| Borrar/archivar `EXP_A1` | 401 | 404 | 403/404 | 403 (solicita) | según matriz | 200 |

---

## 2. Checklist legal mínima — Ley 172-13 (solo para este incremento)

> **REQUIERE REVISIÓN JURÍDICA DOMINICANA** — Todo lo siguiente debe validarlo un abogado dominicano habilitado antes de producción. Esta sección deriva de `LEGAL_COMPLIANCE.md` (Ley 172-13, arts. 5, 7–8, 30–31, 41–43, 75 y 80, verificados en texto oficial el 2026-12-18) y de `DATABASE_SCHEMA.md` §2.9. No sustituye el aviso de privacidad ni la política de retención aprobados.

### 2.1 Registro de consentimiento (verificable en el incremento)

- [ ] **Consentimiento previo, libre, expreso y destacado — no embebido ni premarcado.** Se obtiene **antes** de tratar datos de precalificación y antes de cualquier cesión; sin consentimiento no se procesa ni se comparte (relacionar con CRUD-10). **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (validez del mecanismo: casilla, firma u otro medio equiparable).
- [ ] **Información previa expresa y clara** visible en el flujo, con: finalidad(es), destinatarios o clases de destinatarios, identidad y domicilio del responsable, y existencia de los derechos de acceso, rectificación y supresión/oposición. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (texto final del aviso).
- [ ] **Granularidad por finalidad, separadas entre sí.** Como mínimo, registradas como consentimientos distintos: (a) tratamiento para precalificación/procesar el expediente, (b) compartir con el banco/desarrollador **que el titular elija**, (c) contacto, (d) revisión de documentos y, **separado de todos ellos**, (e) consulta de historial crediticio/buró si algún día existiera. Aceptar una finalidad nunca implica las otras. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Registro auditable por cada otorgamiento**, con estos campos persistidos (alineados a `consent_record`, §2.9): organización y expediente; titular/solicitante; finalidad y detalle; **`consent_text_version` y hash del texto mostrado**; **fecha y hora de otorgamiento** (y zona horaria de registro); canal de captura (formulario electrónico, presencial, otro); usuario/capturador; documento de evidencia si aplica; estado `GRANTED/REVOKED` y fecha de revocación si ocurre. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (campos suficientes como evidencia).
- [ ] **Verificación QA del registro (datos ficticios):** crear un expediente de prueba otorgando cada consentimiento; comprobar en API/BD de pruebas que constan versión de texto, fecha/hora, canal y finalidad; comprobar que cambiar el texto mostrado genera una **versión nueva** y no reescribe el historial.
- [ ] **Revocación:** revocable en cualquier momento por el titular; surte efecto sobre usos **nuevos** al instante (bloquea escenarios/compartir según CRUD-10/INF-10) y queda auditada; el histórico de consentimientos y la auditoría se conservan conforme a la política aprobada. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (alcance exacto de la revocación frente a conservación).
- [ ] **Datos sensibles excluidos por diseño:** no pedir ni almacenar salud, religión, opiniones políticas, afiliación sindical, vida sexual ni biometría salvo base legal expresa aprobada (Ley 172-13 arts. 6.31 y 75); revisar campos libres y notas para que no los capturen por la puerta trasera. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.

### 2.2 Derechos ARCO del titular (acceso, rectificación, supresión/cancelación y oposición)

- [ ] **Canal publicado y operativo:** `hola@kalificard.com` (el que ya muestra el informe/KalificaRD) y, si el panel los ofrece, el canal in-app; toda solicitud entrante genera un registro con fecha/hora de recibo. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Flujo documentado:** recepción → **verificación de identidad proporcionada** (sin sobre-recoger datos) → verificación de pertinencia → ejecución → respuesta al titular, con registro auditable de cada paso (quién, cuándo, qué se resolvió). Una solicitud sobre datos de otra org o de otro titular nunca revela datos ni confirma su existencia (enlazar con ISO-11). **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Plazo:** rectificar, suprimir/actualizar y responder en el plazo legal aplicable — la matriz de trabajo marca **máx. 10 días hábiles** de recibido el reclamo tras verificar pertinencia (Ley 172-13 art. 8). Configurar el SLA y los recordatorios internos contra ese plazo. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** (cómputo de días, notificaciones y excepciones).
- [ ] **Acceso:** el titular puede obtener copia/confirmación de sus datos y de las cesiones/consultas practicadas; la entrega se hace solo al titular verificado y queda registrada. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Rectificación:** se corrige el dato y se conserva trazabilidad (versión/auditoría) sin reescribir snapshots ya generados — un escenario nuevo refleja el dato corregido; el histórico no se altera en silencio.
- [ ] **Supresión/oposición:** se evalúa caso por caso; **no se borra evidencia cuando exista obligación legal de conservarla** ni se destruye lo necesario ante una reclamación/disputa en curso. El conflicto retención vs. supresión lo resuelve counsel por escrito antes de ejecutar cualquier borrado. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Verificación QA (datos ficticios):** abrir una solicitud ARCO de prueba de cada tipo (acceso, rectificación, supresión, oposición), verificar identidad de la cuenta de prueba, ejecutar y comprobar respuesta dentro de plazo, nuevo estado de los datos y asiento de auditoría; comprobar que una solicitud de un tercero sin autoridad es rechazada sin revelar datos.

### 2.3 Retención y eliminación

- [ ] **Política de retención aprobada por counsel antes de producción**, con plazo o criterio por categoría (expedientes, documentos, informes/PDF, consentimientos, sesiones, auditoría, backups, logs) vinculado a su finalidad. Mientras no exista, la UI/operación lo advierte como «sin política definida» y **nadie inventa plazos en código ni en copy**. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Inventario de datos y encargados:** categorías de datos por finalidad, sistemas que los guardan, proveedores/encargados y países (relevante para transferencia internacional, Ley 172-13 art. 80: solo con autorización libre del titular o base legal tasada). **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Disparadores de eliminación definidos:** finalidad cumplida, supresión ARCO aprobada, revocación cuando aplique, archivo/cierre del expediente e inactividad por el plazo aprobado; con excepción documentada de conservación legal/*legal hold*.
- [ ] **Mecánica (alinear con CRUD-07 y arquitectura):** archivar revoca accesos de invitados; borrado lógico excluye de listados; borrado físico solo por rol autorizado con doble confirmación y auditoría; se purgan también el objeto/documento y el PDF, y se define qué ocurre con copias de seguridad e índices (plazo de purga), sin prometer al titular una inmediatez que los backups no permitan. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Conservación mínima específica si se consulta crédito:** guardar el permiso expreso de consulta SIC **mínimo 6 meses** (Ley 172-13 art. 5.4). Este plazo no se extiende por analogía a otros datos sin criterio de counsel. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Auditoría append-only:** la política fija cuánto vive el registro de auditoría; mientras tanto no se edita ni se borra auditoría para «limpiar» un expediente. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **Verificación QA (datos ficticios):** ejecutar el ciclo completo sobre un expediente de prueba (crear → archivar/borrar → intentar ver/descargar/informe por código); comprobar que queda inaccesible para todos los roles de la org y para la otra org, que la auditoría permanece según política y que el titular recibe la confirmación prevista.

### 2.4 Qué NO hacer (guardrails del incremento — su violación es hallazgo bloqueante)

- [ ] **NO operar como SIC ni emitir reportes/buró propio**, ni recopilar o intercambiar historiales de entidades financieras con ese fin, sin autorización previa de la Junta Monetaria y registro ante la Superintendencia de Bancos (Ley 172-13 arts. 30–31 y 43). KalificaRD tampoco se presenta como sociedad de información crediticia. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **NO consultar burós/SIC sin autorización:** ninguna consulta —ni siquiera «de prueba» con datos reales— sin (1) consentimiento **expreso, por escrito y específico** del titular obtenido **antes** de pedir el reporte, separado del consentimiento general; (2) SIC autorizada y verificada en el listado de la SB **al momento de contratar**; y (3) permiso guardado 6 meses. Sin esos tres elementos, la funcionalidad queda bloqueada o inexistente. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **NO ceder datos a bancos, desarrolladores ni terceros** sin el consentimiento granular y la finalidad informada (§2.1): el informe se comparte solo con quien el titular autorice.
- [ ] **NO afirmar aprobación, preaprobación, oferta ni compromiso** de financiamiento de ninguna entidad; copy y PDF siempre con el disclaimer de precalificación preliminar. Tampoco ejercer intermediación financiera (captar, prestar, garantizar) ni custodiar dinero/reservas.
- [ ] **NO presentarse como sujeto obligado AML/KYC** ni emitir reportes a la UAF, ROS, ni certificar debida diligencia/PEP/beneficiario final de un banco: la clasificación de KalificaRD (Ley 155-17 art. 33.c) está **pendiente de counsel dominicano** y, mientras tanto, el banco cliente conserva su propia debida diligencia. **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.
- [ ] **NO liquidar ni cobrar impuestos** (transferencia/IPI) ni garantizar exenciones; cualquier estimación es informativa con disclaimer y remisión a DGII/notario.
- [ ] **NO recoger datos sensibles innecesarios**, no guardar PII en logs, no publicar documentos en rutas públicas, no minimizar por rol: cada rol/org solo accede a lo autorizado (esto es también el criterio de aceptación de ISO/RBAC).
- [ ] **NO asumir transferencias internacionales válidas** por tener un proveedor en la nube: inventario de encargados/países y cláusulas según counsel (art. 80). **REQUIERE REVISIÓN JURÍDICA DOMINICANA**.

### 2.5 Decisiones pendientes de counsel (no se cierran en esta checklist)

- [ ] Texto final del aviso de privacidad e información previa, y de cada versión de consentimiento (con su hash/versión en el registro).
- [ ] Mecanismo válido de consentimiento electrónico y su valor probatorio; domicilio e identidad del responsable a consignar.
- [ ] Procedimiento ARCO completo: verificación de identidad, cómputo del plazo de 10 días hábiles, formatos y excepciones.
- [ ] Plazos de retención/eliminación por categoría y purga de backups; resolución del conflicto conservación vs. supresión.
- [ ] Si alguna vez se contrata una SIC: contrato, moneda/verificación de vigencia en lista SB y custodia del permiso por 6 meses.
- [ ] Contratos B2B: papel de responsable/encargado, qué conserva cada banco (DD/PEP/beneficiario final) y cláusulas de confidencialidad/seguridad (arts. 41–42).
- [ ] Clasificación AML de KalificaRD y, en su caso, programa de cumplimiento previo a operar. **REQUIERE REVISIÓN JURÍDICA DOMINICANA** en todos los puntos de esta lista.

---

## 3. Criterios de salida y firma del QA

**Bloqueantes (cualquiera = Fase 7 no terminada, aunque el resto pase):**
1. Cualquier fuga entre organizaciones —datos, metadatos, conteos, auditoría, documentos o informe— en ISO/INF-04/05/06.
2. `COMPRADOR` logra cambiar un estado por UI **o** por API (RBAC-01…03), o una sesión manipulada/expirada/revocada es aceptada (SES-01…09).
3. Informe por código accesible sin sesión, de otra organización, o sin el disclaimer/no-aprobación.
4. Datos reales de terceros en fixtures, logs, capturas o en el repo; secretos o contraseñas en código/registros.
5. `npm test`, `npm run typecheck` o `npm run build` en rojo en el commit evaluado, o ausencia de los tests automatizados de aislamiento/permisos de este incremento.
6. Consentimiento ausente, embebido/premarcado, sin versión/fecha/hora registradas, o cualquier consulta/cesión sin la autorización específica de §2.4.

| Campo | Valor |
|---|---|
| Commit/build evaluado | |
| Entorno (URL base, TTL de sesión, límite de subida vigente) | |
| Casos P / F / N-A justificados (listar IDs que fallan) | |
| Hallazgos bloqueantes abiertos | |
| Decisiones previas registradas (0.2 equivalencias, ISO-09, contrato 0.3) | |
| Ejecutor QA (nombre/rol) y fecha-hora | |
| Revisión jurídica dominicana (§2): responsable y fecha — **pendiente hasta firma de counsel** | **REQUIERE REVISIÓN JURÍDICA DOMINICANA** |

> Al cerrar el turno, el implementador deja constancia en `CHANGELOG.md` de qué se hizo, qué quedó pendiente y qué riesgos vio (regla de handoff de `AI_WORKING_AGREEMENT.md`); esta checklist no se marca cerrada sin esa nota.
