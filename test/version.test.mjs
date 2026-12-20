// La versión que muestra la app (y que va en el nombre del MP4) debe ser la de package.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../app/js/version.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('app/js/version.js coincide con package.json (ejecutar scripts/build-web.mjs tras cambiar la versión)', () => {
  assert.equal(APP_VERSION, pkg.version);
});

test('la interfaz muestra la versión y el MP4 la lleva en el nombre', async () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="app-ver"/);
  assert.match(html, /id="boot-ver"/);
  const src = readFileSync(new URL('../app/js/export/Exporter.js', import.meta.url), 'utf8');
  assert.match(src, /fileName: withVersion\(/);
});
