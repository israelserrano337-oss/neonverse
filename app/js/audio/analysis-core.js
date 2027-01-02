// Análisis musical fuera de línea. Código puro (sin DOM): se ejecuta en un Web Worker y en las pruebas de Node.
// Resultado: curvas por fotograma de análisis (100 por segundo), BPM, rejilla de golpes, compases y secciones.

import { ringTrack, RING_BANDS } from './ring-track.js';

export const RATE = 100;           // fotogramas de análisis por segundo
export const SPEC_BANDS = 32;      // bandas del espectro guardado
export const BAND_NAMES = ['bass', 'lowMid', 'mid', 'highMid', 'treble'];
const BAND_HZ = [[30, 150], [150, 400], [400, 2000], [2000, 5000], [5000, 11000]];

// ---------------------------------------------------------------- FFT
function makeFFT(n) {
  const levels = Math.log2(n) | 0;
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) { let r = 0, x = i; for (let j = 0; j < levels; j++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  return function fft(re, im) {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const l = j + half;
          const tre = re[l] * cos[k] + im[l] * sin[k];
          const tim = -re[l] * sin[k] + im[l] * cos[k];
          re[l] = re[j] - tre; im[l] = im[j] - tim;
          re[j] += tre; im[j] += tim;
        }
      }
    }
  };
}

function percentile(arr, p) {
  const a = Float32Array.from(arr).sort();
  if (!a.length) return 0;
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))];
}

/** Seguidor de envolvente: ataque rápido, caída suave (en fotogramas de 10 ms). */
function envelope(src, attack = 0.65, release = 0.14) {
  const out = new Float32Array(src.length);
  let y = 0;
  for (let i = 0; i < src.length; i++) { const x = src[i]; y += (x > y ? attack : release) * (x - y); out[i] = y; }
  return out;
}

function normalize(arr, lo = 0.08, hi = 0.985) {
  const a = percentile(arr, lo), b = percentile(arr, hi);
  const d = b - a || 1;
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = Math.min(1, Math.max(0, (arr[i] - a) / d));
  return out;
}

// ---------------------------------------------------------------- análisis principal
/**
 * @param {Float32Array} mono  muestras mono
 * @param {number} sampleRate
 * @param {(p:number)=>void} [progress]
 */
