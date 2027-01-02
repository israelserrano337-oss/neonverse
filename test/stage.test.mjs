// Aro de barras y escenario: la pista del aro, las posturas de los focos y los colores propios.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ringTrack, ringAt, demoTrack, RING_BANDS as B } from '../app/js/audio/ring-track.js';
import { photoInRing, headPose, headTint, showFor, STAGE_PARAMS } from '../app/js/studios/stage.js';
import { barPlace, between, RING_PARAMS } from '../app/js/studios/ring.js';
import { EQ_BY_ID } from '../app/js/studios/equalizers.js';
import { TUNNEL_BY_ID } from '../app/js/studios/tunnels.js';
import { ownPalette, hasOwn, shaderMaterial, PAL_UNIFORMS } from '../app/js/engine/materials.js';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis, SyntheticAnalysis } from '../app/js/audio/analysis.js';
import { synthTrack } from './helpers.mjs';

// 20 s: fondo estable, un golpe en la banda 40 cada medio segundo y bombo cada segundo
const N = 2000, spec = new Uint8Array(N * B), thump = new Float32Array(N);
for (let f = 0; f < N; f++) for (let b = 0; b < B; b++) spec[f * B + b] = 120 + (b === 40 ? 90 * Math.exp(-(f % 50) * 0.12) : 1.5 * Math.sin(f * 0.7 + b * 2));
for (let f = 0; f < N; f++) thump[f] = f % 100 < 5 ? 1 : 0;
const T = ringTrack(spec, { thump }), at = (t, o) => { const r = ringAt(T, t, o); return { level: [...r.level], peak: [...r.peak] }; };

test('el aro da siempre lo mismo para el mismo instante, sin números raros y quieto en silencio', () => {
  const a = at(10.123); at(3); at(44.1); assert.deepEqual(at(10.123), a);
  for (const t of [-1, 0, 0.01, 10, 19.999, 20.5, 300]) { const r = at(t); assert.ok([...r.level, ...r.peak].every((v) => Number.isFinite(v) && v >= 0 && v < 1.3), `t ${t}`); }
  assert.ok(ringTrack(new Uint8Array(500 * B)).every((v) => v === 0), 'silencio');
  assert.equal(ringTrack(new Uint8Array(0)).length, 0);
});

test('cada golpe sube su barra deprisa y luego cae; el cuadrito espera y baja más despacio', () => {
  const hit = at(10.05), later = at(10.3);
  assert.ok(hit.level[40] > 0.7 && hit.level[40] > 3 * later.level[40], `${hit.level[40]} ${later.level[40]}`);
  assert.ok(hit.level[40] > 3 * hit.level[30], 'destaca entre sus vecinas');
  assert.ok(later.peak[40] > later.level[40] + 0.3);
  let prev = at(10.1);
  for (let t = 10.1 + 1 / 60; t < 10.48; t += 1 / 60) { const v = at(t); for (const k of ['level', 'peak']) { assert.ok(v[k][40] <= prev[k][40] + 0.02, `${k} sube en ${t}`); assert.ok(prev[k][40] - v[k][40] < 0.2, `${k} salta en ${t}`); } prev = v; }
  assert.ok(at(10.3, { hang: 2 }).peak[40] > later.peak[40] && at(10.2, { fall: 2 }).level[40] < at(10.2).level[40], 'las caídas se pueden ajustar');
});

test('el bombo levanta los graves aunque su espectro no se mueva, y nada sube de golpe entero', () => {
  assert.ok(at(10.05).level[2] > at(10.6).level[2] + 0.5); assert.ok(at(10.05).level[60] < 0.4);
  const all = new Uint8Array(1000 * B); for (let f = 0; f < 1000; f++) all.fill(f % 100 < 30 ? 250 : 60, f * B, (f + 1) * B); // toda la música a la vez
  const X = ringTrack(all), area = (t) => ringAt(X, t).level.reduce((p, v) => p + v, 0) / B;
  for (let t = 4; t < 8; t += 1 / 60) assert.ok(area(t + 1 / 60) - area(t) < 0.17, `subida de ${area(t + 1 / 60) - area(t)} en ${t}`);
});

test('la pista sale del análisis de cualquier canción, y sin canción hay una de muestra que se repite sin salto', () => {
  const { mono, sr } = synthTrack({ seconds: 12 }), a = new Analysis(analyze(mono, sr)), o = a.at(6);
  assert.equal(o.ring.length, a.d.frames * B); assert.equal(o.ringTime, 6); assert.ok([0, 1, 2].includes(o.force) && [0, 1, 2].includes(o.forcePrev) && Number.isInteger(o.phrase));
  const s = new SyntheticAnalysis(30), x = s.at(7.9999), y = ringAt(x.ring, x.ringTime).level.slice(), z = s.at(8.0001), w = ringAt(z.ring, z.ringTime).level;
  assert.equal(x.ring, demoTrack()); assert.ok(y.every((v, i) => Math.abs(v - w[i]) < 0.03), 'sin salto al repetirse');
});

