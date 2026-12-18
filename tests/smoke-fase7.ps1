$ErrorActionPreference = 'Stop'
$base = 'http://localhost:3100'
function J($s) { $s | ConvertTo-Json -Depth 8 }

# 1) Login incorrecto -> 401
try {
  Invoke-RestMethod "$base/api/auth/login" -Method Post -ContentType 'application/json' -Body (J @{email='agente@inmobiliaria.demo'; password='mala'}) | Out-Null
  'FAIL login malo aceptado'
} catch { "LOGIN_MALO_RECHAZADO: $($_.Exception.Response.StatusCode.value__)" }

# 2) Crear expediente público con snapshot MANIPULADO (dti falso 999) -> servidor recalcula 12.5
$data = @{ fullName='Persona Prueba'; email='prueba@correo.demo'; phone=''; nationality='Dominicana'; residency='DO_RESIDENT'; country='RD'; activity='EMPLOYEE'; grossMonthly='120000'; incomeCurrency='DOP'; monthlyObligations='15000'; capitalAvailable='2000000'; modality='financed'; propertyPrice='8000000'; downPayment='2000000'; annualRatePct='10'; termYears='20'; consentData=$true; consentCredit=$false; documents=@() }
$created = Invoke-RestMethod "$base/api/expedientes" -Method Post -ContentType 'application/json' -Body (J @{data=$data; resultSnapshot=@{dti=999}})
"CREADO code=$($created.expediente.code) dti_servidor=$($created.expediente.resultSnapshot.dti) org=$($created.expediente.orgId)"
$code = $created.expediente.code

# 3) Sin sesión: listar -> 401
try { Invoke-RestMethod "$base/api/expedientes" | Out-Null; 'FAIL lista anonima' } catch { "LISTA_ANONIMA_401: $($_.Exception.Response.StatusCode.value__)" }

# 4) Agente org-demo: NO debe ver el expediente público (otra org)
$sess = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod "$base/api/auth/login" -Method Post -ContentType 'application/json' -WebSession $sess -Body (J @{email='agente@inmobiliaria.demo'; password='agente123'}) | Out-Null
$listA = Invoke-RestMethod "$base/api/expedientes" -WebSession $sess
$veAgente = ($listA.expedientes | Where-Object { $_.code -eq $code }).Count
"AGENTE_VE_PUBLICO: $veAgente (esperado 0)"

# 5) Agente intenta cambiar estado del expediente público -> 403
try { Invoke-RestMethod "$base/api/expedientes" -Method Patch -ContentType 'application/json' -WebSession $sess -Body (J @{code=$code; status='EN_REVISION'}) | Out-Null; 'FAIL patch agente' } catch { "PATCH_AGENTE_OTRA_ORG_403: $($_.Exception.Response.StatusCode.value__)" }

# 6) Comprador login y PATCH -> 403 por rol
$sessB = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod "$base/api/auth/login" -Method Post -ContentType 'application/json' -WebSession $sessB -Body (J @{email='compradora@kalificard.com'; password='compradora123'}) | Out-Null
try { Invoke-RestMethod "$base/api/expedientes" -Method Patch -ContentType 'application/json' -WebSession $sessB -Body (J @{code=$code; status='EN_REVISION'}) | Out-Null; 'FAIL patch comprador' } catch { "PATCH_COMPRADOR_403: $($_.Exception.Response.StatusCode.value__)" }

# 7) Superadmin: ve todo y sí puede cambiar estado
$sessS = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod "$base/api/auth/login" -Method Post -ContentType 'application/json' -WebSession $sessS -Body (J @{email='superadmin@kalificard.com'; password='super123'}) | Out-Null
$listS = Invoke-RestMethod "$base/api/expedientes" -WebSession $sessS
"SUPERADMIN_VE: $(@($listS.expedientes | Where-Object { $_.code -eq $code }).Count) (esperado 1)"
$patched = Invoke-RestMethod "$base/api/expedientes" -Method Patch -ContentType 'application/json' -WebSession $sessS -Body (J @{code=$code; status='EN_REVISION'})
"PATCH_SUPERADMIN_OK estado=$($patched.expediente.status) auditoria=$($patched.expediente.audit.Count)"

# 8) Informe por código exacto sin sesión
$byCode = Invoke-RestMethod "$base/api/expedientes?code=$code"
"POR_CODIGO_OK email=$($byCode.expediente.data.email)"
