#!/usr/bin/env node
import crypto from 'node:crypto';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString().trim();
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trim();

console.log('=== Ed25519 Key Pair Generated for BookSmith Renderer Hot-Updates ===\n');
console.log('1) Paste this PUBLIC key into RENDERER_UPDATE_PUBLIC_KEY_PEM in src/main/rendererUpdater.ts:\n');
console.log(pubPem);
console.log('\n2) Save this PRIVATE key as the GitHub Actions secret RENDERER_UPDATE_PRIVATE_KEY:\n');
console.log(privPem);
console.log('\n(Keep the private key secret — do NOT commit it to git.)');