export function analyze(mono, sampleRate, progress = () => {}) {
  // Reducir a ~22 kHz (suficiente para el análisis y el doble de rápido).
  let sr = sampleRate, x = mono;
  if (sampleRate > 32000) {
    const n = Math.floor(mono.length / 2);
    x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 0.5 * (mono[2 * i] + mono[2 * i + 1]);
    sr = sampleRate / 2;
  }
  const duration = mono.length / sampleRate;
  const N = Math.max(1, Math.floor(duration * RATE));
  const hop = sr / RATE;
  const size = sr > 16000 ? 1024 : 512;
  const fft = makeFFT(size);
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float32Array(size), im = new Float32Array(size);
  const nb = size / 2;
  const binHz = sr / size;
  const bandBins = BAND_HZ.map(([a, b]) => [Math.max(1, Math.floor(a / binHz)), Math.min(nb - 1, Math.ceil(b / binHz))]);
  // Bandas logarítmicas del espectro (40 Hz .. 11 kHz)
  const specEdges = [];
  for (let i = 0; i <= SPEC_BANDS; i++) specEdges.push(Math.max(1, Math.min(nb - 1, Math.round((40 * Math.pow(11000 / 40, i / SPEC_BANDS)) / binHz))));

  // Espectro fino del aro: 64 bandas en decibelios, de 38 Hz a 10 kHz, entre medias de dos casillas en los graves
  const ringSpec = new Uint8Array(N * RING_BANDS), ringHz = (i) => (38 * Math.pow(10000 / 38, i / RING_BANDS)) / binHz, pw = new Float32Array(nb);
  const ringBins = Array.from({ length: RING_BANDS }, (_, i) => [ringHz(i), ringHz(i + 1)]);

  const raw = BAND_NAMES.map(() => new Float32Array(N));
  const rms = new Float32Array(N), peaks = new Float32Array(N);
  const flux = new Float32Array(N), kickFlux = new Float32Array(N), hatFlux = new Float32Array(N), bodyFlux = new Float32Array(N), lowDom = new Float32Array(N);
  const specRaw = new Float32Array(N * SPEC_BANDS);
  const ampLow = new Float32Array(N), ampMid = new Float32Array(N), ampHigh = new Float32Array(N); // amplitud real (no logarítmica)
  const prev = new Float32Array(nb);
  const thumpHi = Math.ceil(130 / binHz), midLo = Math.floor(350 / binHz), midHi = Math.floor(3500 / binHz);
  const kickHi = Math.ceil(160 / binHz), hatLo = Math.floor(5000 / binHz), bodyHi = Math.floor(2000 / binHz);

  for (let f = 0; f < N; f++) {
    const center = Math.floor(f * hop + hop / 2);
    const start = center - size / 2;
    let s2 = 0, pk = 0;
    for (let i = 0; i < size; i++) {
      const idx = start + i;
      const v = idx >= 0 && idx < x.length ? x[idx] : 0;
      re[i] = v * win[i]; im[i] = 0;
    }
    const h0 = Math.max(0, Math.floor(f * hop)), h1 = Math.min(x.length, Math.floor((f + 1) * hop));
    for (let i = h0; i < h1; i++) { const v = x[i]; s2 += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a; }
    rms[f] = Math.sqrt(s2 / Math.max(1, h1 - h0));
    peaks[f] = pk;
    fft(re, im);
    let fl = 0, kf = 0, hf = 0, bf = 0, eL = 0, eM = 0, eH = 0;
    for (let k = 1; k < nb; k++) {
      const p2 = re[k] * re[k] + im[k] * im[k], mag = Math.log1p(100 * Math.sqrt(p2));
      pw[k] = p2;
      if (k <= thumpHi) eL += p2; else if (k >= hatLo) eH += p2; else if (k >= midLo && k <= midHi) eM += p2;
      const d = mag - prev[k];
      if (d > 0) { fl += d; if (k <= kickHi) kf += d; else if (k >= hatLo) hf += d; else if (k <= bodyHi) bf += d; }
      prev[k] = mag;
      re[k] = mag; // reutilizar como magnitud logarítmica
    }
    ampLow[f] = Math.sqrt(eL); ampMid[f] = Math.sqrt(eM); ampHigh[f] = Math.sqrt(eH);
    flux[f] = fl; kickFlux[f] = kf; hatFlux[f] = hf; bodyFlux[f] = bf;
    // dominio grave: ataque por bin en graves frente a medios (bombo ≫ 1; caja, palmada o ruido ≈ 1)
    lowDom[f] = Math.min(20, (kf / kickHi) / (bf / (bodyHi - kickHi) + 0.02));
    for (let b = 0; b < BAND_NAMES.length; b++) {
      const [a, z] = bandBins[b];
      let s = 0;
      for (let k = a; k <= z; k++) s += re[k];
      raw[b][f] = s / (z - a + 1);
    }
    for (let b = 0; b < SPEC_BANDS; b++) {
      const a = specEdges[b], z = Math.max(a, specEdges[b + 1] - 1);
      let s = 0;
      for (let k = a; k <= z; k++) s += re[k];
      specRaw[f * SPEC_BANDS + b] = s / (z - a + 1);
    }
    for (let b = 0; b < RING_BANDS; b++) {
      const [a, z] = ringBins[b], i0 = Math.ceil(a), i1 = Math.floor(z);
      let p = 0;
      if (i1 - i0 < 1) { const c = Math.max(1, (a + z) / 2), i = Math.min(nb - 2, Math.floor(c)), q = c - i; p = pw[i] * (1 - q) + pw[i + 1] * q; } // banda más estrecha que una casilla
      else { for (let k = i0; k <= i1; k++) p += pw[k]; p /= i1 - i0 + 1; }
      const db = 4.343 * Math.log(p + 1e-9) + 3 * Math.log2(1 + b / 8); // 10·log10, y algo más a los agudos
      ringSpec[f * RING_BANDS + b] = Math.max(0, Math.min(255, Math.round((db + 42) * (255 / 90))));
    }
    if ((f & 2047) === 0) progress(0.1 + 0.6 * (f / N));
  }

  const bands = {};
  BAND_NAMES.forEach((name, b) => { bands[name] = envelope(normalize(raw[b])); });
  const energyRaw = new Float32Array(N);
  for (let f = 0; f < N; f++) energyRaw[f] = rms[f];
  const energy = envelope(normalize(energyRaw, 0.05, 0.99), 0.5, 0.08);
  const onset = normalize(flux, 0.5, 0.995);
  const kick = normalize(kickFlux, 0.5, 0.995);
  const hat = normalize(hatFlux, 0.5, 0.995);
  const body = normalize(bodyFlux, 0.5, 0.995); // ataque en 160–2000 Hz: el «clic» del bombo y el cuerpo de la caja
  // Espectro a 8 bits (normalizado por banda)
  const spectrum = new Uint8Array(N * SPEC_BANDS);
  for (let b = 0; b < SPEC_BANDS; b++) {
    const col = new Float32Array(N);
    for (let f = 0; f < N; f++) col[f] = specRaw[f * SPEC_BANDS + b];
    const lo = percentile(col, 0.1), hi = percentile(col, 0.99), d = hi - lo || 1;
    let y = 0;
    for (let f = 0; f < N; f++) {
      const v = Math.min(1, Math.max(0, (col[f] - lo) / d));
      y += (v > y ? 0.7 : 0.18) * (v - y);
      spectrum[f * SPEC_BANDS + b] = Math.round(y * 255);
    }
  }
  progress(0.75);

  // Envolvente de golpes para el tempo: flujo total + bombo
  const oenv = new Float32Array(N);
  for (let f = 0; f < N; f++) oenv[f] = 0.3 * onset[f] + 0.7 * kick[f]; // el bombo manda: el charles marca contratiempos
  const tempo = estimateTempo(oenv, body);
  // Para colocar los pulsos: subida de energía real. Bombo = graves; caja o palmada = medios y agudos a la vez
  // (un platillo no tiene medios, una nota de bajo no tiene agudos)
  // — lo que sube en los 50 ms siguientes, porque un bombo tarda ese tiempo en llenarse de graves
  const up = (a) => {
    const o = new Float32Array(N);
    for (let f = 0; f < N; f++) {
      let lo = a[f], hi = 0;
      for (let k = Math.max(0, f - 2); k < f; k++) if (a[k] < lo) lo = a[k];
      for (let k = f + 1; k <= Math.min(N - 1, f + 5); k++) if (a[k] > hi) hi = a[k];
      o[f] = Math.max(0, hi - lo);
    }
    return normalize(o, 0.3, 0.985);
  };
  const thump = up(ampLow), upMid = up(ampMid), upHigh = up(ampHigh), clap = new Float32Array(N), drum = new Float32Array(N);
  for (let f = 0; f < N; f++) { clap[f] = Math.min(upMid[f], upHigh[f]); drum[f] = 0.5 * thump[f] + 0.35 * clap[f] + 0.15 * oenv[f]; }
  const exact = exactGrid([kick, body, hat], thump, clap, tempo.period / RATE, duration);
  const beats = exact ? exact.beats : onPulse(trackBeats(drum, tempo.period), thump, clap);
  progress(0.85);
  const beatStrength = new Float32Array(beats.length);
  for (let i = 0; i < beats.length; i++) {
    const f = Math.round(beats[i] * RATE);
    let m = 0;
    for (let k = f - 3; k <= f + 3; k++) if (k >= 0 && k < N) m = Math.max(m, 0.7 * kick[k] + 0.3 * onset[k]);
    beatStrength[i] = m;
  }
  // Primer tiempo del compás: bombo en el 1 (y algo en el 3) y caja en el 2 y el 4
  let downbeat = 0, best = -1;
  const near = (arr, t) => { const f = Math.round(t * RATE); let m = 0; for (let k = Math.max(0, f - 3); k <= Math.min(N - 1, f + 3); k++) if (arr[k] > m) m = arr[k]; return m; };
  const kAt = [0, 0, 0, 0], sAt = [0, 0, 0, 0];
  for (let i = 0; i < beats.length; i++) { kAt[i % 4] += near(thump, beats[i]); sAt[i % 4] += near(clap, beats[i]); }
  for (let ph = 0; ph < 4; ph++) {
    const at = (x, k) => x[(ph + k) % 4], v = at(kAt, 0) + 0.4 * at(kAt, 2) + 0.8 * (at(sAt, 1) + at(sAt, 3) - at(sAt, 0)) - 0.2 * at(sAt, 2);
    if (ph === 0 || v > best + 1e-6) { best = v; downbeat = ph; }
  }
  if (exact) downbeat = exact.downbeat;
  const cumEnergy = new Float32Array(N), cumBass = new Float32Array(N);
  let ce = 0, cb = 0;
  for (let f = 0; f < N; f++) { ce += energy[f] / RATE; cb += bands.bass[f] / RATE; cumEnergy[f] = ce; cumBass[f] = cb; }
  const bpm = beats.length > 8 ? 60 / beatSlope(beats) : tempo.bpm;
  const sections = detectSections({ N, energy, bands, beats, downbeat, duration });
  progress(1);
  return {
    rate: RATE, duration, frames: N, bpm: Math.round(bpm * 10) / 10, tempoConfidence: tempo.confidence,
    bands, energy, onset, kick, hat, body, lowDom, spectrum, rms, peaks, thump, clap, ring: ringTrack(ringSpec, { thump, clap }),
    beats: Float64Array.from(beats), beatStrength, downbeat, cumEnergy, cumBass, sections,
  };
}

