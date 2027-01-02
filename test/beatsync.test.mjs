import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis } from '../app/js/audio/analysis.js';
import { defaultBeatSync, upgradeBeatSync, modeList, buildEvents, clipsAt, stateAt, setModeAt, addNudge, photoIndex, BS_COOLDOWN, BS_PACES } from '../app/js/beatsync/BeatSync.js';
import { newProject } from '../app/js/core/store.js';
import { evaluate, setPhotoProvider } from '../app/js/timeline/model.js';
import { synthTrack, drumKit } from './helpers.mjs';

const BPM = 120, SEC = 24;
const kit = drumKit({ bpm: BPM, seconds: SEC });
const A = new Analysis(analyze(kit.mono, kit.sr));
const beat = 60 / BPM;
const photos = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, settings: {} }));
const cfgOf = (o = {}) => Object.assign(defaultBeatSync(), { enabled: true }, o);
const ev = (cfg) => buildEvents(cfg, A, 0, SEC).slice(1);
const offBeat = (t, step = beat) => { const d = ((t % step) + step) % step; return Math.min(d, step - d); };
const inWin = (e, a, b) => e.filter((x) => x.t >= a && x.t < b);

test('BPM de la batería de prueba', () => assert.ok(Math.abs(A.bpm - BPM) < 1.5, `bpm ${A.bpm}`));

