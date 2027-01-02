// Pista del aro de barras: cuánto sube cada una de las 64 bandas en cada instante de la canción. Se calcula entera una sola vez,
// en el trabajador de análisis, así que dibujar un fotograma es solo leerla y exportar repite exactamente lo que se vio.
import { RATE } from './analysis-core.js';

export const RING_BANDS = 64;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * @param {Uint8Array} spec  espectro en decibelios (0..255 ≈ 80 dB), RING_BANDS por fotograma
 * @param {{thump?:Float32Array, clap?:Float32Array}} drums  subidas del bombo y de la caja
 * @returns {Uint8Array} altura de cada barra (0..255), RING_BANDS por fotograma
 */
export function ringTrack(spec, drums = {}) {
  const B = RING_BANDS, N = Math.floor(spec.length / B), BL = 25, out = new Uint8Array(N * B); // bloques de 0,25 s
  if (!N) return out;
  const M = Math.ceil(N / BL), avg = new Float32Array(M * B), top = new Float32Array(M * B);
  for (let m = 0; m < M; m++) {
    const f1 = Math.min(N, (m + 1) * BL), n = f1 - m * BL;
    for (let f = m * BL; f < f1; f++) for (let b = 0; b < B; b++) { const v = spec[f * B + b]; avg[m * B + b] += v / n; if (v > top[m * B + b]) top[m * B + b] = v; }
  }
  // Nivel normal y nivel alto de cada banda en los ±4 s de alrededor: cada barra se mide contra sí misma, y así se mueven todas
  // (sin esto los graves van siempre arriba y los agudos no se levantan). El volumen general también cuenta: en silencio, nada.
  const W = 16, mean = new Float32Array(M * B), high = new Float32Array(M * B);
  let loud = 1; for (let i = 0; i < top.length; i++) if (top[i] > loud) loud = top[i];
  for (let m = 0; m < M; m++) {
    let sw = 0;
    for (let j = Math.max(0, m - W); j <= Math.min(M - 1, m + W); j++) {
      const w = 1 - Math.abs(j - m) / (W + 1); sw += w;
      for (let b = 0; b < B; b++) { mean[m * B + b] += avg[j * B + b] * w; high[m * B + b] += top[j * B + b] * top[j * B + b] * w; }
    }
    for (let b = 0; b < B; b++) { mean[m * B + b] /= sw; high[m * B + b] = Math.sqrt(high[m * B + b] / sw); }
  }
  const x = new Float32Array(B), y = new Float32Array(B), g = new Float32Array(B), z = new Float32Array(B), prev = new Float32Array(B), { thump, clap } = drums;
  for (let f = 0; f < N; f++) {
    const p = Math.max(0, Math.min(M - 1, f / BL - 0.5)), m = Math.floor(p), k = p - m, n = Math.min(M - 1, m + 1);
    for (let b = 0; b < B; b++) {
      const a = mean[m * B + b] * (1 - k) + mean[n * B + b] * k, h = high[m * B + b] * (1 - k) + high[n * B + b] * k, v = spec[f * B + b];
      const gate = (g[b] = clamp01((h / loud - 0.3) / 0.3)); // bandas que casi no suenan en la canción
      x[b] = gate * Math.max(0, 0.13 + (0.87 * (v - a)) / Math.max(14, h - a));
    }
    // Contraste con las vecinas: lo que destaca, destaca más
    for (let b = 0; b < B; b++) { let s = 0, c = 0; for (let j = Math.max(0, b - 4); j <= Math.min(B - 1, b + 4); j++) { s += x[j]; c++; } y[b] = Math.max(0, x[b] + 0.9 * (x[b] - s / c)); }
    // Batería de verdad: el bombo empuja los graves y la caja, los medios agudos (en el espectro llegan tarde o quedan tapados)
    const kd = thump ? thump[f] : 0, sn = clap ? clap[f] : 0;
    for (let b = 0; b < B; b++) {
      const lo = b < 18 ? 1 - (b / 18) ** 2 : 0, mi = b > 26 && b < 56 ? 1 - ((b - 41) / 15) ** 2 : 0;
      y[b] = Math.max(y[b] * (1 - 0.35 * lo), g[b] * lo * (0.1 + 0.95 * kd)) + 0.28 * g[b] * mi * sn;
    }
    let sum = 0, rise = 0;
    for (let b = 0; b < B; b++) { const v = 0.22 * y[Math.max(0, b - 1)] + 0.56 * y[b] + 0.22 * y[Math.min(B - 1, b + 1)]; z[b] = Math.min(1.15, Math.pow(v, 1.4)); if (z[b] > prev[b]) rise += z[b] - prev[b]; }
    // Subida: ~25 ms, y nunca más de un tope de superficie nueva por fotograma (un aro que se enciende entero es un destello)
    const go = 0.5 * Math.min(1, (0.085 * B) / (0.5 * rise + 1e-6));
    for (let b = 0; b < B; b++) { const d = z[b] - prev[b]; prev[b] += d * (d > 0 ? go : 0.5); sum += prev[b]; out[f * B + b] = Math.round(255 * Math.min(1, prev[b] / 1.15)); }
  }
  return out;
}

