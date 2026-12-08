import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.navigator ??= { userAgent: 'node', platform: 'Linux', maxTouchPoints: 0 };
const { pickEncoder, ENCODERS } = await import('../app/js/export/Exporter.js');

test('Codificador automático: QuickSync solo si la prueba real pasó para ese códec', () => {
  const ok = { qsvH264: true, qsvH265: false };
  assert.equal(pickEncoder('auto', 'h264', ok), 'qsv');
  assert.equal(pickEncoder(undefined, 'h264', ok), 'qsv'); // proyectos antiguos sin ajuste guardado
  assert.equal(pickEncoder('auto', 'h265', ok), 'cpu');
  assert.equal(pickEncoder('auto', 'h264', { qsvH264: false }), 'cpu');
  assert.equal(pickEncoder('auto', 'h264', null), 'cpu');
  assert.equal(pickEncoder('cpu', 'h264', ok), 'cpu'); // la elección manual se respeta
  assert.equal(pickEncoder('qsv', 'h264', { qsvH264: false }), 'qsv');
  assert.deepEqual(ENCODERS.map((e) => e.value), ['auto', 'cpu', 'qsv']);
});

test('FFmpeg de escritorio: sin -shortest (en FFmpeg 6.0 recortaba el final del audio)', () => {
  const src = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.ok(!/'-shortest'/.test(src));
  assert.match(src, /'-t', o\.audio\.duration/); // el audio sigue limitado al tramo
});
