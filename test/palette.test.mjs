// La paleta elegida en el panel Paletas debe llegar al motor también cuando el Auto Director ha creado clips de luz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { newProject, Store } from '../app/js/core/store.js';
import { evaluate, addClip } from '../app/js/timeline/model.js';
import { generate } from '../app/js/director/AutoDirector.js';
import { SyntheticAnalysis } from '../app/js/audio/analysis.js';
import { PALETTE_PRESETS, applyProjectPalette, choosePalette, isDirectorLight, resolvePalette } from '../app/js/studios/palettes.js';
import { EQ_PARAMS } from '../app/js/studios/equalizers.js';
import { paramsForm } from '../app/js/ui/controls.js';

THREE.ColorManagement.enabled = false; // como en Engine.js
const preset = (id) => PALETTE_PRESETS.find((x) => x.id === id);
const colorsAt = (p, t, a = {}) => resolvePalette(p, evaluate(p, t).lighting, t, a).colors.map((c) => '#' + c.getHexString(THREE.LinearSRGBColorSpace));
const choose = (p, id) => choosePalette(p, id, preset(id).colors);
function generated() {
  const p = newProject();
  const r = generate({ project: p, analysis: new SyntheticAnalysis(30), duration: 30, profileId: 'cyberpunk', controls: p.director.controls, seed: 7 });
  p.timeline.tracks = r.tracks;
  for (const c of p.timeline.tracks.lighting) c.params.brightness = 1; // comparar los colores sin el brillo de sección
  return p;
}

test('Vídeo generado: la paleta elegida se aplica en todas las secciones', () => {
  const p = generated();
  const L = p.timeline.tracks.lighting;
  assert.ok(L.length > 1 && L.every(isDirectorLight));
  for (const id of ['toxic', 'plasma']) { choose(p, id); for (const c of L) for (const dt of [0.1, 2]) assert.deepEqual(colorsAt(p, c.start + dt), preset(id).colors); }
});

test('Un color editado a mano también se aplica, y deshacer recupera las paletas por sección', () => {
  const s = new Store(generated());
  const before = s.project.timeline.tracks.lighting.map((c) => c.params.palette);
  s.live((p) => choosePalette(p, 'custom-edit', ['#123456', ...p.palette.colors.slice(1)]));
  s.settle('Color de paleta');
  assert.equal(colorsAt(s.project, 5)[0], '#123456');
  s.undo();
  assert.deepEqual(s.project.timeline.tracks.lighting.map((c) => c.params.palette), before);
});

test('Elegir paleta quita los filtros del Auto Director que la tiñen, no los demás ni los del usuario', () => {
  const s = new Store(generated()); // perfil Cyberpunk: filtros «cyberpunk» y «chromatic»
  const fx = () => s.project.timeline.tracks.effects.filter((c) => c.type === 'filter').map((c) => c.params.filter).sort();
  addClip(s.project, 'effects', { type: 'filter', start: 2, dur: 4, params: { filter: 'synthwave', amount: 0.5 } });
  const before = fx();
  assert.ok(before.includes('cyberpunk') && before.includes('chromatic'));
  s.commit('Paleta', (p) => choose(p, 'toxic'));
  assert.deepEqual(fx(), before.filter((f) => f !== 'cyberpunk'));
  s.undo();
  assert.deepEqual(fx(), before);
});

test('Los clips de luz añadidos por el usuario conservan su paleta', () => {
  const p = generated();
  addClip(p, 'lighting', { type: 'light', start: 5, dur: 5, params: { palette: 'gold' } });
  choose(p, 'toxic');
  assert.deepEqual(colorsAt(p, 7), preset('gold').colors);
  assert.deepEqual(colorsAt(p, 3), preset('toxic').colors);
});

test('Cambio automático: funciona en vídeos generados y se apaga al elegir una paleta', () => {
  const p = generated();
  Object.assign(p.palette, { auto: true, autoEvery: 8 });
  applyProjectPalette(p);
  assert.deepEqual(colorsAt(p, 5, { barPos: 0 }), PALETTE_PRESETS[0].colors);
  assert.deepEqual(colorsAt(p, 5, { barPos: 8 }), PALETTE_PRESETS[1].colors);
  choose(p, 'aurora');
  assert.deepEqual(colorsAt(p, 5, { barPos: 8 }), preset('aurora').colors);
});

test('Formularios: listas e interruptores aplican el valor y luego cierran el paso de deshacer', () => {
  // DOM mínimo: solo lo que usa controls.js
  class El extends EventTarget {
    constructor(tag) { super(); this.tag = tag; this.style = {}; this.dataset = {}; this.kids = []; }
    setAttribute(k, v) { this[k] = v; }
    append(...c) { this.kids.push(...c); }
  }
  const old = { document: globalThis.document, Node: globalThis.Node };
  globalThis.Node = El;
  globalThis.document = { createElement: (t) => new El(t), createTextNode: (t) => Object.assign(new El('#text'), { text: t }) };
  try {
    const calls = [];
    const box = paramsForm([
      { key: 'gradient', label: 'Degradado', options: [{ value: 'smooth', label: 'Suave' }, { value: 'hard', label: 'Bandas' }], value: 'smooth' },
      { key: 'palette', label: 'Paleta', type: 'palette', value: 'cyber' },
      { key: 'photoId', label: 'Foto', type: 'photo', value: 'a' },
      { key: 'auto', label: 'Automático', type: 'toggle', value: false },
    ], {}, (...a) => calls.push(a), { palettes: PALETTE_PRESETS, photos: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
    const [g, pal, ph, auto] = box.kids.map((r) => r.input);
    g.value = 'hard'; pal.value = 'toxic'; ph.value = 'b'; auto.checked = true;
    for (const i of [g, pal, ph, auto]) i.dispatchEvent(new Event('change'));
    assert.deepEqual(calls, [['gradient', 'hard'], ['palette', 'toxic'], ['photoId', 'b'], ['auto', true]].flatMap(([k, v]) => [[k, v, false], [k, v, true]]));
  } finally { Object.assign(globalThis, old); }
});

test('Los ecualizadores siguen la paleta por defecto, también los del Auto Director', () => {
  assert.equal(EQ_PARAMS.find((x) => x.key === 'colorMode').value, 0);
  const p = newProject();
  p.director.controls.equalizers = 1;
  let n = 0;
  for (const seed of [1, 2, 3]) for (const c of generate({ project: p, analysis: new SyntheticAnalysis(30), duration: 30, profileId: 'cyberpunk', controls: p.director.controls, seed }).tracks.equalizers) { n++; assert.equal(c.params.colorMode, 0); }
  assert.ok(n > 0);
});