/** Periodo medio por regresión lineal (más preciso que la mediana de diferencias cuantizadas). */
function beatSlope(b) {
  const n = b.length;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += i; sy += b[i]; sxx += i * i; sxy += i * b[i]; }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return slope > 0.2 && slope < 1.5 ? slope : median(diffs(b));
}
function diffs(a) { const o = []; for (let i = 1; i < a.length; i++) o.push(a[i] - a[i - 1]); return o; }
function median(a) { if (!a.length) return 0.5; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

/**
 * Tempo por autocorrelación de la envolvente de golpes. No basta con que el pulso se repita: en un dembow, un trap o un funk
 * el bombo cae a 3 semicorcheas y «pulsos» de 3/4 o 5/4 del real se parecen mucho entre sí. Por eso cada candidato se puntúa
 * también por sus 2 tiempos y por su compás entero (4 tiempos), que solo se repite de verdad con el pulso correcto.
 */
export function estimateTempo(oenv, snare = null) {
  const N = oenv.length;
  const minLag = Math.floor((60 / 200) * RATE), maxLag = Math.ceil((60 / 55) * RATE), last = Math.min(maxLag * 4 + 4, N - 1);
  const ac = new Float32Array(maxLag * 4 + 6), lim = Math.min(N, RATE * 120); // basta con 2 minutos
  let zero = 0;
  for (const [src, weight] of [[oenv, 1], [snare, 0.6]]) { // el bombo manda; la caja y el cuerpo desempatan
    if (!src) continue;
    let mean = 0;
    for (let i = 0; i < N; i++) mean += src[i];
    mean /= N || 1;
    let o = new Float32Array(N);
    for (let i = 0; i < N; i++) o[i] = Math.max(0, src[i] - mean);
    // Suavizado (los picos de 1 fotograma castigan los periodos no enteros, p. ej. 37,5 fotogramas a 160 BPM)
    for (let pass = 0; pass < 2; pass++) {
      const s = new Float32Array(N);
      for (let i = 0; i < N; i++) s[i] = (o[Math.max(0, i - 2)] + 4 * o[Math.max(0, i - 1)] + 6 * o[i] + 4 * o[Math.min(N - 1, i + 1)] + o[Math.min(N - 1, i + 2)]) / 16;
      o = s;
    }
    let z = 0; for (let i = 0; i < lim; i++) z += o[i] * o[i];
    z /= lim || 1;
    if (!(z > 0)) continue;
    zero += weight;
    for (let lag = Math.floor(minLag / 2); lag <= last; lag++) {
      let s = 0;
      for (let i = lag; i < lim; i++) s += o[i] * o[i - lag];
      ac[lag] += (weight * s) / (lim - lag || 1) / z;
    }
  }
  // Nivel de fondo: lo que se parece la canción a sí misma con cualquier desplazamiento
  let base = 0, cnt = 0; for (let l = minLag; l <= last; l++) { base += ac[l]; cnt++; }
  base /= cnt || 1;
  /** Parecido con la canción desplazada x fotogramas (el mejor de ±1, sobre el fondo). */
  const like = (x) => { const r = Math.round(x); if (r + 1 > last) return null; return (Math.max(ac[r - 1], ac[r], ac[r + 1]) - base) / (zero || 1); };
  let bestLag = 0, bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag += 0.25) {
    const bpm = (60 * RATE) / lag, w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 122) / 0.75, 2)); // preferencia suave por tempos de baile
    let sum = 0, tot = 0;
    for (const [m, k] of [[1, 1], [2, 0.9], [4, 2.2], [0.5, 0.25]]) { const v = like(lag * m); if (v === null) continue; sum += k * v; tot += k; }
    const score = sum > 0 ? (sum / tot) * w : sum / tot;
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  if (!bestLag || !(zero > 0)) return { bpm: 120, period: RATE / 2, confidence: 0 };
  // Ajuste fino: el pico del compás entero da cuatro veces más precisión que el del pulso
  let lag = bestLag;
  for (const m of [1, 2, 4]) {
    const c = Math.round(lag * m); if (c + 3 > last) break;
    let b = c; for (let l = c - 2; l <= c + 2; l++) if (ac[l] > ac[b]) b = l;
    const y0 = ac[b - 1], y1 = ac[b], y2 = ac[b + 1], den = y0 - 2 * y1 + y2;
    if (y1 >= y0 && y1 >= y2 && y1 > base) lag = (b + (den ? (0.5 * (y0 - y2)) / den : 0)) / m;
  }
  const confidence = Math.min(1, Math.max(0, bestScore * 2));
  return { bpm: (60 * RATE) / lag, period: lag, confidence };
}

