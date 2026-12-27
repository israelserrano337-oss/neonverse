// Escena «Fin de Año 2027»: anillo de fuego con corona, escenario con láseres, público, título dorado,
// fuegos artificiales y el año en el cielo. Se pinta en un lienzo 2D a pantalla completa; todo es función
// del tiempo (mismo resultado en vista previa y exportación) y la luz entra con fundidos, sin destellos.
// Se mueve con la canción: tiempos, compases, golpes de bombo y caja, espectro y energía del tramo.
import * as THREE from 'three';
import { shaderMaterial } from '../engine/materials.js';
import { hashInt, clamp, smoothstep } from '../core/util.js';

export const NEWYEAR_TEXTS = [
  { value: 'magic', label: '2027 — Let the magic begin!' },
  { value: 'magia', label: '2027 — ¡Que empiece la magia!' },
  { value: 'feliz', label: '¡Feliz Año Nuevo 2027!' },
];
const LINES = { magic: ['2027 —', '— LET THE', 'MAGIC BEGIN!'], magia: ['2027 —', '— QUE EMPIECE', '¡LA MAGIA!'], feliz: ['¡FELIZ', 'AÑO NUEVO', '2027!'] };
const TAU = Math.PI * 2, FONT = 'Impact, "Arial Narrow", "Roboto Condensed", sans-serif';
const h = (i, s = 0) => hashInt(i * 7919 + s * 104729) / 4294967296;
const sheet = (w, ht) => Object.assign(document.createElement('canvas'), { width: w, height: ht });

function makeTitle(lines) {
  const c = sheet(1040, 560), x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  [[170, 110], [130, 260], [180, 430]].forEach(([size, y], i) => {
    x.font = `${size}px ${FONT}`;
    x.lineWidth = 12; x.strokeStyle = '#2a1400'; x.strokeText(lines[i], 520, y + 12, 960);
    x.fillStyle = '#8a5a12'; for (let k = 12; k > 0; k--) x.fillText(lines[i], 520, y + k, 960);
    const g = x.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    g.addColorStop(0, '#fff5be'); g.addColorStop(0.35, '#fac83c'); g.addColorStop(0.55, '#b9821e'); g.addColorStop(0.7, '#ffe696'); g.addColorStop(1, '#d29628');
    x.fillStyle = g; x.fillText(lines[i], 520, y, 960);
  });
  return c;
}

function makeStage() {
  const c = sheet(1080, 1920), x = c.getContext('2d');
  const bg = x.createLinearGradient(0, 0, 0, 1920);
  bg.addColorStop(0, '#02040e'); bg.addColorStop(0.55, '#12183a'); bg.addColorStop(0.74, '#1a1c46'); bg.addColorStop(1, '#030308');
  x.fillStyle = bg; x.fillRect(-0, 0, 1080, 1920);
  x.strokeStyle = '#38446c'; x.lineWidth = 3;
  for (const tx of [30, 120, 900, 990]) {
    x.strokeRect(tx, 760, 60, 660);
    for (let y = 760; y < 1380; y += 45) { x.beginPath(); x.moveTo(tx, y); x.lineTo(tx + 60, y + 45); x.moveTo(tx + 60, y); x.lineTo(tx, y + 45); x.stroke(); }
  }
  for (const sx of [50, 850]) {
    x.fillStyle = '#12406c'; x.fillRect(sx, 1070, 180, 260);
    x.strokeStyle = '#4aa8d8'; x.lineWidth = 3;
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(sx + 10, 1090 + i * 27); x.lineTo(sx + 170, 1110 + i * 22); x.stroke(); }
    x.strokeRect(sx, 1070, 180, 260);
  }
  x.fillStyle = '#141a34'; x.beginPath(); x.arc(540, 1200, 330, Math.PI, TAU); x.fill(); x.fillRect(210, 1200, 660, 220);
  x.strokeStyle = '#5c86c8'; x.lineWidth = 8; x.beginPath(); x.arc(540, 1200, 330, Math.PI, TAU); x.stroke();
  x.lineWidth = 4; for (let lx = 240; lx < 870; lx += 70) { x.beginPath(); x.moveTo(lx, 1210); x.lineTo(lx, 1410); x.stroke(); }
  return c;
}

