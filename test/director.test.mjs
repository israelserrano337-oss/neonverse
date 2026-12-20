import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../app/js/audio/analysis-core.js';
import { Analysis, SyntheticAnalysis } from '../app/js/audio/analysis.js';
import { newProject, TRACKS } from '../app/js/core/store.js';
import { generate, smartRandom } from '../app/js/director/AutoDirector.js';
import { PROFILES } from '../app/js/director/profiles.js';
import { TUNNEL_BY_ID } from '../app/js/studios/tunnels.js';
import { MESH_BY_ID } from '../app/js/studios/meshes.js';
import { PARTICLE_BY_ID } from '../app/js/studios/particles.js';
import { EQ_BY_ID } from '../app/js/studios/equalizers.js';
import { TRANSITION_BY_ID } from '../app/js/studios/transitions.js';
import { EFFECT_BY_ID } from '../app/js/studios/effects.js';
import { evaluate } from '../app/js/timeline/model.js';
import { synthTrack } from './helpers.mjs';

const { mono, sr } = synthTrack({ bpm: 128, seconds: 75, breakAt: 30, breakLen: 15 });
const analysis = new Analysis(analyze(mono, sr));
function project(nPhotos = 6) {
  const p = newProject('Prueba');
  p.audio = { mediaId: 'x', name: 'x.wav', duration: 75, trimStart: 0, trimEnd: 75 };
  p.photos = Array.from({ length: nPhotos }, (_, i) => ({ id: 'p' + i, name: 'f' + i, settings: {} }));
  return p;
}
const run = (seed, profileId = 'cyberpunk', p = project()) => generate({ project: p, analysis, duration: 75, profileId, controls: p.director.controls, seed });

test('Determinista: misma semilla ⇒ misma composición', () => {
  assert.equal(JSON.stringify(run(42)), JSON.stringify(run(42)));
  assert.notEqual(JSON.stringify(run(42).tracks), JSON.stringify(run(43).tracks));
});

test('Los 15 perfiles generan clips válidos que cubren toda la canción', () => {
  assert.equal(PROFILES.length, 15);
  for (const pr of PROFILES) {
    const r = run(7, pr.id);
    for (const c of r.tracks.tunnels) assert.ok(TUNNEL_BY_ID[c.type], `${pr.id}: túnel ${c.type}`);
    for (const c of r.tracks.meshes) assert.ok(MESH_BY_ID[c.type], `${pr.id}: malla ${c.type}`);
    for (const c of r.tracks.particles) assert.ok(PARTICLE_BY_ID[c.type], `${pr.id}: partículas ${c.type}`);
    for (const c of r.tracks.equalizers) assert.ok(EQ_BY_ID[c.type], `${pr.id}: ecualizador ${c.type}`);
    for (const c of r.tracks.transitions) assert.ok(TRANSITION_BY_ID[c.type], `${pr.id}: transición ${c.type}`);
    for (const c of r.tracks.effects) assert.ok(EFFECT_BY_ID[c.type], `${pr.id}: efecto ${c.type}`);
    // sin huecos: en cada instante hay al menos un túnel
    for (let t = 0; t < 75; t += 0.5) assert.ok(r.tracks.tunnels.some((c) => t >= c.start - 1e-3 && t < c.start + c.dur), `${pr.id}: hueco en ${t}`);
    for (const t of TRACKS) for (const c of r.tracks[t]) assert.ok(Number.isFinite(c.start) && c.dur > 0, `${pr.id}: clip inválido`);
  }
});

test('Variedad: no repite el mismo túnel en escenas consecutivas', () => {
  const r = run(99);
  const main = r.scenes.map((s) => r.tracks.tunnels.find((c) => c.sceneId === s.id && Math.abs(c.start - s.start) < 1e-3)?.type);
  let repeats = 0;
  for (let i = 1; i < main.length; i++) if (main[i] === main[i - 1]) repeats++;
  assert.ok(repeats <= Math.ceil(main.length * 0.15), `repeticiones ${repeats}/${main.length}`);
  assert.ok(new Set(main).size >= 3, 'pocos tipos de túnel');
});

