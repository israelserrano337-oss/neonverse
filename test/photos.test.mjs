// Fotos a pantalla completa: cubren siempre el cuadro y su brillo se mide en lo que se ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coverSize, lumaIn } from '../app/js/studios/photos.js';

test('sin giro ni desplazamiento, la foto mide lo mismo que el cuadro', () => {
  const [X, Y] = coverSize(0.38, 0.67, { x: 0, y: 0, z: 5 }, 0, 0);
  assert.ok(Math.abs(X / 1.9 - 1) < 0.01 && Math.abs(Y / 3.35 - 1) < 0.01);
});
test('girada y descentrada, sus cuatro esquinas caen fuera del cuadro', () => {
  for (const [x, y, rx, ry] of [[0.1, 0, 0, 0], [0, -0.2, 0.1, 0], [0.1, 0.05, 0, 0.35], [-0.15, 0.1, 0.15, -0.35], [0.05, 0.05, -0.1, 0.2]]) {
    const tx = 0.38, ty = 0.67, z = 5, [X, Y] = coverSize(tx, ty, { x, y, z }, rx, ry);
    // cada borde del cuadro, visto desde la foto: se recorre y se comprueba que cae dentro de ella
    const ax = [Math.cos(ry), 0, -Math.sin(ry)], ay = [Math.sin(rx) * Math.sin(ry), Math.cos(rx), Math.sin(rx) * Math.cos(ry)];
    const n = [ax[1] * ay[2] - ax[2] * ay[1], ax[2] * ay[0] - ax[0] * ay[2], ax[0] * ay[1] - ax[1] * ay[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], c = [x, y, -z];
    for (let i = -10; i <= 10; i++) for (const d of [[tx, ty * i / 10, -1], [-tx, ty * i / 10, -1], [tx * i / 10, ty, -1], [tx * i / 10, -ty, -1]]) {
      const k = dot(c, n) / dot(d, n), q = d.map((v, j) => v * k - c[j]);
      assert.ok(Math.abs(dot(q, ax)) <= X && Math.abs(dot(q, ay)) <= Y, `${[x, y, rx, ry]}: ${dot(q, ax)}/${X} ${dot(q, ay)}/${Y}`);
    }
  }
});
test('el brillo cuenta solo el trozo visible', () => {
  const g = Float32Array.from({ length: 2304 }, (_, i) => { const x = i % 48, y = Math.floor(i / 48); return x > 11 && x < 36 && y > 11 && y < 36 ? 0.9 : 0.1; });
  assert.ok(Math.abs(lumaIn(g, 0, 0, 1, 1) - 0.3) < 0.04);
  assert.ok(lumaIn(g, 0.3, 0.3, 0.7, 0.7) > 0.89);
  assert.ok(lumaIn(g, 0, 0, 1, 0.2) < 0.11);
});