/** Seguimiento de golpes por programación dinámica (golpe a golpe; tolera derivas de tempo). */
export function trackBeats(oenv, period) {
  const N = oenv.length;
  if (N < period * 2) return [];
  const alpha = 400;
  const score = new Float32Array(N), back = new Int32Array(N).fill(-1);
  const lo = Math.round(period * 0.5), hi = Math.round(period * 2);
  for (let t = 0; t < N; t++) {
    let best = 0, arg = -1;
    for (let tau = t - hi; tau <= t - lo; tau++) {
      if (tau < 0) continue;
      const r = Math.log((t - tau) / period);
      const v = score[tau] - alpha * r * r;
      if (v > best || arg < 0) { best = v; arg = tau; }
    }
    score[t] = oenv[t] + (arg >= 0 ? Math.max(0, best) : 0);
    back[t] = arg >= 0 && best > 0 ? arg : -1;
  }
  // Mejor final dentro del último periodo
  let end = N - 1, bv = -Infinity;
  for (let t = Math.max(0, N - Math.round(period)); t < N; t++) if (score[t] > bv) { bv = score[t]; end = t; }
  const out = [];
  for (let t = end; t >= 0; t = back[t]) { out.push(t / RATE); if (back[t] < 0) break; }
  out.reverse();
  // Completar huecos al principio y al final con el periodo
  const p = period / RATE;
  while (out.length && out[0] - p > -1e-6 && out[0] - p >= 0) out.unshift(out[0] - p);
  const dur = N / RATE;
  while (out.length && out[out.length - 1] + p < dur) out.push(out[out.length - 1] + p);
  return out;
}