test('Las fotos se reparten todas', () => {
  const p = project(5);
  p.director.controls.photoAmount = 1;
  const r = run(5, 'trance', p);
  const used = new Set(r.tracks.photos.map((c) => c.params.photoId));
  assert.equal(used.size, 5);
});

test('Congelar y regenerar escena conserva el resto', () => {
  const p = project();
  const r1 = run(11, 'cyberpunk', p);
  p.timeline.tracks = r1.tracks; p.director.scenes = r1.scenes;
  const target = r1.scenes[2];
  const r2 = generate({ project: p, analysis, duration: 75, profileId: 'cyberpunk', controls: p.director.controls, seed: 11, onlySceneId: target.id, regenNonce: 5 });
  const others = (r) => JSON.stringify(r.tracks.tunnels.filter((c) => c.start < target.start - 1e-3 || c.start >= target.end - 1e-3).map((c) => [c.type, c.start, c.params.speed]));
  assert.equal(others(r1), others(r2));
  p.director.scenes = r1.scenes.map((s, i) => ({ ...s, frozen: i === 1 }));
  const r3 = generate({ project: p, analysis, duration: 75, profileId: 'cyberpunk', controls: p.director.controls, seed: 999, keepFrozen: true });
  const frozen = r1.scenes[1];
  const pick = (r) => JSON.stringify(r.tracks.tunnels.filter((c) => c.sceneId === frozen.id));
  assert.equal(pick(r1), pick(r3));
});

test('Evaluación: transición entrega escenas A y B distintas', () => {
  const p = project();
  const r = run(3, 'hard-techno', p);
  p.timeline.tracks = r.tracks;
  const tr = r.tracks.transitions[0];
  assert.ok(tr, 'sin transiciones');
  const ev = evaluate(p, tr.start + tr.dur / 2);
  assert.ok(ev.transition && ev.B);
  assert.ok(ev.progress > 0.3 && ev.progress < 0.7);
});

test('Sin música (análisis sintético) también genera', () => {
  const p = newProject();
  const a = new SyntheticAnalysis(30);
  const r = generate({ project: p, analysis: a, duration: 30, profileId: 'synthwave', controls: p.director.controls, seed: 1 });
  assert.ok(r.tracks.tunnels.length > 0);
  const sr2 = smartRandom(5);
  assert.ok(sr2.profile && sr2.controls.intensity > 0);
});

test('El director usa los 4 ecualizadores', () => {
  const used = new Set();
  for (const pr of PROFILES) for (const seed of [1, 2, 3]) for (const c of run(seed, pr.id).tracks.equalizers) used.add(c.type);
  assert.deepEqual([...used].sort(), ['matrix', 'pulsar', 'reactor', 'vortex']);
});

test('Control «Ecualizadores 3D»: 0 = ninguno, 1 = en la mayoría de escenas', () => {
  const p = project();
  p.director.controls = { ...p.director.controls, equalizers: 0 };
  assert.equal(run(21, 'cyberpunk', p).tracks.equalizers.length, 0);
  p.director.controls = { ...p.director.controls, equalizers: 1 };
  const r = run(21, 'cyberpunk', p);
  assert.ok(r.tracks.equalizers.length >= r.scenes.length * 0.5, `${r.tracks.equalizers.length}/${r.scenes.length}`);
});

test('2.9: fotos del director integradas con el 3D (vídeo vertical)', () => {
  const p = project(6);
  p.photos.forEach((ph, i) => { ph.w = i % 2 ? 3000 : 2000; ph.h = i % 2 ? 2000 : 3000; }); // alternan horizontal y vertical
  let n = 0;
  for (let seed = 1; seed <= 25; seed++) {
    for (const pr of ['cyberpunk', 'synthwave', 'hard-techno', 'cosmic']) {
      const r = run(seed, pr, p);
      const sec = Object.fromEntries(r.scenes.map((s) => [s.id, s.section]));
      for (const c of r.tracks.photos) {
        n++;
        const ph = p.photos.find((x) => x.id === c.params.photoId);
        assert.equal(c.params.matchLuma, true, 'brillo igualado en todas las fotos');
        if (ph.w > ph.h) assert.ok(['circle', 'hexagon', 'diamond'].includes(c.params.frame), `foto horizontal en vertical: forma, no ${c.params.frame}`);
        if (c.params.frame === 'none' && c.params.blend === 'front') assert.ok(['break', 'intro', 'outro'].includes(sec[c.sceneId]), `delante a pantalla completa solo en partes tranquilas (${sec[c.sceneId]})`);
      }
    }
  }
  assert.ok(n > 100, 'se generaron fotos');
});

