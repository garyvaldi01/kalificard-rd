# BANCA_REINTENTO_2026-12-18 — Reintento de 4 entidades bloqueadas (Popular, Banreservas, Banco Caribe, Asociación Cibao)

**KalificaRD.com · Fecha de los intentos: 2026-12-18 · Alcance exclusivo: las 4 entidades que en `BANK_REQUIREMENTS_MATRIX.md` quedaron NO DISPONIBLE por 403/Incapsula.**
**Regla aplicada:** solo se consignan datos efectivamente leídos en una URL oficial citada en este archivo. Ninguna tasa, porcentaje, plazo ni requisito proviene de memoria, prensa ni agregadores.

> Clasificación: **VERIFICADA** = texto leído el 2026-12-18 en la URL oficial exacta citada · **PENDIENTE** = texto leído con ambigüedad o aplicabilidad no confirmada · **NO DISPONIBLE** = no leído en fuente oficial accesible (no se inventa).

## Método y salvedad de canal (transparencia)

1. **`websearch` no respondió:** las 4 consultas `site:` (una por banco) devolvieron **HTTP 402** el 2026-12-18. No se usa ningún snippet de buscador como evidencia ni para descubrir URL.
2. **`webfetch`:** se intentó en cada dominio/ruta de la tabla de intentos de cada banco. Resultados literales: vacío/sin contenido (Popular), error de transporte (Banreservas `gob.do`) o `StatusCode: non 2xx status code (403 GET …)`.
3. **`curl.exe` con user-agent de navegador** (mismo canal ya usado en la matrice para constatar bloqueos): se usó para obtener código HTTP, tamaño y URL final, y —solo cuando devolvió el HTML/PDF real del sitio oficial (Asociación Cibao)— para leer ese contenido descargado. Cuando `curl` devolvió la página Incapsula o un cuerpo de ~370–420 bytes, se registra como bloqueo y **no** se extrae ningún dato de producto.

## Resumen

| Banco | Resultado del reintento 2026-12-18 | Datos de producto leídos |
|---|---|---|
| Banco Popular | Sigue bloqueado (Incapsula) en todos los dominios/rutas | Ninguno — todo NO DISPONIBLE |
| Banreservas | Sigue bloqueado (403; `gob.do` no resuelve) | Ninguno — todo NO DISPONIBLE |
| Banco Caribe | Sigue bloqueado (403) | Ninguno — todo NO DISPONIBLE |
| Asociación Cibao (ACAP) | **`webfetch` 403, pero `curl` 200** vía redirección oficial `acap.com.do → cibao.com.do`; ficha de producto y PDF enlazado leídos | Sí — ver §4 (con salvedad de canal) |

---

## 1. Banco Popular (Dominicano)

### URL oficiales exactas intentadas y resultado

| URL exacta intentada | `webfetch` | `curl` (código · bytes · URL final) |
|---|---|---|
| https://www.popular.com.do/ | Salida vacía, sin contenido de producto | 403 · 958 · https://www.popularenlinea.com/ |
| https://popular.com.do/ | Salida vacía, sin contenido de producto | 403 · 959 · https://www.popularenlinea.com/ |
| https://www.popularenlinea.com/ | Salida vacía, sin contenido de producto | **200 · 1.029–1.031 · cuerpo Incapsula** (ver abajo) |
| https://popularenlinea.com/ | — (probada por `curl`) | 403 · 957 · sin redirección final distinta |
| http://www.popularenlinea.com/ | — (probada por `curl`) | 200 · 1.032 · https://www.popularenlinea.com/ |
| https://www.popularenlinea.com/robots.txt | — | 403 · 958 · https://popularenlinea.com/robots.txt |
| https://www.popularenlinea.com/sitemap.xml | — | 403 · 958 · https://popularenlinea.com/sitemap.xml |
| https://www.popularenlinea.com/prestamos-hipotecarios *(intento directo; no descubierta desde página enlazada porque la home no abre)* | — | 200 · 1.032 · mismo patrón de tamaño Incapsula, sin contenido de producto leído |
| https://www.popularenlinea.com/personas/prestamos-hipotecarios *(intento directo, ídem)* | — | 200 · 1.028 · ídem |