function makeCrowd(row) {
  const base = 1450 + row * 105, sc = 0.55 + row * 0.2, top = Math.round(base - 130 * sc);
  const c = sheet(1080, 1920 - top), x = c.getContext('2d');
  const shade = 30 - row * 5, col = `rgb(${shade},${shade},${shade + 10})`, rim = `rgb(${150 - row * 16},${135 - row * 14},${215 - row * 18})`;
  x.translate(0, -top); x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round';
  let px = -20, i = 0;
  while (px < 1100) {
    const s = row * 1000 + i++;
    if (Math.abs(px - 540) > 65 + row * 9) { // pasarela libre
      const y = base + (h(s, 1) - 0.5) * 44;
      x.fillStyle = col;
      x.beginPath(); x.ellipse(px, y + 95 * sc, 38 * sc, 80 * sc, 0, 0, TAU); x.fill();
      if (h(s, 2) < 0.5) {
        const d = h(s, 3) < 0.5 ? -1 : 1, hx = px + d * (30 + 40 * h(s, 4)) * sc, hy = y - (45 + 45 * h(s, 5)) * sc;
        x.strokeStyle = col; x.lineWidth = 15 * sc;
        x.beginPath(); x.moveTo(px + d * 25 * sc, y + 45 * sc); x.lineTo(px + d * 48 * sc, y + 5 * sc); x.lineTo(hx, hy); x.stroke();
        x.beginPath(); x.arc(hx, hy, 9 * sc, 0, TAU); x.fill();
      }
      x.beginPath(); x.arc(px, y, 22 * sc, 0, TAU); x.fill();
      x.strokeStyle = rim; x.lineWidth = 3; x.beginPath(); x.arc(px, y, 22 * sc, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    }
    px += (34 + 18 * h(s, 6)) * sc;
  }
  x.fillStyle = col;
  x.fillRect(0, base + 130 * sc, 475 - row * 9, 600); x.fillRect(605 + row * 9, base + 130 * sc, 600, 600);
  return { canvas: c, top, phase: h(row, 9) * 0.6 };
}

const COLORS = ['255,190,60', '210,210,255', '110,255,110', '255,90,200', '70,210,255'];
const line = (x, x0, y0, x1, y1, style, w) => { x.strokeStyle = style; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
const dot = (x, px, py, r, style) => { x.fillStyle = style; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); };

/** Señales musicales de este instante, ya acotadas. Sin golpes reales (sin canción) se usa la rejilla. */
function music(a, react) {
  const beats = a.beatPos ?? 0, r = Math.min(1.5, react), k = Math.min(1, r);
  return {
    beats, bps: a.bps || 2, i: Math.floor(beats), f: beats - Math.floor(beats),
    kick: Math.min(1, a.kickPulse ?? a.beat ?? 0) * k, hit: Math.min(1, a.hitPulse ?? a.beat ?? 0) * k,
    bass: Math.min(1, a.bassSoft ?? a.bass ?? 0) * r, energy: Math.min(1, a.energySoft ?? a.energy ?? 0) * r,
    power: clamp(a.sectionEnergy ?? 0.6), spec: a.spectrum, ages: [a.kickAge0, a.kickAge1, a.kickAge2], k,
  };
}
const band = (m, i) => Math.min(1, (m.spec ? m.spec[((i % 32) + 32) % 32] : 0) * m.k);

/** Haces móviles: saltan a una posición nueva en cada tiempo; el dibujo (abanico, cruce, barrido) cambia cada 4 compases. */
function lasers(x, m) {
  const phrase = Math.floor(m.i / 16) % 3, ease = smoothstep(0, 0.45, m.f);
  const pose = (b, i, j) => {
    const side = i < 2 ? 1 : i > 2 ? -1 : 0, swing = b % 2 ? 1 : -1;
    if (phrase === 0) return (j - 1.5) * (b % 2 ? 0.42 : 0.14); // abanico que abre y cierra
    if (phrase === 1) return side * (b % 2 ? 0.75 : 0.15) + (j - 1.5) * 0.09; // cruce
    return swing * 0.55 * Math.sin(i * 1.3 + 1) + (j - 1.5) * 0.22; // barrido
  };
  [[120, 1400, '40,200,255'], [320, 1330, '200,60,255'], [540, 1150, '60,255,180'], [760, 1330, '200,60,255'], [960, 1400, '40,200,255']].forEach(([px, py, c], i) => {
    for (let j = 0; j < 4; j++) {
      const from = pose(m.i - 1, i, j), a = -Math.PI / 2 + from + (pose(m.i, i, j) - from) * ease;
      const ex = px + 1900 * Math.cos(a), ey = py + 1900 * Math.sin(a), lv = 0.35 + 0.65 * band(m, i * 6 + j);
      line(x, px, py, ex, ey, `rgba(${c},${0.08 * lv})`, 10 + 14 * m.bass); line(x, px, py, ex, ey, `rgba(${c},${0.3 + 0.4 * lv})`, 3 + 2 * m.kick);
    }
    dot(x, px, py, 10 + 8 * m.kick, 'rgb(220,240,255)');
  });
}

/** Ecualizador del escenario: anillo de barras, pantallas laterales, ondas en cada bombo y emblema. */
function stageFx(x, m, stage) {
  x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const v = band(m, i < 32 ? i : 63 - i), a = Math.PI / 2 + ((i + 0.5) / 64) * TAU, r0 = 200 + 20 * m.kick, r1 = r0 + 16 + 170 * v;
    line(x, 540 + r0 * Math.cos(a), 1180 + r0 * Math.sin(a), 540 + r1 * Math.cos(a), 1180 + r1 * Math.sin(a), `rgba(${i % 2 ? '90,220,255' : '210,110,255'},${0.5 * stage})`, 7);
  }
  for (let i = 0; i < 24; i++) { // ecualizador grande al pie del escenario (graves en el centro)
    const v = band(m, i < 12 ? (11 - i) * 2 : (i - 12) * 2), tall = 20 + 270 * v * v, px = 66 + i * 40;
    x.fillStyle = `rgba(${Math.round(40 + 215 * v)},${Math.round(225 - 130 * v)},255,${0.42 * stage})`;
    for (let y = 0; y < tall; y += 26) x.fillRect(px, 1440 - y - 20, 24, 16);
  }
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = `rgba(4,8,22,${stage})`; x.fillRect(50, 1070, 180, 260); x.fillRect(850, 1070, 180, 260);
  x.globalCompositeOperation = 'lighter';
  for (const sx of [55, 855]) for (let i = 0; i < 8; i++) {
    const v = band(m, i * 4), tall = 16 + 230 * v;
    x.fillStyle = `rgba(${Math.round(60 + 190 * v)},${Math.round(230 - 120 * v)},255,${0.85 * stage})`;
    x.fillRect(sx + i * 21.5, 1325 - tall, 16, tall);
  }
  for (const age of m.ages) if (age >= 0 && age < 0.7) {
    const k = 1 - age / 0.7;
    x.strokeStyle = `rgba(140,230,255,${0.45 * k * k * stage * smoothstep(0, 0.08, age)})`; x.lineWidth = 3 + 8 * k;
    x.beginPath(); x.arc(540, 1180, 190 + 620 * (1 - k * k), Math.PI, TAU); x.stroke();
  }
  ['80,180,255', '200,90,255', '150,230,255', '90,140,255'].forEach((c, i) => {
    const r = [55, 90, 128, 168][i] * (1 + 0.16 * m.kick), step = i % 2 ? 60 : 45, turn = (m.i + smoothstep(0, 0.35, m.f)) * (i % 2 ? 30 : -22.5);
    x.strokeStyle = `rgba(${c},${0.85 * stage})`; x.lineWidth = 7 + 5 * m.kick;
    for (let s = 0; s < 360; s += step) { const a0 = ((s + turn) * Math.PI) / 180; x.beginPath(); x.arc(540, 1180, r, a0, a0 + 0.56); x.stroke(); }
  });
  x.lineCap = 'butt';
  const tall = 150 + 240 * m.kick + 40 * m.energy; // chorros de chispas: saltan con el bombo
  [230, 330, 430, 650, 750, 850].forEach((fx, j) => {
    for (let i = 0; i < 30; i++) {
      const p = (h(i, 20 + j) + m.beats * (0.6 + 0.5 * h(i, 30 + j))) % 1, px = fx + (h(i, 40 + j) - 0.5) * (8 + p * 100), py = 1430 - p * tall;
      line(x, px, py, px, py + 12 + 12 * m.kick, `rgba(255,${Math.round(250 - 80 * p)},${Math.round(230 - 170 * p)},${(1 - p) * 0.7 * stage})`, 4);
    }
  });
}

