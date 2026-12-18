#!/usr/bin/env node
/**
 * Genera los secretos de producción de KalificaRD.
 * Uso: npm run gen-secrets
 * Copia la salida a las variables de entorno del host (NUNCA al repositorio).
 */
import crypto from 'node:crypto';

console.log('# KalificaRD — secretos generados (guárdalos en el gestor de secretos del host)');
console.log(`SESSION_SECRET=${crypto.randomBytes(48).toString('hex')}`);
console.log(`MFA_ENCRYPTION_KEY=${crypto.randomBytes(32).toString('base64')}`);
console.log('# Opcional: contraseña del primer admin si usas bootstrap por variables.');
console.log(`# KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD=${crypto.randomBytes(18).toString('base64url')}`);