test('1/2 BEAT: dos cambios por pulso', () => {
  const e = inWin(ev(cfgOf({ baseMode: 'half' })), 4, 20);
  assert.ok(Math.abs(e.length - 32 * 2) <= 1, `${e.length} cambios en 32 pulsos`);
  for (const x of e) assert.ok(offBeat(x.t, beat / 2) < 0.03, `fuera de rejilla ${x.t}`);
});
test('1 BEAT: un cambio por pulso', () => {
  const e = inWin(ev(cfgOf({ baseMode: 'beat' })), 4, 20);
  assert.ok(Math.abs(e.length - 32) <= 1, `${e.length}`);
  for (const x of e) assert.ok(offBeat(x.t) < 0.03, `fuera de pulso ${x.t}`);
});
test('2 BEATS: un cambio cada dos pulsos', () => {
  const e = inWin(ev(cfgOf({ baseMode: 'two' })), 4, 20);
  assert.ok(Math.abs(e.length - 16) <= 1, `${e.length}`);
  for (let i = 1; i < e.length; i++) assert.ok(Math.abs(e[i].t - e[i - 1].t - 2 * beat) < 0.04);
});
test('AUTO KICK: un cambio por cada bombo, y ninguno con la caja, el charles ni el bajo', () => {
  const e = inWin(ev(cfgOf({ baseMode: 'kick' })), 4, 20);
  // bombos reales: tiempos 1 y 3 de cada compás → cada 2 pulsos (16 en 32 pulsos)
  assert.ok(Math.abs(e.length - 16) <= 1, `${e.length} cambios para 16 bombos`);
  for (const x of e) { const d = offBeat(x.t, 2 * beat); assert.ok(d < 0.035, `cambio en ${x.t.toFixed(3)} no coincide con un bombo (a ${Math.round(d * 1000)} ms)`); }
});
test('AUTO KICK + caja: cambia en bombo y caja (cada pulso), no en el charles', () => {
  const e = inWin(ev(cfgOf({ baseMode: 'kick', snare: true })), 4, 20);
  assert.ok(Math.abs(e.length - 32) <= 2, `${e.length}`);
  for (const x of e) assert.ok(offBeat(x.t) < 0.035, `fuera de golpe ${x.t}`);
});
test('AUTO KICK no responde a una parte sin batería', () => {
  const { mono, sr } = synthTrack({ bpm: 128, seconds: 40, breakAt: 15, breakLen: 10 });
  const a = new Analysis(analyze(mono, sr));
  const e = buildEvents(cfgOf({ baseMode: 'kick' }), a, 0, 40).slice(1);
  assert.ok(inWin(e, 15.4, 24.6).length <= 1, `cambios en la pausa: ${inWin(e, 15.4, 24.6).length}`);
  assert.ok(inWin(e, 2, 14).length >= 22, `bombos antes de la pausa: ${inWin(e, 2, 14).length}`);
});
test('Anti-rebote: nunca dos cambios automáticos a menos de 1/6 s, ni duplicados', () => {
  for (const mode of ['half', 'beat', 'two', 'kick']) for (const sensitivity of [0, 0.5, 1]) {
    const e = buildEvents(cfgOf({ baseMode: mode, sensitivity, snare: true }), A, 0, SEC);
    for (let i = 2; i < e.length; i++) assert.ok(e[i].t - e[i - 1].t >= BS_COOLDOWN - 1e-9, `${mode}: ${e[i].t - e[i - 1].t}`);
  }
});
test('Cambio de modo durante la reproducción: lo anterior no se altera y lo siguiente usa el modo nuevo', () => {
  const cfg = cfgOf({ baseMode: 'two' });
  const before = ev(cfg).filter((x) => x.t < 10).map((x) => x.t);
  setModeAt(cfg, 10, 'half'); setModeAt(cfg, 16, 'off');
  const e = ev(cfg);
  assert.deepEqual(e.filter((x) => x.t < 10).map((x) => x.t), before);
  assert.ok(Math.abs(inWin(e, 10, 16).length - 24) <= 1, `${inWin(e, 10, 16).length}`);
  assert.equal(inWin(e, 16.01, SEC).length, 0);
});
test('NEXT y PREVIOUS: avanzan y retroceden una foto en su instante; el orden secuencial no salta', () => {
  const cfg = cfgOf({ baseMode: 'beat' });
  const base = buildEvents(cfg, A, 0, SEC);
  const s0 = stateAt(cfg, base, photos, 7.3);
  addNudge(cfg, 7.25, 1);
  const s1 = stateAt(cfg, buildEvents(cfg, A, 0, SEC), photos, 7.3);
  assert.equal(s1.index, (s0.index + 1) % 5);
  addNudge(cfg, 7.27, -1); addNudge(cfg, 7.28, -1);
  const e2 = buildEvents(cfg, A, 0, SEC);
  assert.equal(stateAt(cfg, e2, photos, 7.3).index, (s0.index + 4) % 5);
  assert.equal(stateAt(cfg, e2, photos, 7.2).index, s0.index === stateAt(cfg, base, photos, 7.2).index ? stateAt(cfg, base, photos, 7.2).index : -1);
  for (let i = 1; i < base.length; i++) assert.equal(photoIndex(base[i].n, 5, 'sequential'), (photoIndex(base[i - 1].n, 5, 'sequential') + 1) % 5);
});
test('Orden aleatorio: determinista, sin repetir seguidas y todas las fotos en cada vuelta', () => {
  const seq = Array.from({ length: 40 }, (_, n) => photoIndex(n, 5, 'random', 7));
  assert.deepEqual(seq, Array.from({ length: 40 }, (_, n) => photoIndex(n, 5, 'random', 7)));
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
  for (let c = 0; c < 8; c++) assert.equal(new Set(seq.slice(c * 5, c * 5 + 5)).size, 5);
});
test('Función pura del tiempo: evaluar en cualquier orden da lo mismo (base de la exportación exacta)', () => {
  const p = newProject(); p.photos = photos; p.beatSync = cfgOf({ baseMode: 'kick', transition: 'zoom' });
  setModeAt(p.beatSync, 9, 'half'); addNudge(p.beatSync, 5.11, 1);
  setPhotoProvider((proj, t) => (proj.beatSync?.enabled ? clipsAt(proj.beatSync, buildEvents(proj.beatSync, A, 0, SEC), proj.photos, t, SEC) : null));
  const snap = (t) => JSON.stringify(evaluate(p, t).A.photos.map((c) => [c.id, c.params.photoId, c.start, c.params.hitFx]));
  const ts = []; for (let i = 0; i < SEC * 30; i++) ts.push(i / 30);
  const fwd = ts.map(snap);
  const shuffled = ts.map((t, i) => [t, i]).sort((x, y) => Math.sin(x[1] * 12.9898) - Math.sin(y[1] * 12.9898));
  for (const [t, i] of shuffled) assert.equal(snap(t), fwd[i]);
  // la foto de arriba cambia exactamente en cada evento (con transición «zoom» entra unos fotogramas antes)
  const e = buildEvents(p.beatSync, A, 0, SEC);
  for (const x of e.slice(1)) { const top = evaluate(p, x.t + 0.001).A.photos.at(-1); assert.equal(top.event, e.indexOf(x)); }
  setPhotoProvider(null);
});