function fireRing(x, t, cy, r, k) {
  if (k <= 0) return;
  for (let i = 0; i < 700; i++) {
    const a = h(i, 1) * TAU, sp = 0.5 + 1.1 * h(i, 2), p = (h(i, 3) + t * sp * 1.4) % 1, d = r * (1 + p * 0.28 * sp);
    dot(x, 540 + d * Math.cos(a), cy + d * Math.sin(a) - p * r * 0.15, Math.max(1, (1 - p) * r * 0.06), `rgba(255,${Math.round(225 - 160 * p)},${Math.round(130 * (1 - p) * (1 - p))},${0.5 * k})`);
  }
  x.strokeStyle = `rgba(255,220,130,${0.85 * k})`; x.lineWidth = 12; x.beginPath(); x.arc(540, cy, r, 0, TAU); x.stroke();
}

function crown(x, k) {
  if (k <= 0) return;
  x.save(); x.translate(540, 350); x.globalAlpha = k;
  const pts = [[-150, 70], [-175, -80], [-85, -10], [0, -125], [85, -10], [175, -80], [150, 70]];
  x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath();
  x.fillStyle = '#f0aa28'; x.fill(); x.strokeStyle = '#ffebaa'; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#d28c1e'; x.fillRect(-150, 75, 300, 38);
  for (const i of [1, 3, 5]) dot(x, pts[i][0], pts[i][1], 20, '#fff0be');
  x.restore();
}

