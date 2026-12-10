// Copies the game (index.html plus icons and manifest) into www/, which Capacitor bundles into the apps.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of ['index.html', 'manifest.webmanifest']) cpSync(f, `www/${f}`);
cpSync('icons', 'www/icons', { recursive: true });
console.log('Copied the game into www/');
