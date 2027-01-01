// Fluido de partículas: las ráfagas caen en los golpes de la canción, callan en silencio y nunca son un destello rápido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis, SyntheticAnalysis } from '../app/js/audio/analysis.js';
import { burstPlan, FLUID_PARAMS } from '../app/js/studios/fluid.js';
import { PARTICLE_BY_ID, PARTICLE_PARAMS } from '../app/js/studios/particles.js';
import { synthTrack } from './helpers.mjs';

const music = (a) => ({ key: 'x', beats: a.beatGrid(), level: (t) => a.level(t) });
const { mono, sr } = synthTrack({ bpm: 128, seconds: 30 });
const song = new Analysis(analyze(mono, sr));

test('beatGrid: un golpe por tiempo, pegado al bombo real y sin saltos', () => {
  const g = song.beatGrid().filter((t) => t > 2 && t < 28), beat = 60 / 128;
  for (let i = 1; i < g.length; i++) assert.ok(Math.abs(g[i] - g[i - 1] - beat) < 0.05, `hueco ${g[i] - g[i - 1]}`);
  for (const t of g) { const off = Math.abs(t / beat - Math.round(t / beat)) * beat; assert.ok(off < 0.04, `golpe ${t} a ${off} s`); }
  assert.equal(song.beatGrid(), song.beatGrid(), 'se calcula una vez');
});

test('una ráfaga cada N golpes', () => {
  const inSong = (every) => burstPlan(music(song), every, 1).rafagas.filter((r) => r.t > 2 && r.t < 28);
  const two = inSong(2), four = inSong(4);
  assert.ok(Math.abs(two[3].t - two[2].t - 120 / 128) < 0.05);
  assert.ok(Math.abs(four[3].t - four[2].t - 240 / 128) < 0.05);
  for (const r of [...two, ...four]) assert.ok(r.f >= 0.15 && r.f <= 1);
});

test('nunca más de tres ráfagas por segundo, ni con golpes muy seguidos', () => {
  const r = burstPlan({ beats: Array.from({ length: 300 }, (_, i) => i * 0.1), level: () => 1 }, 1, 2).rafagas;
  for (let i = 1; i < r.length; i++) assert.ok(r[i].t - r[i - 1].t >= 0.33);
});

test('en silencio no estalla nada; sin reacción musical, siempre igual', () => {
  const quiet = { beats: Array.from({ length: 60 }, (_, i) => i * 0.5), level: (t) => (t > 10 && t < 20 ? 0 : 0.8) };
  assert.equal(burstPlan(quiet, 2, 1).rafagas.filter((r) => r.t > 10 && r.t < 20).length, 0);
  assert.equal(new Set(burstPlan(quiet, 2, 0).rafagas.filter((r) => r.t > 0).map((r) => r.f)).size, 1);
});

test('sin canción también hay ráfagas, aunque el reloj del estudio pase del final', () => {
  const r = burstPlan(music(new SyntheticAnalysis(30)), 2, 1).rafagas;
  assert.ok(r.some((x) => x.t < 2) && r.some((x) => x.t > 600));
});

test('está en el catálogo y sus controles propios no salen en los demás estilos', () => {
  assert.ok(PARTICLE_BY_ID.fluid);
  for (const p of FLUID_PARAMS) { assert.equal(p.only, 'fluid'); assert.ok(PARTICLE_PARAMS.includes(p)); }
});