/** Un fuego artificial por tiempo fuerte: el cohete sube durante el tiempo anterior y estalla justo en el golpe. */
function fireworks(x, m, first) {
  const every = m.power > 0.75 ? 1 : m.power > 0.45 ? 2 : 4, sec = 1 / m.bps;
  for (let b = Math.floor((m.i - 4) / every) * every; b <= m.i + 2; b += every) {
    if (b < first) continue;
    const n = ((b % 997) + 997) % 997, cx = 90 + 900 * h(n, 50), cy = 130 + 500 * h(n, 51), c = COLORS[Math.floor(h(n, 52) * COLORS.length)], size = 190 + 150 * h(n, 53);
    const a = (m.beats - b) * sec;
    if (a > -0.4 && a < 0) line(x, cx, cy - a * 1600, cx, cy - a * 1600 + 80, `rgba(255,215,130,${1 + a * 2})`, 5);
    if (a < 0 || a >= 1.6) continue;
    const k = clamp(1.3 - a / 1.25) * smoothstep(0, 0.1, a);
    const pos = (v, vx, vy) => { const e = (1 - Math.exp(-4 * v)) / 1.2; return [cx + vx * e, cy + vy * e + 70 * v * v]; };
    for (let i = 0; i < 80; i++) {
      const an = h(n * 100 + i, 4) * TAU, sp = Math.sqrt(h(n * 100 + i, 5)) * size, vx = Math.cos(an) * sp, vy = Math.sin(an) * sp;
      const [px, py] = pos(a, vx, vy), [qx, qy] = pos(Math.max(0, a - 0.14), vx, vy);
      line(x, qx, qy, px, py, `rgba(${c},${k})`, 4);
    }
  }
}

