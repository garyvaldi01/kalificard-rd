#!/usr/bin/env node
/**
 * Limpieza post-build del artefacto standalone.
 * Next puede arrastrar archivos del proyecto referenciados por rutas dinámicas
 * (p. ej. private-data/ con secretos de desarrollo). Nunca deben viajar en la imagen.
 * Falla el build si el artefacto no existe, para no desplegar algo incompleto.
 */
import fs from 'node:fs';
import path from 'node:path';

const standalone = path.join(process.cwd(), '.next', 'standalone');

if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  console.error('ERROR: .next/standalone/server.js no existe. ¿Se ejecutó `next build` con output: standalone?');
  process.exit(1);
}

const forbidden = ['private-data', 'private-documents', 'tests', 'db', '.env', '.env.local', '.env.production'];
let removed = 0;
for (const name of forbidden) {
  const target = path.join(standalone, name);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    removed++;
    console.log(`  limpiado del standalone: ${name}`);
  }
}

// Next no copia static/public al standalone: se hace aquí para que
// `npm run start:standalone` funcione igual que la imagen Docker.
const staticSrc = path.join(process.cwd(), '.next', 'static');
const staticDst = path.join(standalone, '.next', 'static');
if (fs.existsSync(staticSrc)) {
  fs.cpSync(staticSrc, staticDst, { recursive: true });
}
const publicSrc = path.join(process.cwd(), 'public');
const publicDst = path.join(standalone, 'public');
if (fs.existsSync(publicSrc)) {
  fs.cpSync(publicSrc, publicDst, { recursive: true });
}

console.log(`OK  standalone limpio (${removed} elemento(s) privado(s) eliminado(s)) y con static/public.`);