/**
 * El seguimiento puede quedarse a contratiempo cuando hay golpes entre pulsos (dembow, trap). Se prueba a correr toda la
 * rejilla un cuarto, medio o tres cuartos de pulso, y se queda donde caen más golpes.
 */
function onPulse(beats, thump, clap) {
  if (beats.length < 8) return beats;
  const N = thump.length, top3 = (arr, f) => { let m = 0; for (let k = Math.max(0, f - 3); k <= Math.min(N - 1, f + 3); k++) if (arr[k] > m) m = arr[k]; return m; };
  const at = (q) => { let v = 0; for (let i = 0; i + 1 < beats.length; i++) { const f = Math.round((beats[i] + q * (beats[i + 1] - beats[i])) * RATE); v += Math.max(top3(thump, f), 1.3 * top3(clap, f)); } return v; };
  let q = 0, top = at(0);
  for (const c of [0.25, 0.5, 0.75]) { const v = at(c); if (v > top * 1.02) { top = v; q = c; } }
  if (!q) return beats;
  const out = [], p = beats[1] - beats[0], first = beats[0] + q * p - p;
  if (first >= 0) out.push(first);
  for (let i = 0; i < beats.length; i++) { const t = beats[i] + q * ((i + 1 < beats.length ? beats[i + 1] - beats[i] : p)); if (t < N / RATE) out.push(t); }
  return out;
}

/**
 * La música hecha por ordenador lleva un tempo exacto. Se busca la única rejilla de semicorcheas que encaja con los golpes de
 * toda la canción (sin temblor ni resbalones entre secciones), y después qué semicorchea es el pulso y cuál abre el compás:
 * bombo en el 1, palmada en el 2 y el 4. Devuelve null si el tempo no es constante (batería tocada a mano, mezclas).
 */
