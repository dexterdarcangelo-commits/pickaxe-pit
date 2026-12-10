// Copies the game (index.html, css/, js/, icons and manifest) into www/, which Capacitor bundles into the apps.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of ['index.html', 'manifest.webmanifest']) cpSync(f, `www/${f}`);
for (const d of ['icons', 'css', 'js']) cpSync(d, `www/${d}`, { recursive: true });
console.log('Copied the game into www/');
