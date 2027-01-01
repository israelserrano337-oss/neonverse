// Reproductor: contexto de audio nuevo al tocar (iOS lo deja mudo), salida alternativa y arranques que se pisan.
import test from 'node:test';
import assert from 'node:assert/strict';

const made = [];
class Ctx {
  constructor() { made.push(this); this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 48000; this.destination = {}; this.started = []; }
  resume() { return new Promise((r) => setTimeout(() => { if (this.state !== 'closed') this.state = 'running'; r(); }, 5)); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return { gain: { value: 1 }, connect() {} }; }
  createBufferSource() { const c = this; return { connect() {}, disconnect() {}, stop() { this.stopped = true; }, start(w, o) { this.from = o; c.started.push(this); } }; }
}
globalThis.window = { AudioContext: Ctx };
globalThis.Audio = class { constructor() { this.currentTime = 0; this.paused = true; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } load() {} removeAttribute() {} };
const { Player } = await import('../app/js/audio/player.js');
const { audioContext, staleAudio } = await import('../app/js/audio/loader.js');
const buffer = { duration: 60, numberOfChannels: 1, length: 480, sampleRate: 48000, getChannelData: () => new Float32Array(480) };
const mk = () => { const p = new Player(); p.setBuffer(buffer); p.setRange(0, 60); return p; };

test('un toque con el sonido dudoso estrena contexto y sigue por donde iba', async () => {
  const p = mk(); await p.play(10);
  const old = audioContext(); old.currentTime += 5;
  p.wake(); assert.equal(audioContext(), old, 'sin sospecha no se toca nada');
  staleAudio(); p.wake(); await new Promise((r) => setTimeout(r, 15));
  const now = audioContext();
  assert.notEqual(now, old); assert.equal(old.state, 'closed'); assert.equal(now.state, 'running');
  assert.equal(now.started.length, 1); assert.ok(Math.abs(now.started[0].from - 15) < 0.01, `sigue en ${now.started[0].from}`);
  assert.ok(Math.abs(p.time - 15) < 0.01); p.stop();
});
test('en pausa también se estrena, y suena al darle al play', async () => {
  const p = mk(); staleAudio(); const old = audioContext(); p.wake(); assert.equal(p.playing, false);
  await p.play(3); assert.notEqual(audioContext(), old); assert.equal(audioContext().started.at(-1).from, 3); p.stop();
});
test('pausar mientras arranca no deja la canción sonando', async () => {
  const p = mk(); staleAudio(); p.wake(); const n = made.length;
  const run = p.play(0); p.stop(); await run;
  assert.equal(p.playing, false); assert.equal(made.slice(n).concat(audioContext()).flatMap((c) => c.started).filter((s) => !s.stopped).length, 0);
});
test('la salida alternativa conserva la posición y el reloj es el del <audio>', async () => {
  const p = mk(); await p.play(20); await p.setRoute('element');
  assert.equal(p.playing, true); assert.equal(p.el.paused, false); assert.ok(Math.abs(p.el.currentTime - 20) < 0.01);
  p.el.currentTime = 24; assert.equal(p.time, 24);
  p.pause(); assert.equal(p.el.paused, true); assert.equal(p.time, 24);
  const el = p.el; await p.play(24); await p.setRoute('web'); assert.equal(el.paused, true); assert.equal(p.el, null); assert.ok(Math.abs(audioContext().started.at(-1).from - 24) < 0.01); p.stop();
});
