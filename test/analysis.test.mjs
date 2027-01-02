import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis } from '../app/js/audio/analysis.js';
import { synthTrack } from './helpers.mjs';

test('BPM 128 detectado y golpes alineados con el bombo', () => {
  const { mono, sr } = synthTrack({ bpm: 128, seconds: 40 });
  const r = analyze(mono, sr);
  assert.ok(Math.abs(r.bpm - 128) < 1.5, `bpm ${r.bpm}`);
  const beat = 60 / 128;
  let err = 0, n = 0;
  for (const b of r.beats) { if (b < 1 || b > 39) continue; const d = ((b % beat) + beat) % beat; err += Math.min(d, beat - d); n++; }
  assert.ok(err / n < 0.03, `desfase medio ${(err / n * 1000).toFixed(1)} ms`);
});

test('Tempo a la mitad corregido (160 BPM no sale como 80)', () => {
  const { mono, sr } = synthTrack({ bpm: 160, seconds: 30 });
  const r = analyze(mono, sr);
  assert.ok(Math.abs(r.bpm - 160) < 2, `bpm ${r.bpm}`);
});

test('Secciones: la pausa sin bombo tiene menos energía que el resto', () => {
  const { mono, sr } = synthTrack({ bpm: 125, seconds: 90, breakAt: 38.4, breakLen: 23.04 });
  const r = analyze(mono, sr);
  assert.ok(r.sections.length >= 2, `secciones ${r.sections.length}`);
  const a = new Analysis(r);
  const inBreak = a.sectionAt(50), loud = a.sectionAt(75);
  assert.ok(inBreak.energy < loud.energy, `pausa ${inBreak.energy} vs ${loud.energy}`);
  assert.ok(['break', 'intro', 'verse', 'build'].includes(inBreak.type), inBreak.type);
});

test('Lectura pura: at(t) devuelve lo mismo en cualquier orden', () => {
  const { mono, sr } = synthTrack({ bpm: 128, seconds: 12 });
  const a = new Analysis(analyze(mono, sr));
  const ts = [3.21, 0.5, 7.77, 3.21, 11.9, 0.5];
  const snap = (t) => { const o = a.at(t); return JSON.stringify([o.bass, o.mid, o.treble, o.beat, o.beatPos, o.travel, Array.from(o.spectrum)]); };
  const first = new Map();
  for (const t of ts) { const s = snap(t); if (first.has(t)) assert.equal(s, first.get(t)); else first.set(t, s); }
  for (const t of [0, 1, 5, 11.99]) { const o = a.at(t); for (const k of ['bass', 'lowMid', 'mid', 'highMid', 'treble', 'energy', 'beat']) assert.ok(o[k] >= 0 && o[k] <= 1.0001 && Number.isFinite(o[k]), `${k}=${o[k]}`); }
});

test('Golpes de batería: coinciden con el bombo y no aparecen en la pausa sin batería', () => {
  const { mono, sr } = synthTrack({ bpm: 128, seconds: 40, breakAt: 15, breakLen: 10 });
  const a = new Analysis(analyze(mono, sr));
  const hits = a.drumHits({ mode: 'hits', minGap: 0.25 });
  const beat = 60 / 128;
  const inBreak = hits.filter((h) => h.t > 15.3 && h.t < 24.7).length;
  const outside = hits.filter((h) => h.t < 14.7 || h.t > 25.3);
  assert.ok(outside.length > (30 / beat) * 0.8, `pocos golpes: ${outside.length}`);
  assert.ok(inBreak <= 2, `golpes en la pausa: ${inBreak}`);
  let err = 0; for (const h of outside) { const d = ((h.t % beat) + beat) % beat; err += Math.min(d, beat - d); }
  assert.ok(err / outside.length < 0.035, `desfase medio ${(err / outside.length * 1000).toFixed(1)} ms`);
  const kicks = a.drumHits({ mode: 'kicks', minGap: 0.25 });
  assert.ok(Math.abs(kicks.length - outside.length) < outside.length * 0.25);
});

test('Pulso del bombo (2.9.7): sube antes del golpe, pico en el golpe y sin escalones entre fotogramas', async () => {
  const { PULSE_RISE } = await import('../app/js/audio/analysis.js');
  const { mono, sr } = synthTrack({ bpm: 165, seconds: 20 });
  const a = new Analysis(analyze(mono, sr));
  const kicks = a.drumHits({ mode: 'kicks', minGap: 0.2 });
  assert.ok(kicks.length > 20, `pocos bombos: ${kicks.length}`);
  let maxStep = 0, prev = null;
  for (let f = 0; f < 20 * 60; f++) { const v = a.at(f / 60).kickPulse; if (prev != null) maxStep = Math.max(maxStep, Math.abs(v - prev)); prev = v; }
  // antes saltaba de ~0 a ~1 en un fotograma; ahora la subida dura 0,1 s (6 fotogramas a 60 FPS) y la caída es exponencial
  assert.ok(maxStep < 0.45, `escalón del pulso entre fotogramas: ${maxStep.toFixed(2)}`);
  const k = kicks[10];
  const atKick = a.at(k.t).kickPulse, before = a.at(k.t - PULSE_RISE / 2).kickPulse, after = a.at(k.t + 0.05).kickPulse;
  assert.ok(atKick >= before && atKick >= after, `el pico no cae en el golpe: ${before.toFixed(2)} ${atKick.toFixed(2)} ${after.toFixed(2)}`);
});