test('2.9.1: cambios de foto sin escalones de brillo (vídeo del iPhone)', () => {
  const p = project(6);
  p.photos.forEach((ph, i) => { ph.w = i % 2 ? 3000 : 2000; ph.h = i % 2 ? 2000 : 3000; });
  const covers = (c) => (!c.frame || c.frame === 'none') && c.blend !== 'screen' && !['particles', 'disintegrate', 'hologram'].includes(c.effect);
  let pares = 0;
  for (let seed = 1; seed <= 25; seed++) {
    for (const pr of ['cyberpunk', 'synthwave', 'hard-techno', 'cosmic']) {
      const r = run(seed, pr, p);
      const eqScenes = new Set(r.tracks.equalizers.map((c) => c.sceneId));
      const byScene = {};
      for (const c of r.tracks.photos) (byScene[c.sceneId] ||= []).push(c);
      for (const list of Object.values(byScene)) {
        list.sort((a, b) => a.start - b.start);
        list.forEach((c, j) => {
          if (c.params.effect === 'distortion') assert.ok(c.params.effectAmount <= 0.35, 'distorsión suave: las caras se reconocen');
          if (j === 0) assert.ok(c.params.fadeIn >= Math.min(0.25, c.dur * 0.6) - 1e-3, `primera foto: entrada de ${c.params.fadeIn} s`);
          if (eqScenes.has(c.sceneId) && c.params.blend !== 'front') assert.ok(c.params.level <= 0.62 + 1e-9, 'foto de fondo bajo un ecualizador: más tenue');
          const nx = list[j + 1]; if (!nx) return;
          if (!covers(nx.params) || !covers(c.params) || nx.params.blend !== c.params.blend) {
            pares++;
            // la saliente se apaga en la misma ventana en que entra la nueva: opacidades que suman 1
            assert.ok(Math.abs(c.start + c.dur - (nx.start + nx.params.fadeIn)) < 2e-3, `fin ${c.start + c.dur} ≠ ${nx.start + nx.params.fadeIn}`);
            assert.equal(c.params.fadeOut, nx.params.fadeIn);
          }
        });
      }
      for (const c of r.tracks.equalizers) if (r.tracks.photos.some((ph) => ph.sceneId === c.sceneId)) assert.ok(c.params.core <= 0.55, 'ecualizador con fotos: núcleo más suave');
    }
  }
  assert.ok(pares > 50, `pares con fundido cruzado: ${pares}`);
});

test('2.9.2: sin huecos largos sin fotos ni escenas casi vacías (vídeo del iPhone, 45 s)', () => {
  const p = project(6);
  let n = 0;
  for (let seed = 1; seed <= 25; seed++) {
    for (const pr of ['cyberpunk', 'synthwave', 'hard-techno', 'cosmic', 'trance']) {
      const r = run(seed, pr, p);
      const ph = [...r.tracks.photos].sort((a, b) => a.start - b.start);
      assert.ok(ph.length, 'hay fotos');
      let end = 0;
      for (const c of ph) { assert.ok(c.start - end <= 8.05, `${pr}/${seed}: ${(c.start - end).toFixed(1)} s sin fotos desde ${end.toFixed(1)}`); end = Math.max(end, c.start + c.dur); }
      for (const sc of r.scenes) {
        const has = (tr) => r.tracks[tr].some((c) => c.sceneId === sc.id);
        const tun = r.tracks.tunnels.filter((c) => c.sceneId === sc.id);
        if (tun.length === 1 && ['lightlines', 'laser', 'particles'].includes(tun[0].type)) assert.ok(['equalizers', 'meshes', 'particles', 'photos'].some(has), `${pr}/${seed}: escena solo con ${tun[0].type}`);
        // 2.9.3: con ecualizador, todas las fotos enmarcadas y delante
        if (has('equalizers')) for (const c of r.tracks.photos) if (c.sceneId === sc.id) { assert.notEqual(c.params.frame, 'none', `${pr}/${seed}: foto sin marco bajo un ecualizador`); assert.equal(c.params.blend, 'front'); }
        n++;
      }
    }
  }
  assert.ok(n > 200);
});