export function exactGrid(envs, thump, clap, period, duration) {
  const N = thump.length, pts = [];
  for (const e of envs) for (let i = 2; i < N - 2; i++) if (e[i] > 0.25 && e[i] >= e[i - 1] && e[i] > e[i + 1] && e[i] >= e[i - 2] && e[i] > e[i + 2]) {
    const d = e[i - 1] - 2 * e[i] + e[i + 1]; pts.push([(i + (d ? (0.5 * (e[i - 1] - e[i + 1])) / d : 0)) / RATE, e[i]]);
  }
  if (pts.length < 40 || duration < 8) return null;
  const turn = (list, q) => { let re = 0, im = 0, w = 0; for (const [t, v] of list) { const a = (2 * Math.PI * t) / q; re += v * Math.cos(a); im += v * Math.sin(a); w += v; } return { r: Math.hypot(re, im) / (w || 1), a: Math.atan2(im, re), w }; };
  // Tempo: el que más alinea todos los golpes. El paso es tan fino que al final de la canción el error no llega a 1/10 de semicorchea
  const q0 = period / 4, step = (q0 * q0) / (duration * 5), half = Math.ceil((q0 * 0.012) / step);
  let q = q0, top = -1;
  for (let k = -half; k <= half; k++) { const r = turn(pts, q0 + k * step).r; if (r > top) { top = r; q = q0 + k * step; } }
  for (let k = -4; k <= 4; k++) { const c = q + (k * step) / 5, r = turn(pts, c).r; if (r > top) { top = r; q = c; } }
  const all = turn(pts, q);
  // ¿Constante de verdad? Cada octavo de la canción tiene que caer en la misma fase
  const parts = Array.from({ length: 8 }, () => []);
  for (const o of pts) parts[Math.min(7, Math.floor((o[0] / duration) * 8))].push(o);
  let same = 0, tot = 0;
  for (const l of parts) { if (l.length < 6) continue; const t = turn(l, q); let d = t.a - all.a; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); tot += t.w; if (Math.abs(d) < 0.9) same += t.w; }
  if (all.r < 0.22 || same < 0.75 * tot) return null;
  // Golpes por posición del compás (16 semicorcheas) y la mejor de las 16 salidas posibles
  const c0 = ((all.a / (2 * Math.PI)) * q + q) % q, K = new Float64Array(16), C = new Float64Array(16), n = new Float64Array(16);
  const near = (arr, t) => { const f = Math.round(t * RATE); let m = 0; for (let k = Math.max(0, f - 3); k <= Math.min(N - 1, f + 3); k++) if (arr[k] > m) m = arr[k]; return m; };
  for (let i = 0; c0 + i * q < duration; i++) { const t = c0 + i * q; K[i % 16] += near(thump, t); C[i % 16] += near(clap, t); n[i % 16]++; }
  for (let i = 0; i < 16; i++) { K[i] /= n[i] || 1; C[i] /= n[i] || 1; }
  for (const a of [K, C]) { const lo = Math.min(...a), d = Math.max(...a) - lo; for (let i = 0; i < 16; i++) a[i] = d > 0.08 ? (a[i] - lo) / d : 0; } // cada voz en su propia escala
  let s = 0, best = -Infinity;
  for (let h = 0; h < 16; h++) {
    const k = (i) => K[(h + i) % 16], c = (i) => C[(h + i) % 16];
    let v = 0; for (let b = 0; b < 16; b += 4) v += Math.max(k(b), 1.3 * c(b));
    v += 1.5 * Math.min(k(0), k(4), k(8), k(12)); // bombo en los cuatro tiempos
    const pure = (i) => Math.max(0, c(i) - 0.5 * k(i)); // el «clic» del bombo no es una palmada
    v += 0.6 * (k(0) + 0.4 * k(8) + 0.8 * (pure(4) + pure(12) - pure(0)));
    v += 0.2 * (c(3) + c(6) + c(11) + c(14)); // palmada de dembow
    if (v > best + 1e-9) { best = v; s = h; }
  }
  const beats = [], first = s % 4;
  for (let i = first; c0 + i * q < duration; i += 4) beats.push(c0 + i * q);
  return { beats, downbeat: Math.round((s - first) / 4) % 4, bpm: 15 / q, r: all.r };
}

