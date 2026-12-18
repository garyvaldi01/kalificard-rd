/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Imagen mínima para Docker/VPS: .next/standalone con solo lo necesario.
  output: 'standalone',
  poweredByHeader: false,
  // Nunca empaquetar datos privados ni secretos de desarrollo en el artefacto.
  outputFileTracingExcludes: {
    '*': ['**/private-data/**', '**/private-documents/**', '**/tests/**', '**/db/**'],
  },
  images: { remotePatterns: [] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // 'unsafe-inline' en scripts: excepción documentada de Next sin nonce (residual P1 en SEGURIDAD_REVIEW_FASE7B)
              "script-src 'self' 'unsafe-inline'",
              "object-src 'none'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data:",
              "connect-src 'self'",
              "frame-ancestors 'none'",
              'base-uri \'self\'',
            ].join('; '),
          },
          // HSTS solo tiene efecto sobre HTTPS (producción); en HTTP local es inocuo.
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
    ];
  },
};
export default nextConfig;