test('2.9.4: en un redoble, los cambios de foto siguen el pulso (vídeo del iPhone, últimos 10 s)', () => {
  // 128 BPM: bombo en cada tiempo 0-30 s; de 30 a 50 s, redoble con golpes cada 0,375 tiempos (no encajan en la rejilla)
  const sr = 22050, secs = 50, bpm = 128, beat = 60 / bpm, x = new Float32Array(secs * sr);
  const hit = (t0, amp) => { for (let i = 0; i < sr * 0.15; i++) { const k = Math.round(t0 * sr) + i; if (k >= x.length) break; const bt = i / sr; x[k] += amp * Math.exp(-bt * 18) * Math.sin(2 * Math.PI * (50 + 120 * Math.exp(-bt * 30)) * bt); } };
  for (let t = 0; t < 30; t += beat) hit(t, 0.8);
  for (let t = 30; t < secs; t += beat * 0.375) hit(t, 0.8);
  for (let i = 0; i < x.length; i++) x[i] += 0.15 * Math.sin(2 * Math.PI * 55 * i / sr);
  const a = new Analysis(analyze(x, sr));
  const p = project(6); p.audio = { mediaId: 'x', name: 'x.wav', duration: secs, trimStart: 0, trimEnd: secs };
  p.director.controls.photoAmount = 0.9;
  let cambios = 0, enRedoble = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = generate({ project: p, analysis: a, duration: secs, profileId: 'hard-techno', controls: p.director.controls, seed });
    for (const c of r.tracks.photos) {
      if (!(c.params.hitDelay > 0)) continue;
      const t = c.start + c.params.hitDelay, k = Math.round(a.beatPos(t));
      cambios++; if (t > 30) enRedoble++;
      assert.ok(Math.abs(a.beatTime(k) - t) < 0.085, `cambio a destiempo en ${t.toFixed(2)} s (tiempo más cercano ${a.beatTime(k).toFixed(2)} s)`);
    }
  }
  assert.ok(cambios > 20 && enRedoble > 5, `cambios al golpe: ${cambios}, en el redoble: ${enRedoble}`);
});

test('2.9.5: túneles más tenues sobre una foto a pantalla completa de fondo', () => {
  const p = project(6); let n = 0;
  for (let seed = 1; seed <= 25; seed++) for (const pr of ['cyberpunk', 'synthwave', 'cosmic', 'trance']) {
    const r = run(seed, pr, p);
    for (const sc of r.scenes) {
      if (!r.tracks.photos.some((c) => c.sceneId === sc.id && c.params.blend === 'back' && c.params.frame === 'none')) continue;
      for (const c of r.tracks.tunnels) if (c.sceneId === sc.id) { n++; assert.ok(c.params.opacity <= 0.64, `${pr}/${seed}: túnel al ${c.params.opacity} sobre la cara`); }
    }
  }
  assert.ok(n > 20, `escenas comprobadas: ${n}`);
});


test('Transiciones entre escenas (2.9.7): con tiempo para no saltar de brillo', () => {
  for (const pr of ['cyberpunk', 'synthwave', 'trance', 'hard-techno']) for (const seed of [3, 7, 19, 29]) {
    const r = run(seed, pr, project());
    const fades = r.tracks.transitions.filter((t) => t.type === 'fade' && t.id.endsWith('_cut'));
    for (const f of fades) assert.ok(f.dur >= 0.5 - 1e-3, `${pr}/${seed}: fundido de corte de ${f.dur} s`);
  }
});