/** Confeti en los tramos con más energía. */
function confetti(x, m) {
  const k = smoothstep(0.6, 0.9, m.power);
  if (k <= 0) return;
  for (let i = 0; i < 140; i++) {
    const p = (h(i, 60) + m.beats * (0.05 + 0.06 * h(i, 61))) % 1, px = 1080 * h(i, 62) + 40 * Math.sin(m.beats * Math.PI * 0.5 + i), py = -30 + p * 1750;
    x.save(); x.translate(px, py); x.rotate(m.beats * (1 + h(i, 63) * 3) + i);
    x.fillStyle = `rgba(${COLORS[i % COLORS.length]},${0.8 * k})`; x.fillRect(-15, -7, 30, 14 * Math.abs(Math.cos(m.beats * 3 + i)) + 1); x.restore();
  }
}

/** Pinta el instante u (segundos desde que empieza la escena) sobre un lienzo de 1080 × 1920, al ritmo de `a`. */
function paint(x, art, u, a, react) {
  const m = music(a, react), stage = smoothstep(1, 1.8, u);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.drawImage(art.stage, 0, 0);
  x.globalCompositeOperation = 'lighter';
  lasers(x, m);
  if (stage > 0) stageFx(x, m, stage);
  x.globalCompositeOperation = 'source-over';
  if (stage > 0) { // marquesina curva: avanza con el compás
    x.save(); x.globalAlpha = stage; x.font = `74px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'center';
    const msg = [...'DANCE. CELEBRATE. LIVE FOREVER.   '];
    const widths = msg.map((ch) => x.measureText(ch).width), total = widths.reduce((s, v) => s + v, 0);
    for (const [dy, w, st] of [[0, 104, '#3a0e30'], [-52, 5, '#dc5aff'], [52, 5, '#dc5aff']]) {
      x.strokeStyle = st; x.lineWidth = w; x.beginPath(); x.moveTo(160, 930 + dy); x.quadraticCurveTo(540, 1020 + dy, 920, 930 + dy); x.stroke();
    }
    let px = 160 - (((m.i + smoothstep(0, 0.6, m.f)) * 95) % total);
    for (let i = 0; px < 920; i++) {
      const w = widths[i % widths.length], cx = px + w / 2;
      if (cx > 180 && cx < 900) { const q = (cx - 540) / 380; x.fillStyle = '#fff5be'; x.fillText(msg[i % msg.length], cx, 930 + 45 * (1 - q * q) - 14 * band(m, i) * m.k); }
      px += w;
    }
    x.restore();
  }
  art.crowd.forEach((row, n) => { // el público salta en cada tiempo, más fuerte con el bombo
    const jump = Math.abs(Math.sin(m.beats * Math.PI + row.phase)) * (10 + 26 * m.power) * m.k + 10 * m.kick;
    x.drawImage(row.canvas, 0, row.top + 36 - jump);
    for (let i = 0; i < 14; i++) { // móviles encendidos
      const px = 1080 * h(n * 40 + i, 70);
      if (Math.abs(px - 540) < 90) continue;
      const on = 0.25 + 0.75 * band(m, n * 5 + i);
      dot(x, px + 14 * Math.sin((m.beats * Math.PI) / 2 + i), row.top + 30 + 40 * h(n * 40 + i, 71) - jump, 4 + n, `rgba(210,235,255,${on})`);
    }
  });
  x.globalCompositeOperation = 'lighter';
  const intro = 1 - smoothstep(1.5, 2.4, u), grow = smoothstep(0.8, 2, u);
  fireRing(x, u, 590 + 180 * grow, 230 * (1 + 1.9 * grow) * (1 + 0.08 * m.kick), intro * smoothstep(0, 0.35, u));
  fireworks(x, m, m.beats - (u - 2.4) * m.bps);
  if (u > 2.4) confetti(x, m);
  const yk = smoothstep(4, 5, u);
  if (yk > 0) { // año en el cielo: late con el bombo
    x.save(); x.translate(540, 330); x.scale(1 + 0.09 * m.kick, 1 + 0.09 * m.kick);
    x.font = `330px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = `rgba(255,180,70,${(0.22 + 0.2 * m.bass) * yk})`; x.lineWidth = 26; x.strokeText('2027', 0, 0, 860);
    x.strokeStyle = `rgba(255,235,170,${0.85 * yk})`; x.lineWidth = 7; x.strokeText('2027', 0, 0, 860);
    x.restore();
  }
  x.globalCompositeOperation = 'source-over';
  crown(x, (1 - smoothstep(0.9, 1.4, u)) * smoothstep(0, 0.35, u));
  if (u > 1) { // título dorado: rebota con la caja y el bombo
    const pop = smoothstep(1, 2.2, u), shrink = smoothstep(3.6, 5, u);
    const s = (0.3 + 0.7 * pop) * (1 - 0.3 * shrink) * (1 + 0.075 * Math.max(m.kick, m.hit));
    x.globalAlpha = pop; x.drawImage(art.title, 540 - 520 * s, 690 - 280 * s - 12 * m.kick, 1040 * s, 560 * s); x.globalAlpha = 1;
  }
}

