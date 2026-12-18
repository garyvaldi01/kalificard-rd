# BANCA_CONFIRMACIONES_2026-12-18 — Re-verificación APAP / Banesco / BHD

> Ejecutada directamente por el agente integrador (el agente de banca asignado alcanzó el límite de uso de la plataforma sin entregar). Solo fuentes oficiales leídas el 2026-12-18. Nada de memoria.

## APAP — vigencia de tasa: sigue PENDIENTE
- La página oficial https://www.apap.com.do/acerca-apap/tasas-de-interes/ sigue enlazando el mismo PDF «Tarifario Escala de Tasas Activas y Pasivas vigente 01 de Septiembre 2026».
- No hay tarifario más nuevo publicado en esa ruta. La inconsistencia interna (portada «vigente 01-sep-2026» vs nota p.7 «Tasa vigente hasta el 31 de agosto 2026») **permanece sin resolver → PENDIENTE DE CONFIRMACIÓN**. KalificaRD no muestra la tasa APAP como vigente; el 90%/40 años de la ficha de producto sí quedan VERIFICADOS (sin cambio).

## Banesco — tasa posterior al 11,25%: NO DISPONIBLE (enlace oficial roto)
- La ficha https://www.banesco.com.do/prestamos/hipotecarios/ (releída hoy) confirma lo ya registrado: «Increíble tasa al 11.25% por un año», «tasas fijas hasta 10 años» (duración de tasa fija, no plazo), 90% dominicanos (incl. residentes US/España/Canadá), 65% extranjeros residentes US/España/Canadá en US$.
- El enlace «Tarifario» (https://contigo.banesco.do/Tarifario) redirige 302 a `https://www.banesco.com.do/wp-content/uploads/2026/11/Tarifario-Productos-y-Servicios-Banesco-Septiembre-2026.pdf`, que devuelve **404 Not Found** (verificado por fetch y por `curl -I` el 2026-12-18).
- Conclusión: la tasa posterior al primer año y el tarifario vigente quedan **NO DISPONIBLE / PENDIENTE** hasta que Banesco repare el enlace o se confirme en sucursal. Ningún dato nuevo entra al registro.

## BHD Hipotecario Fijo — duración de cuota fija: sigue PENDIENTE
- Sin cambio frente a la matriz: «hasta 15 años [de tasa fija] y hasta 20 años para pagar» (intro) vs «Hasta 20 años de cuota fija» (beneficios). La ambigüedad 15 vs 20 años **permanece PENDIENTE**; no se publica ninguna de las dos como verificada en el registro de KalificaRD (solo el 80% y las notas ya verificadas).

## Acción en producto
Ningún cambio en `src/lib/banks.ts`: estos tres puntos ya figuraban como PENDIENTE/NO DISPONIBLE. Este documento deja la evidencia de re-verificación fechada.
