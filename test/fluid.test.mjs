// Fluido de partículas: las ráfagas caen en los golpes de la canción, callan en silencio y nunca son un destello rápido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis, SyntheticAnalysis } from '../app/js/audio/analysis.js';
import { burstPlan, FLUID_PARAMS } from '../app/js/studios/fluid.js';
import { PARTICLE_BY_ID, PARTICLE_PARAMS } from '../app/js/studios/particles.js';
import { generate } from '../app/js/director/AutoDirector.js';
import { PROFILES } from '../app/js/director/profiles.js';
import { newProject } from '../app/js/core/store.js';
import { seedStudio, keepChosen } from '../app/js/timeline/model.js';
import { missingStrip, topHaze } from '../app/js/ui/viewport.js';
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
  assert.ok(PARTICLE_BY_ID.fluid && PARTICLE_BY_ID.smoke && PARTICLE_BY_ID.metal && PARTICLE_BY_ID.silk);
  for (const p of FLUID_PARAMS) { assert.deepEqual(p.only, ['fluid', 'smoke', 'metal', 'silk']); assert.ok(PARTICLE_PARAMS.includes(p)); }
});

const flows = (tracks) => tracks.particles.filter((c) => ['fluid', 'smoke', 'metal', 'silk'].includes(c.type));
const direct = (profileId, seed, controls = {}, project = newProject(), extra = {}) => generate({ project, analysis: song, duration: 30, profileId, seed, controls: { ...newProject().director.controls, ...controls }, ...extra });

test('el Auto Director usa fluido, humo, metal o seda en todos los perfiles, nunca en dos escenas seguidas', () => {
  const seen = new Set();
  for (const pr of PROFILES) for (let seed = 1; seed <= 12; seed++) {
    const { tracks, scenes } = direct(pr.id, seed), f = flows(tracks);
    assert.ok(f.length >= 1, `${pr.id} ${seed}: ninguno`);
    const at = f.map((c) => scenes.findIndex((s) => s.id === c.sceneId)).sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 1, `${pr.id} ${seed}: escenas ${at}`);
    for (const c of f) { seen.add(c.type); assert.equal(tracks.particles.filter((x) => x.sceneId === c.sceneId).length, 1); }
  }
  assert.equal(seen.size, 4);
});

test('con la densidad de partículas a cero, el Auto Director no pone fluido', () => {
  for (let seed = 1; seed <= 12; seed++) assert.equal(flows(direct('psytrance', seed, { particles: 0 }).tracks).length, 0);
});

test('regenerar una escena no obliga a repetir el fluido', () => {
  const p = newProject(), a = direct('future-rave', 5), c = flows(a.tracks)[0];
  p.timeline.tracks = a.tracks; p.director.scenes = a.scenes;
  let without = 0;
  for (let n = 1; n <= 12; n++) { const r = direct('future-rave', 5, {}, p, { onlySceneId: c.sceneId, regenNonce: n }); if (flows(r.tracks).length < flows(a.tracks).length) without++; }
  assert.ok(without > 0);
});

test('estudio: lo elegido se queda solo, y lo que se quita no vuelve', () => {
  const studio = newProject().studio, make = (type) => () => ({ id: type, type, params: {} });
  const open = () => { seedStudio(studio, 'meshes', make('neural')); seedStudio(studio, 'particles', make('stardust')); };
  open();
  assert.deepEqual([studio.meshes[0].type, studio.particles[0].type], ['neural', 'stardust']); // la primera vez hay un ejemplo
  studio.particles[0].type = 'fluid'; keepChosen(studio, 'particles', studio.particles[0]); open();
  assert.equal(studio.meshes.length, 0); assert.equal(studio.particles[0].type, 'fluid');
  studio.meshes.push({ id: 'm', type: 'wavy', params: {} }); keepChosen(studio, 'meshes', studio.meshes[0]); open();
  assert.equal(studio.particles.length, 1, 'lo elegido antes se conserva');
  studio.meshes = []; open();
  assert.equal(studio.meshes.length, 0, 'quitada con ✕, no vuelve');
});

test('franja del iPhone: solo con la app instalada, en vertical y cuando falta justo la barra de estado', () => {
  const v = { standalone: true, portrait: true, screenH: 852, innerH: 793, safeTop: 59 };
  assert.equal(missingStrip(v), 59);
  assert.equal(missingStrip({ ...v, innerH: 852 }), 0);
  assert.equal(missingStrip({ ...v, standalone: false }), 0);
  assert.equal(missingStrip({ ...v, portrait: false }), 0);
  assert.equal(missingStrip({ ...v, safeTop: 0 }), 0); // la página ya empieza debajo de la barra: no falta nada
});

test('barra de arriba: solo se baja en la app instalada del iPhone con iOS 26, en vertical y con la página detrás de la barra de estado', () => {
  const v = { ios: true, glass: true, portrait: true, safeTop: 59 };
  assert.equal(topHaze(v), true);
  for (const k of ['ios', 'glass', 'portrait']) assert.equal(topHaze({ ...v, [k]: false }), false, k);
  assert.equal(topHaze({ ...v, safeTop: 0 }), false); // instalación nueva: iOS ya pinta la barra lisa
});

test('el Auto Director no pone metal sobre fotos', () => {
  const p = newProject();
  for (let i = 0; i < 4; i++) p.photos.push({ id: 'f' + i, name: 'f' + i, w: 1080, h: 1920 });
  let over = 0;
  for (const pr of PROFILES) for (let seed = 1; seed <= 6; seed++) {
    const { tracks } = direct(pr.id, seed, {}, p);
    for (const c of flows(tracks)) if (tracks.photos.some((x) => x.sceneId === c.sceneId)) { over++; assert.notEqual(c.type, 'metal'); assert.equal(c.params.opacity, 0.6); }
  }
  assert.ok(over > 0);
});