test('AUTO RITMO (2.18.0): siempre en un pulso, sin huecos, y más rápido en lo fuerte que en lo tranquilo', () => {
  const { mono, sr } = synthTrack({ bpm: 128, seconds: 60, breakAt: 30, breakLen: 15 }), a = new Analysis(analyze(mono, sr)), beat = 60 / 128;
  assert.equal(defaultBeatSync().baseMode, 'smart', 'es el modo de los proyectos nuevos');
  const at = (pace) => buildEvents(cfgOf({ pace }), a, 0, 60).slice(1).map((e) => e.t);
  const t = at('normal');
  for (const x of t) { const p = a.beatPos(x), off = Math.abs(p - Math.round(p)) * beat; assert.ok(off < 0.075, `cambio en ${x}: a ${off.toFixed(3)} s del pulso`); }
  const gaps = t.slice(1).map((x, i) => x - t[i]);
  assert.ok(Math.max(...gaps) < beat * 4 + 0.1, `hueco de ${Math.max(...gaps)}`); assert.ok(Math.min(...gaps) > beat * 0.8, `dos seguidos a ${Math.min(...gaps)}`);
  const n = (x0, x1) => t.filter((x) => x >= x0 && x < x1).length / (x1 - x0);
  assert.ok(n(8, 28) > 2 * n(32, 43), `fuerte ${n(8, 28).toFixed(2)}/s, pausa ${n(32, 43).toFixed(2)}/s`);
  assert.ok(at('calm').length < t.length && at('fast').length > t.length, 'tranquilo < normal < rápido');
  assert.equal(a.barForce().level[6], 2); assert.equal(BS_PACES.length, 3);
});

test('AUTO RITMO sigue la rejilla aunque la canción empiece con el audio recortado', () => {
  const t = buildEvents(cfgOf({}), A, 3.3, 20).slice(1).map((e) => e.t + 3.3);
  for (const x of t) { const p = A.beatPos(x); assert.ok(Math.abs(p - Math.round(p)) * 60 / A.bpm < 0.075); }
  assert.ok(t.length > 20);
});

test('los proyectos con AUTO KICK pasan una sola vez a AUTO RITMO en toda la canción', () => {
  const old = { ...defaultBeatSync(), enabled: true, baseMode: 'kick', resume: 'kick' }; delete old.gen;
  const up = upgradeBeatSync(old);
  assert.equal(up.baseMode, 'smart'); assert.equal(up.resume, 'smart'); assert.equal(up.gen, 3);
  // haber probado otros modos mientras sonaba, aunque fuera después del minuto exportado, dejaba el vídeo en AUTO KICK (2.18.1)
  for (const changes of [[{ t: 20, mode: 'smart' }], [{ t: 61, mode: 'smart' }, { t: 64, mode: 'two' }]]) for (const gen of [undefined, 2]) {
    const u = upgradeBeatSync({ ...old, gen, changes });
    assert.equal(u.baseMode, 'smart'); assert.deepEqual(u.changes, []);
  }
  assert.equal(upgradeBeatSync({ ...old, baseMode: 'beat', changes: [{ t: 1, mode: 'kick' }] }).changes.length, 0);
  // sin AUTO KICK no se toca nada, y lo que se elija después se respeta
  const two = upgradeBeatSync({ ...old, baseMode: 'two', changes: [{ t: 9, mode: 'half' }] });
  assert.equal(two.baseMode, 'two'); assert.equal(two.changes.length, 1);
  assert.equal(upgradeBeatSync({ ...up, baseMode: 'kick' }).baseMode, 'kick');
});

test('modeList cuenta qué modos suenan y desde cuándo', () => {
  assert.deepEqual(modeList(cfgOf()).map((x) => x.label), ['AUTO RITMO']);
  const l = modeList(cfgOf({ baseMode: 'kick', changes: [{ t: 8, mode: 'two' }, { t: 90, mode: 'half' }] }), 60);
  assert.deepEqual(l, [{ t: 0, label: 'AUTO KICK' }, { t: 8, label: '2 BEATS' }]);
});
