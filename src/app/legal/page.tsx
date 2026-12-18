export default function Legal() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-4xl font-bold tracking-tight">Legal</h1>

      <section id="privacidad" className="mt-10 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Política de privacidad</h2>
        <p className="mt-3 leading-relaxed text-slate-600">
          KalificaRD trata tus datos personales únicamente para generar tu precalificación preliminar, conforme a la Ley 172-13 de Protección Integral de Datos Personales de la República Dominicana.
          Necesitamos tu consentimiento libre, expreso e informado antes de guardar datos financieros (paso 9 del formulario).
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-600">
          <li><strong>Finalidad:</strong> calcular capacidad, generar tu informe y —solo con tu autorización— compartirlo con la inmobiliaria o banco que designes.</li>
          <li><strong>Sin burós en la calculadora:</strong> el simulador es anónimo. KalificaRD no opera como sociedad de información crediticia ni emite reportes de crédito propios.</li>
          <li><strong>Documentos:</strong> se almacenan en espacio privado y cifrado, nunca en rutas públicas. Solo accede el personal autorizado de tu organización, con registro de auditoría.</li>
          <li><strong>Tus derechos (ARCO):</strong> acceso, rectificación y oposición/eliminación. Escríbenos a hola@kalificard.com; respondemos en el plazo legal.</li>
          <li><strong>Conservación:</strong> mantenemos tu expediente mientras prestemos el servicio; si ejerces eliminación, borramos tus datos salvo obligación legal en contrario.</li>
        </ul>
      </section>

      <section id="terminos" className="mt-12 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Términos y condiciones</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-600">
          <li>KalificaRD ofrece una <strong>precalificación independiente</strong>. No es banco, no otorga financiamiento y no puede aprobar créditos.</li>
          <li>Las cifras se basan en <strong>la información que proporcionas</strong> y en escenarios que tú eliges; no verifican ingresos ni autenticidad documental sin revisión.</li>
          <li>Los datos bancarios mostrados (porcentajes, plazos) solo provienen de <strong>fuentes oficiales públicas</strong> citadas con fecha; si un dato no está verificado, se indica como pendiente de confirmación.</li>
          <li>Compartir tu informe con un banco o inmobiliaria no garantiza evaluación ni aprobación de ningún producto.</li>
          <li>Debes proporcionar información veraz. La detección de inconsistencias puede detener el proceso y derivarse a revisión humana.</li>
        </ul>
      </section>

      <section id="cookies" className="mt-12 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Cookies y almacenamiento local</h2>
        <p className="mt-3 leading-relaxed text-slate-600">
          En esta etapa el MVP guarda tu borrador y tus expedientes únicamente en el almacenamiento local de tu navegador (sin rastreo publicitario).
          Al pasar a producción se aplicará una política de cookies completa con consentimiento granular.
        </p>
      </section>

      <p className="mt-12 rounded-xl bg-paper p-4 text-sm text-slate-500">
        Estos textos tienen fines informativos del producto en desarrollo y están marcados para revisión jurídica dominicana previa al lanzamiento comercial (ver LEGAL_COMPLIANCE.md).
      </p>
    </main>
  );
}