/** Patrón de 16 semicorcheas: k bombo, s caja o palmada, h charles. */
function pattern(bpm, k, s, h, seconds = 30, sr = 44100, drift = 0) {
  const x = new Float32Array(seconds * sr); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const put = (t0, f) => { const a = Math.floor(t0 * sr); for (let i = 0; i < sr * 0.25 && a + i < x.length; i++) x[a + i] += f(i / sr); };
  const at = []; let t = 0;
  for (let n = 0; t < seconds; n++) {
    at.push(t); const c = n % 16;
    if (k[c] === 'k') put(t, (u) => 0.8 * Math.sin(2 * Math.PI * (50 * u - 9 * Math.exp(-u * 35))) * Math.exp(-u * 14) + (u < 0.004 ? rnd() * 0.08 : 0));
    if (s[c] === 's') put(t, (u) => 0.35 * rnd() * Math.exp(-u * 22) + 0.25 * Math.sin(2 * Math.PI * 190 * u) * Math.exp(-u * 25));
    if (h[c] === 'h') put(t, (u) => 0.1 * rnd() * Math.exp(-u * 80));
    t += 15 / (bpm * (1 + drift * Math.sin(t * 0.5)));
  }
  return { mono: x, sr, at };
}
const phaseError = (beats, q) => { const e = beats.filter((t) => t > 2).map((t) => Math.abs(t / q - Math.round(t / q)) * q); return e.reduce((a, b) => a + b, 0) / e.length; };

test('Tempo en ritmos sincopados (2.18.0): un dembow a 125 no sale como 100, y los pulsos no caen a contratiempo', () => {
  for (const [name, bpm, k, s] of [['3-3-2 con palmada', 125, 'k..k..k.k..k..k.', '....s.......s...'], ['dembow', 95, 'k...k...k...k...', '...s..s....s..s.'], ['trap', 140, 'k.....k...k.....', '........s.......'], ['hip-hop', 90, 'k......k..k.....', '....s.......s...'], ['afro', 115, 'k..k..k...k.k...', '....s.......s..s']]) {
    const { mono, sr } = pattern(bpm, k, s, 'h.h.h.h.h.h.h.h.'), r = analyze(mono, sr);
    assert.ok(Math.abs(r.bpm - bpm) < 0.3, `${name}: ${r.bpm} en vez de ${bpm}`);
    assert.ok(phaseError([...r.beats], 60 / bpm) < 0.03, `${name}: pulsos a ${Math.round(phaseError([...r.beats], 60 / bpm) * 1000)} ms`);
    const bar = (r.beats[r.downbeat + 4] / (60 / bpm)) % 2; assert.ok(Math.min(bar, 2 - bar) < 0.1, `${name}: el compás empieza en el tiempo ${bar}`);
  }
});

test('Rejilla exacta con tempo constante, y pulsos medidos uno a uno si el tempo varía', () => {
  const fix = pattern(125, 'k...k...k...k...', '....s.......s...', '..h...h...h...h.'), a = analyze(fix.mono, fix.sr), d = [...a.beats].slice(1).map((t, i) => t - a.beats[i]);
  assert.ok(Math.max(...d) - Math.min(...d) < 1e-6, 'sin temblor');
  const live = pattern(110, 'k...k...k...k...', '....s.......s...', '..h...h...h...h.', 40, 44100, 0.05), b = analyze(live.mono, live.sr), near = live.at.filter((_, i) => i % 4 === 0);
  const e = [...b.beats].filter((t) => t > 3 && t < 37).map((t) => Math.min(...near.map((x) => Math.abs(x - t)))).sort((x, y) => x - y);
  assert.ok(e[Math.floor(e.length * 0.8)] < 0.06, `con tempo variable: ${e[Math.floor(e.length * 0.8)]}`);
});

test('Bombos (2.18.0): los encuentra casi todos y no los confunde con la caja ni con el bajo', () => {
  for (const [bpm, k, s] of [[128, 'k...k...k...k...', '....s.......s...'], [95, 'k...k...k...k...', '...s..s....s..s.'], [140, 'k.....k...k.....', '........s.......'], [112, 'k.....k.k.......', '....s.......s...']]) {
    const { mono, sr, at } = pattern(bpm, k, s, 'h.h.h.h.h.h.h.h.'), real = at.filter((t, i) => k[i % 16] === 'k' && t < 29.7), h = new Analysis(analyze(mono, sr)).drumHits({ mode: 'kicks', minGap: 0.15 }).map((x) => x.t);
    const close = (t, l) => l.some((x) => Math.abs(x - t) < 0.06), found = real.filter((t) => close(t, h)).length / real.length, right = h.filter((t) => close(t, real)).length / h.length;
    assert.ok(found > 0.95 && right > 0.95, `${k} ${s}: encuentra ${found.toFixed(2)}, acierta ${right.toFixed(2)}`);
  }
});