**Evidencia del bloqueo (cuerpo efectivamente descargado de https://www.popularenlinea.com/ , 1.031 bytes):** iframe de Incapsula con el texto literal *“Request unsuccessful. Incapsula incident ID: 1314000900005916817-10203575366063752”*. Es un HTTP 200 de página de bloqueo, no contenido de producto.

### Datos

| Campo | Valor | Clasificación |
|---|---|---|
| Tasa %, plazo máximo, % financiamiento, moneda | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |
| Requisitos (general, exterior, extranjero, independiente) | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |

> Al no abrir ni la home ni robots/sitemap, tampoco fue posible «descubrir» una URL de producto hipotecario desde páginas oficiales enlazadas: no hay enlace oficial leído del que partir.

---

## 2. Banreservas

### URL oficiales exactas intentadas y resultado

| URL exacta intentada | `webfetch` | `curl` (código · bytes · URL final) |
|---|---|---|
| https://www.banreservas.gob.do/ | Error de transporte (`Transport error (GET https://www.banreservas.gob.do/)`) | **000 · 0 bytes · exit 6 (no se resuelve el host)**; `Resolve-DnsName www.banreservas.gob.do` y `banreservas.gob.do` sin resultado el 2026-12-18 |
| https://banreservas.gob.do/ | — | 000 · 0 (mismo fallo de resolución) |
| https://www.banreservas.com/ | 403 `StatusCode: non 2xx status code (403 GET https://www.banreservas.com/)` | 403 · 373 |
| https://www.banreservas.com.do/ | 403 (`403 GET https://www.banreservas.com.do/`) | 403 · 380 |
| https://banreservas.com/ | — | 403 · 365 · https://www.banreservas.com/ |
| http://www.banreservas.com/ | — | 403 · 373 |
| https://www.banreservas.com/robots.txt | — | 403 · 387 |
| https://www.banreservas.com/sitemap.xml | — | 403 · 388 |
| https://www.banreservas.com.do/robots.txt | — | 403 · 394 |
| https://www.banreservas.com/prestamos-hipotecarios *(intento directo; no descubierta, la home no abre)* | — | 403 · 399 |
| https://www.banreservas.com/personas/prestamos-hipotecarios *(intento directo, ídem)* | — | 403 · 412 |

### Datos

| Campo | Valor | Clasificación |
|---|---|---|
| Tasa %, plazo máximo, % financiamiento, moneda | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |
| Requisitos (general, exterior, extranjero, independiente) | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |

> El entregable para Banreservas es la evidencia del bloqueo: `.com`/`.com.do` devuelven 403 en toda ruta probada y el dominio alterno `.gob.do` no resolvió DNS en este intento. No se afirma que `banreservas.gob.do` no sea un dominio de la entidad; solo que **no fue accesible** el 2026-12-18.

---

## 3. Banco Caribe

### URL oficiales exactas intentadas y resultado

| URL exacta intentada | `webfetch` | `curl` (código · bytes · URL final) |
|---|---|---|
| https://www.bancocaribe.com.do/ | 403 (`403 GET https://www.bancocaribe.com.do/`) | 403 · 380 |
| https://bancocaribe.com.do/ | 403 (`403 GET https://www.bancocaribe.com.do/`, tras redirección al host con `www`) | 403 · 380 · https://www.bancocaribe.com.do/ |
| https://www.bancocaribe.com/ | — | 000 · 0 (sin respuesta) |
| http://www.bancocaribe.com.do/ | — | 403 · 378 |
| https://www.bancocaribe.com.do/robots.txt | — | 403 · 392 |
| https://www.bancocaribe.com.do/sitemap.xml | — | 403 · 395 |
| https://www.bancocaribe.com.do/prestamos-hipotecarios *(intento directo; no descubierta, la home no abre)* | — | 403 · 406 |
| https://www.bancocaribe.com.do/personas/prestamos-hipotecarios *(intento directo, ídem)* | — | 403 · 419 |

### Datos

| Campo | Valor | Clasificación |
|---|---|---|
| Tasa %, plazo máximo, % financiamiento, moneda | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |
| Requisitos (general, exterior, extranjero, independiente) | No leído en ninguna URL oficial accesible | **NO DISPONIBLE** |

---

## 4. Asociación Cibao de Ahorros y Préstamos (ACAP) — **desbloqueada por ruta oficial alterna**

### 4.1 URL oficiales exactas intentadas y resultado

| URL exacta intentada | `webfetch` | `curl` (código · bytes · URL final) |
|---|---|---|
| https://www.acap.com.do/ | 403 (`403 GET https://www.acap.com.do/`) | **200 · 120.397 · https://cibao.com.do/banca-personal/?tab=persona** (redirección del dominio oficial) |
| https://acap.com.do/ | 403 (`403 GET https://acap.com.do/`) | **200 · 120.432 · https://cibao.com.do/banca-personal/?tab=persona** |
| https://cibao.com.do/ | 403 (`403 GET https://cibao.com.do/`) | 302 inicial localizada en cabeceras hacia `/banca-personal/?tab=persona` (host `www.cibao.com.do`) |
| https://www.cibao.com.do/ | 403 (`403 GET https://www.cibao.com.do/`) | — (ver fila siguiente) |
| https://www.cibao.com.do/banca-personal/?tab=persona | 403 (`403 GET …`) | 200 vía la redirección anterior (HTML leído, 120.397 bytes) |
| **https://www.cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/** *(descubierta como enlace interno `href="/banca-personal/prestamos/prestamos-hipotecarios/"` en el HTML de la home anterior)* | 403 (`403 GET https://www.cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/`) | **200 · 99.616 · HTML leído** |
| https://cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/ | 403 (`403 GET https://cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/`) | — (misma ficha en host sin `www`; no descargada por separado) |
| **https://www.cibao.com.do/media/n2qiiubo/ficha-técnica-producto-préstamo-hipotecario-personal.pdf** *(PDF «Ficha técnica» enlazado desde la ficha de producto leída)* | — (no intentada por `webfetch`) | **Descargado por `curl`: 288.155 bytes, 5 páginas; texto extraído con pypdf y leído el 2026-12-18** |

**Salvedad obligada:** en ACAP, `webfetch` devolvió **403 en todas las URL** anteriores; el contenido se leyó del HTML/PDF que `curl` descargó de esas mismas URL oficiales (la redirección `acap.com.do → cibao.com.do` parte del dominio oficial). Los datos siguientes se clasifican VERIFICADA porque el texto se leyó efectivamente de esas fuentes el 2026-12-18, pero el canal de lectura es `curl`, no `webfetch` — así debe constar si se publican en KalificaRD.

### 4.2 Datos efectivamente leídos — Asociación Cibao, Préstamos Hipotecarios

Fuentes: ficha de producto https://www.cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/ (HTML, 99.616 bytes) y PDF oficial enlazado desde ella, https://www.cibao.com.do/media/n2qiiubo/ficha-técnica-producto-préstamo-hipotecario-personal.pdf (5 págs.; en el PDF: «Fecha última actualización: 14/08/2026 · Fecha de entrada en vigor: 14/09/2026»).

| Dato | Texto/valores leídos | Clasificación |
|---|---|---|
| % Financiamiento | *“Te otorgamos hasta el 90 % del valor de tasación para financiar la compra de tu vivienda”* (web); *“hasta un 90% del valor de la tasación”* (ficha PDF) | **VERIFICADA** |
| Plazo máximo | *“Cuentas con plazos de hasta 40 años para pagar”* (web); *“Plazo de hasta 40 años para pagar”* (ficha) | **VERIFICADA** |
| Plazo mínimo | *“Plazo mínimo 12 meses”* (sección Tarifario de la ficha PDF) | **VERIFICADA** |
| Tasa de interés % (numérica) | La ficha PDF dice *“Tasa de interés anual nominal — Ver tarifario de tasas de referencia”* y, como frase comercial sin cifra, *“Disfruta de la tasa más competitiva del mercado”*. No se publica un % nominal numérico en la ficha de producto ni en el PDF leídos | **NO DISPONIBLE** (numérica) |
| TAE | El PDF imprime *“Tasa anual efectiva (TAE) 0.00% (I+MS+G+C)/M/P*12”* junto a la fórmula de cálculo: parece valor de plantilla/fórmula, no una tasa ofertada utilizable | **PENDIENTE** — no publicar «0,00%» como tasa sin confirmación de la entidad |
| Moneda | No se afirma moneda del préstamo en la web ni en el PDF leídos; los montos/cargos del PDF se expresan en RD$ (eso no se convierte en afirmación de moneda del crédito) | **NO DISPONIBLE** (explícita) |
| Cuota Flexible / abonos | *“modalidad de Cuota Flexible, que te permite realizar abonos programados, hasta dos veces al año (anual o semestral)”*; débito automático desde la cuenta de ahorros; opción de incluir gastos por servicio en el monto a financiar si no excede el máximo a prestar (web) | **VERIFICADA** |
| Requisitos generales (web) | Formulario de solicitud de préstamo hipotecario completado; copia de cédula de identidad o pasaporte si eres extranjero; apertura de cuenta de ahorros en Asociación Cibao; solicitar seguro de vida (opcional) para el deudor y de incendio para la vivienda | **VERIFICADA** |
| Requisitos asalariado | *“Carta de trabajo de la institución donde laboras (asalariado)”* (web). Además, en la ficha PDF, entre las evidencias para residentes en el país: carta de trabajo y estados de cuenta bancarias de los tres cortes anteriores a la solicitud (junto a otras evidencias alternativas listadas en el PDF) | **VERIFICADA** |
| Requisitos independiente | Web: *“Si trabajas de manera independiente: Documentos que comprueben a qué actividad te dedicas y los ingresos que percibes por la misma”* | **VERIFICADA** |
| Jubilado/pensionado | Web: *“Certificación de la empresa”* (tal cual, en el apartado *“Si eres Jubilado/pensionado”*) | **VERIFICADA** (texto literal; alcance **[PENDIENTE]** de precisión) |
| Evidencias financieras por monto de deuda (ficha PDF) | Deuda consolidada en el Sistema Financiero Nacional (incluido el préstamo) ≤RD$5.000.000: estados financieros firmados por los solicitantes con el modelo de la Asociación (a opción del solicitante, firmados por CPA). >RD$5.000.000 y <RD$25.000.000: estados financieros con menos de 6 meses de antigüedad firmados por CPA. ≥RD$25.000.000: estados financieros auditados (firma registrada en ICPARD o en el Colegio Dominicano de Contadores Públicos, Inc.) con copia del IR-1 coincidente; si tienen más de 6 meses, además estados preparados por CPA | **VERIFICADA** (PDF) |
| Documentación de la garantía (ficha PDF) | Certificado de título o constancia anotada; para construcción, planos aprobados por Obras Públicas y presupuesto; certificación del estado jurídico del inmueble; IPI (Vivienda Suntuaria y Solares Urbanos no Edificados); tasación del inmueble; copia de cédula del vendedor persona física o, si es persona moral, documentación constitutiva | **VERIFICADA** |
| Extranjero (no residente / estatus migratorio) | Web, *“En caso de ser extranjero, adicionalmente debes presentar”*: copia del documento del organismo oficial para extranjeros con estatus de No Residente — carné de la Dirección General de Migración (Trabajador Temporero o Estudiante) o carné del Ministerio de Relaciones Exteriores para los descritos en el Art. 37 de la Ley n.º 285-04 (p. ej., funcionarios diplomáticos/consulares y representantes de organismos internacionales) — y copia de uno o más documentos de identidad del país de origen. Base general en web: pasaporte si eres extranjero | **VERIFICADA** |
| Residentes en el extranjero (exterior) | Ficha PDF, apartado *“Evidencias de ingresos para residentes en el extranjero”*: Income Tax del último año; Formulario W-2 (Wages and Tax Statement); últimos tres comprobantes y/o volantes de pago de nómina; estados de cuentas bancarias de los tres cortes anteriores a la solicitud; opcional, volantes de pago year-to-date (YTD). El apartado se transcribe tal cual; el PDF leído no limita ese apartado a una nacionalidad concreta | **VERIFICADA** (apartado PDF); nacionalidad/segmento exacto **[PENDIENTE]** de delimitación |
| Costos/impuestos (ficha PDF) | Compra: Impuesto de Transferencia Inmobiliaria 3% y gastos de tramitación e informe de crédito. Construcción/remodelación: costo de inscripción de hipoteca 2%, gastos de tramitación e informe de crédito (y, en refinanciamiento, certificación de balance y copia del contrato suscrito) | **VERIFICADA** |
| Cargos del tarifario de la ficha PDF | Trámite: <RD$1.200.000 RD$5.400; de RD$1.200.000,01 a RD$13.500.000, 0,45% del préstamo; >RD$13.500.000,01 RD$60.000. Legalización de contrato RD$2.360. Mora 4,00%. Abonos extraordinarios mayores al 20% del capital: 2,50% del valor amortizado de 0 a 36 meses. Cancelación anticipada: 3,00% del capital a cancelar de 0 a 36 meses (el cuerpo de la web remite además al tarifario vigente para la penalidad si hay menos de tres años) | **VERIFICADA** (_pdf, vigencia declarada 14/09/2026) |

---

## 5. Cierre

- **Popular, Banreservas y Banco Caribe permanecen NO DISPONIBLES** tras este reintento por rutas alternas oficiales: Popular devuelve el bloqueo Incapsula («Request unsuccessful») incluso con HTTP 200; Banreservas devuelve 403 en `.com`/`.com.do` y no resuelve `banreservas.gob.do`; Banco Caribe devuelve 403 en toda ruta probada. La evidencia son los códigos/tamaños/URL finales de las tablas §1–§3.
- **Asociación Cibao sí aportó datos leíbles** por la redirección oficial `acap.com.do → cibao.com.do`, con la salvedad de canal anotada en §4.1 (`webfetch` 403 en todo; lectura por `curl` del HTML/PDF oficial). Su tasa nominal % numérica sigue **NO DISPONIBLE** en la ficha y el PDF leídos (remiten a un tarifario de referencias no enlazado en esas fuentes), y la TAE «0,00%» impresa queda **[PENDIENTE]**, no publicable como tasa.
- No se ha editado `BANK_REQUIREMENTS_MATRIX.md` ni código alguno: este archivo es el único entregable de este reintento, para que el documento principal se actualice en una pasada separada si se aprueba.

*Fin de BANCA_REINTENTO_2026-12-18.md*
