// Aro de barras: niveles calculados solo con t, sin estado, y colocación de las fotos dentro del aro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { haloLevels, photoInRing } from '../app/js/studios/stage.js';
import { EQ_BY_ID } from '../app/js/studios/equalizers.js';
import { TUNNEL_BY_ID } from '../app/js/studios/tunnels.js';

// Graves altos y casi planos, y un golpe en la banda 20 cada medio segundo
const at = (t, out) => { for (let i = 0; i < 32; i++) out[i] = i < 8 ? 0.87 : 0.4; out[20] += 0.35 * Math.exp(-(((t % 0.5) + 0.5) % 0.5) * 12); return out; };
const all = (a) => [...a.level, ...a.peak];

test('el aro da siempre lo mismo para el mismo instante y nunca números raros', () => {
  const a = all(haloLevels(at, 10)); haloLevels(at, 3); haloLevels(at, 44.1);
  assert.deepEqual(all(haloLevels(at, 10)), a);
  for (const t of [0, 0.01, 10, 300]) assert.ok(all(haloLevels(at, t)).every((v) => Number.isFinite(v) && v >= 0 && v < 4));
  assert.ok(all(haloLevels((_, out) => out.fill(0), 5)).every((v) => v === 0), 'en silencio no hay barras');
});

test('cada pico sube su barra y el cuadrito baja después, despacio', () => {
  const hit = haloLevels(at, 10.02), later = haloLevels(at, 10.3);
  assert.ok(hit.level[20] > 2 * later.level[20], `${hit.level[20]} ${later.level[20]}`);
  assert.ok(later.peak[20] > later.level[20] + 0.2);
  // Entre golpes solo baja, y sin temblar aunque los fotogramas no caigan en los instantes muestreados
  let prev = Infinity;
  for (let t = 10.04; t < 10.49; t += 1 / 60) { const v = haloLevels(at, t).peak[20]; assert.ok(v <= prev + 1e-6, `${t}: ${v} > ${prev}`); assert.ok(prev === Infinity || prev - v < 0.06, `salto en ${t}`); prev = v; }
});

test('el bombo levanta los graves aunque su espectro apenas se mueva', () => {
  const quiet = haloLevels(at, 10.25), kick = haloLevels(at, 10.25, { kick: 1, ages: [0] });
  assert.ok(kick.level[0] > quiet.level[0] + 0.3);
  assert.equal(kick.level[25], quiet.level[25]);
});

test('la foto cabe en el aro en vertical, cuadrado y apaisado', () => {
  assert.deepEqual([photoInRing(9 / 16).frameScale, photoInRing(9 / 16).offsetY], [0.6, 0.24]);
  for (const r of [1, 16 / 9]) { const f = photoInRing(r); assert.equal(f.frame, 'circle'); assert.ok(f.frameScale / Math.min(1, 1) + f.offsetY < 1); }
});

test('aro y escenario están en sus listas; el aro va por encima de las fotos', () => {
  assert.ok(EQ_BY_ID.halo.over); assert.ok(TUNNEL_BY_ID.stage);
});