test('reparto de la música en el aro: simétrico, continuo y con los graves donde se pide', () => {
  const n = 180, k = (l) => Array.from({ length: n }, (_, i) => barPlace(l, i, n)[0]);
  for (const l of ['down', 'up', 'quad', 'full']) { const v = k(l); for (let i = 0; i < n; i++) { assert.ok(v[i] >= 0 && v[i] <= 1); assert.ok(Math.abs(v[i] - v[(i + 1) % n]) < 0.1, `${l}: escalón en ${i}`); } if (l !== 'full') assert.ok(Math.abs(v[10] - v[n - 11]) < 1e-9, l); }
  assert.ok(k('down')[90] < 0.05 && k('down')[0] > 0.85); assert.ok(k('up')[0] < 0.05 && k('quad')[45] < 0.1 && k('quad')[22] > 0.8);
  assert.equal(between([0, 1, 0], 0.5), 1);
});

test('los focos cambian de postura en cada pulso, sin saltos, y nunca se encienden todos a la vez', () => {
  const rigs = STAGE_PARAMS.find((p) => p.key === 'rig').options.map((o) => o.value).filter((v) => v !== 'auto'); assert.equal(rigs.length, 8);
  const c = (pos) => ({ pos, t: pos * 0.48, kick: Math.exp(-(pos % 1) * 2.8), kickIndex: Math.floor(pos), band: () => 0.5, aim: 0.2 }), n = 6;
  for (const r of rigs) {
    const seen = new Set();
    for (let pos = 8; pos < 24; pos += 1 / 30) {
      let sum = 0;
      for (let i = 0; i < n; i++) { const [g, p] = headPose(r, i, n, c(pos)), [h] = headPose(r, i, n, c(pos + 1 / 300)); assert.ok(Number.isFinite(g) && Math.abs(g) < 1.5 && p > 0 && p < 1.6, `${r} ${g} ${p}`); if (pos % 1 < 0.95 || r !== 'hit') assert.ok(Math.abs(h - g) < 0.06, `${r}: salto de ${h - g} en ${pos}`); sum += p; if (i === 0) seen.add(Math.round(g * 20)); }
      assert.ok(sum / n < 1.15, `${r}: potencia media ${sum / n}`);
    }
    if (!['spot', 'bars'].includes(r)) assert.ok(seen.size > 4, `${r} se mueve`);
  }
  for (const l of ['gold', 'white', 'palette', 'swap', 'bar']) for (let pos = 0; pos < 24; pos += 0.13) for (const v of headTint(l, 2, 6, c(pos), false)) assert.ok(v >= 0 && v <= 1.0001, `${l} ${v}`);
});

test('el automático cambia de movimiento en cada frase y se anima con la fuerza de la canción', () => {
  for (const f of [0, 1, 2]) for (let i = -3; i < 30; i++) { const a = showFor(i, f), b = showFor(i + 1, f); assert.notEqual(a.rig, b.rig); assert.notEqual(a.floor, b.floor); assert.notEqual(a.lights, b.lights); }
  assert.ok(!['cross', 'chase', 'hit'].includes(showFor(3, 0).rig));
});

test('colores propios: solo cambian la capa que los tiene, y se pueden quitar', () => {
  const mk = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shaderMaterial({ vertex: '', fragment: '' })), g = new THREE.Group(), a = mk(), b = mk(); g.add(a);
  const before = PAL_UNIFORMS.uC0.value.getHexString(), own = ownPalette(g); own.set(['#00ff00', '#ffff00', '#ff0000']);
  assert.notEqual(a.material.uniforms.uC0, b.material.uniforms.uC0); assert.equal(PAL_UNIFORMS.uC0.value.getHexString(), before); assert.equal(b.material.uniforms.uC0, PAL_UNIFORMS.uC0);
  assert.equal(a.material.uniforms.uC0.value.getHexString(), new THREE.Color('#00ff00').getHexString());
  own.restore(); assert.equal(a.material.uniforms.uC0, PAL_UNIFORMS.uC0);
  assert.ok(hasOwn({ colors: ['#000', '#111', '#222'] }) && !hasOwn({}) && !hasOwn({ colors: null }));
});

test('la foto cabe en el aro en vertical, cuadrado y apaisado', () => {
  assert.deepEqual([photoInRing(9 / 16).frameScale, photoInRing(9 / 16).offsetY], [0.6, 0.24]);
  for (const r of [1, 16 / 9]) { const f = photoInRing(r); assert.equal(f.frame, 'circle'); assert.ok(f.frameScale + f.offsetY < 1); }
});

test('aro y escenario están en sus listas con sus controles; el aro va por encima de las fotos', () => {
  assert.ok(EQ_BY_ID.halo.over); assert.ok(TUNNEL_BY_ID.stage);
  for (const p of RING_PARAMS) assert.deepEqual(p.only, ['halo']); for (const p of STAGE_PARAMS) assert.deepEqual(p.only, ['stage']);
});

test('la pasada de los haces va a la mitad del cuadro, sin bajar de 240 ni pasar de 400 en el lado corto', async () => {
  const { beamSize } = await import('../app/js/studios/stage.js');
  assert.deepEqual(beamSize(720, 1280), [360, 640]);
  assert.deepEqual(beamSize(1080, 1920), [400, 711]);
  assert.deepEqual(beamSize(1920, 1080), [711, 400]);
  assert.deepEqual(beamSize(315, 560), [240, 427]);
  assert.deepEqual(beamSize(144, 256), [144, 256], 'nunca más grande que el cuadro');
});