/** Altura de las barras y de sus cuadritos en t: solo depende de la pista y de t. `fall` y `hang` son la caída de unas y otros. */
export function ringAt(track, t, { fall = 1, hang = 1 } = {}, level = new Float32Array(RING_BANDS), peak = new Float32Array(RING_BANDS)) {
  const B = RING_BANDS, N = Math.floor(track.length / B), x = t * RATE, S = 1.15 / 255;
  level.fill(0); peak.fill(0);
  if (N < 2 || x < 0 || x > N + 120) return { level, peak };
  const i0 = Math.floor(x), q = x - i0;
  if (i0 < N) { const j = Math.min(N - 1, i0 + 1); for (let b = 0; b < B; b++) level[b] = peak[b] = (track[i0 * B + b] * (1 - q) + track[j * B + b] * q) * S; }
  // Las barras bajan con gravedad desde lo más alto de hace un momento, y los cuadritos esperan y caen después
  for (let f = Math.min(i0, N - 1); f >= 0; f--) {
    const d = (x - f) / RATE, bar = fall * (1.1 * d + 9 * d * d), h = Math.max(0, d - 0.09), cap = (0.35 * h + 2.6 * h * h) / hang;
    if (cap > 1.15) break;
    for (let b = 0, o = f * B; b < B; b++, o++) { const v = track[o] * S; if (v - bar > level[b]) level[b] = v - bar; if (v - cap > peak[b]) peak[b] = v - cap; }
  }
  return { level, peak };
}

let demo = null;
/** Pista de muestra para cuando no hay canción: 8 s a 120 BPM que se repiten (se lee desde el segundo 8). */
export function demoTrack() {
  if (demo) return demo;
  const B = RING_BANDS, N = 1700, o = new Uint8Array(N * B), env = (age, k) => (age < 0 ? 0 : Math.min(1, age / 0.03) * Math.exp(-age * k));
  for (let f = 0; f < N; f++) {
    const t = (f / RATE) % 8, bt = (t * 2) % 1, beat = Math.floor(t * 2) % 4, off = (bt + 0.5) % 1;
    for (let b = 0; b < B; b++) {
      const kick = b < 18 ? (1 - (b / 18) ** 2) * env(bt / 2, 5) : 0, clap = (beat % 2 ? 1 : 0) * Math.exp(-(((b - 40) / 9) ** 2)) * env(bt / 2, 9), hat = b > 46 ? 0.5 * env(off / 2, 14) : 0;
      const note = 0.55 * Math.exp(-(((b - 26 - 8 * Math.sin((Math.floor(t * 4) * Math.PI * 5) / 16)) / 3.2) ** 2)) * env((t * 4) % 1 / 4, 6);
      o[f * B + b] = Math.round(255 * Math.min(1, 0.1 + 0.85 * kick + 0.6 * clap + hat + note) / 1.15);
    }
  }
  return (demo = o);
}