/** Secciones musicales alineadas a compases (intro, estrofa, subida, drop, pausa, final). */
export function detectSections({ N, energy, bands, beats, downbeat, duration }) {
  const bars = [];
  for (let i = downbeat; i + 4 <= beats.length; i += 4) bars.push(beats[i]);
  if (bars.length < 4) return [{ start: 0, end: duration, type: 'verse', energy: 0.5, bars: 0 }];
  if (bars[0] > 0.05) bars.unshift(Math.max(0, bars[0] - (bars[1] - bars[0])));
  const B = bars.length;
  const feat = [];
  for (let b = 0; b < B; b++) {
    const f0 = Math.floor(bars[b] * RATE), f1 = Math.min(N, Math.floor((b + 1 < B ? bars[b + 1] : duration) * RATE));
    const v = [0, 0, 0, 0];
    for (let f = f0; f < f1; f++) { v[0] += energy[f]; v[1] += bands.bass[f]; v[2] += bands.mid[f]; v[3] += bands.treble[f]; }
    const n = Math.max(1, f1 - f0);
    feat.push(v.map((x) => x / n));
  }
  // Novedad: diferencia entre los 4 compases anteriores y los 4 siguientes
  const nov = new Float32Array(B);
  for (let b = 2; b < B - 1; b++) {
    const a = [0, 0, 0, 0], c = [0, 0, 0, 0];
    let na = 0, nc = 0;
    for (let k = Math.max(0, b - 4); k < b; k++) { feat[k].forEach((v, i) => (a[i] += v)); na++; }
    for (let k = b; k < Math.min(B, b + 4); k++) { feat[k].forEach((v, i) => (c[i] += v)); nc++; }
    let d = 0;
    for (let i = 0; i < 4; i++) d += Math.abs(a[i] / na - c[i] / nc) * (i === 0 ? 1.6 : 1);
    nov[b] = d;
  }
  const thr = Math.max(0.12, percentile(nov, 0.8));
  const cuts = [0];
  for (let b = 4; b < B - 2; b++) {
    const isPeak = nov[b] >= thr && nov[b] >= nov[b - 1] && nov[b] >= nov[b + 1];
    const aligned = b % 4 === 0 || nov[b] > thr * 1.6;
    const gap = b - cuts[cuts.length - 1];
    if (isPeak && aligned && (gap >= 8 || (gap >= 4 && nov[b] > thr * 1.5))) cuts.push(b);
  }
  // Secciones demasiado largas: partir cada 16 compases
  const final = [];
  for (let i = 0; i < cuts.length; i++) {
    const a = cuts[i], z = i + 1 < cuts.length ? cuts[i + 1] : B;
    for (let s = a; s < z; s += 16) final.push([s, Math.min(z, s + 16)]);
  }
  const secs = final.map(([a, z]) => {
    let e = 0;
    for (let k = a; k < z; k++) e += feat[k][0] * 0.6 + feat[k][1] * 0.4;
    return { start: bars[a], end: z < B ? bars[z] : duration, bars: z - a, energy: e / (z - a) };
  });
  const maxE = Math.max(...secs.map((s) => s.energy), 1e-6);
  secs.forEach((s, i) => {
    const rel = s.energy / maxE;
    s.energy = Math.round(rel * 1000) / 1000;
    const next = secs[i + 1] ? secs[i + 1].energy / maxE : 0;
    if (i === 0 && rel < 0.75) s.type = 'intro';
    else if (i === secs.length - 1 && rel < 0.7) s.type = 'outro';
    else if (rel >= 0.78) s.type = 'drop';
    else if (rel < 0.5) s.type = 'break';
    else if (next > rel + 0.12) s.type = 'build';
    else s.type = 'verse';
  });
  secs[0].start = 0;
  return secs;
}

/** Lista de transferibles para enviar el resultado desde el Worker sin copiar. */
export function transferables(r) {
  const t = [r.energy.buffer, r.onset.buffer, r.kick.buffer, r.hat.buffer, r.body.buffer, r.lowDom.buffer, r.spectrum.buffer, r.rms.buffer, r.peaks.buffer, r.beats.buffer, r.beatStrength.buffer, r.cumEnergy.buffer, r.cumBass.buffer, r.thump.buffer, r.clap.buffer, r.ring.buffer];
  for (const k of BAND_NAMES) t.push(r.bands[k].buffer);
  return t;
}