export function newYearScene(p, env) {
  // Vista previa: hasta 1280 px de alto (portátiles modestos); exportación: hasta 1920.
  const H = Math.round(Math.min(env.renderHeight || 960, env.quality?.level === 'x' ? 1920 : 1280));
  const W = Math.max(2, Math.round(H * (env.aspect || 0.5625)));
  const canvas = sheet(W, H), x = canvas.getContext('2d');
  const art = { stage: makeStage(), crowd: [0, 1, 2, 3, 4].map(makeCrowd), title: makeTitle(LINES[p.message] || LINES.magic) };
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const mat = shaderMaterial({
    blending: THREE.NormalBlending, uniforms: { tMap: { value: tex } },
    vertex: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragment: 'uniform sampler2D tMap; uniform float uOpacity, uGlow; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tMap, vUv).rgb * uGlow, uOpacity); }',
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  return {
    object: mesh,
    update(t, a, p, env) {
      // La secuencia de entrada se ve una vez; después el espectáculo sigue a la canción sin repetirse.
      const u = Math.max(0, env.local) * p.speed;
      const s = Math.min(W / 1080, H / 1920);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#02040e'; x.fillRect(0, 0, W, H);
      // golpe de cámara: la imagen se acerca un poco con cada bombo
      const z = s * (1 + 0.016 * Math.min(1, a.kickPulse || 0) * Math.min(1, p.react));
      x.setTransform(z, 0, 0, z, (W - 1080 * z) / 2, (H - 1920 * z) / 2);
      x.save(); x.beginPath(); x.rect(0, 0, 1080, 1920); x.clip();
      paint(x, art, u, a, Math.min(1.5, p.react));
      x.restore();
      tex.needsUpdate = true;
      mat.uniforms.uOpacity.value = p.opacity;
      mat.uniforms.uGlow.value = 0.9 + 0.1 * Math.min(2, p.glow);
    },
  };
}
