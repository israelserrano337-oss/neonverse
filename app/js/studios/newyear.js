// Escena «Fin de Año 2027»: anillo de fuego con corona, escenario con láseres, público, título dorado,
// fuegos artificiales y el año en el cielo. Se pinta en un lienzo 2D a pantalla completa; todo es función
// del tiempo (mismo resultado en vista previa y exportación) y el año entra con fundidos, sin destellos.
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

// [segundo, x, y, color] de cada fuego artificial
const GOLD = '255,190,60', WHITE = '210,210,255', GREEN = '110,255,110';
const BURSTS = [[4.6, 180, 330, GOLD], [4.8, 450, 200, WHITE], [5.1, 760, 230, WHITE], [5.3, 930, 450, GOLD], [5.7, 260, 520, GOLD], [5.9, 800, 560, GOLD], [6.2, 560, 330, WHITE],
  [6.4, 330, 200, GOLD], [6.7, 190, 660, WHITE], [6.8, 860, 660, GREEN], [7.0, 540, 640, WHITE], [7.1, 760, 220, GOLD], [7.3, 240, 300, GOLD], [7.5, 540, 180, GOLD]];

const line = (x, x0, y0, x1, y1, style, w) => { x.strokeStyle = style; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
const dot = (x, px, py, r, style) => { x.fillStyle = style; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); };

function lasers(x, t, k) {
  [[120, 1400, '40,200,255'], [320, 1330, '170,60,255'], [540, 1180, '60,255,180'], [760, 1330, '170,60,255'], [960, 1400, '40,200,255']].forEach(([px, py, c], i) => {
    for (let j = 0; j < 3; j++) {
      const a = -Math.PI / 2 + (j - 1) * 0.5 + 0.3 * Math.sin(t * 1.7 + i * 1.3 + j * 0.4);
      const ex = px + 1900 * Math.cos(a), ey = py + 1900 * Math.sin(a);
      line(x, px, py, ex, ey, `rgba(${c},${0.12 * k})`, 14); line(x, px, py, ex, ey, `rgba(${c},${0.55 * k})`, 3);
    }
    dot(x, px, py, 12, 'rgb(220,240,255)');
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

function fireworks(x, u) {
  // a partir del segundo 8 la tanda se repite cada 3,5 s
  const times = u < 8 ? [u] : [u, 4.6 + ((u - 4.6) % 3.5)];
  for (const now of times) BURSTS.forEach(([t0, cx, cy, c], b) => {
    const a = now - t0;
    if (a > -0.5 && a < 0) line(x, cx, cy - a * 1400, cx, cy - a * 1400 + 70, `rgba(255,210,120,${1 + a * 1.5})`, 4);
    if (a < 0 || a >= 2.2) return;
    const k = clamp(1.3 - a / 1.7) * smoothstep(0, 0.2, a);
    const pos = (v, vx, vy) => { const e = (1 - Math.exp(-3 * v)) / 1.5; return [cx + vx * e, cy + vy * e + 55 * v * v]; };
    for (let i = 0; i < 110; i++) {
      const an = h(b * 200 + i, 4) * TAU, sp = Math.sqrt(h(b * 200 + i, 5)) * 250, vx = Math.cos(an) * sp, vy = Math.sin(an) * sp;
      const [px, py] = pos(a, vx, vy), [qx, qy] = pos(Math.max(0, a - 0.22), vx, vy);
      line(x, qx, qy, px, py, `rgba(${c},${k})`, 3);
    }
  });
}

/** Pinta el segundo u de la secuencia sobre un lienzo de 1080 × 1920. */
function paint(x, art, u, a, react) {
  const stage = smoothstep(1, 1.8, u), energy = Math.min(1, a.energySoft ?? a.energy ?? 0) * react;
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.drawImage(art.stage, 0, 0);
  x.globalCompositeOperation = 'lighter';
  lasers(x, u, 0.6 + 0.25 * Math.min(1, energy));
  if (stage > 0) {
    ['80,180,255', '200,90,255', '150,230,255', '90,140,255'].forEach((c, i) => {
      const r = [60, 100, 145, 190][i], step = i % 2 ? 60 : 45;
      x.strokeStyle = `rgba(${c},${0.8 * stage})`; x.lineWidth = 6;
      for (let s = 0; s < 360; s += step) { const a0 = ((s + u * (i % 2 ? 50 : -35)) * Math.PI) / 180; x.beginPath(); x.arc(540, 1180, r, a0, a0 + 0.56); x.stroke(); }
    });
    const tall = 260 + 90 * Math.min(1, energy); // chispas
    [250, 340, 420, 660, 740, 830].forEach((fx, j) => {
      for (let i = 0; i < 60; i++) {
        const p = (h(i, 20 + j) + u * (0.9 + h(i, 30 + j))) % 1, px = fx + (h(i, 40 + j) - 0.5) * (8 + p * 90), py = 1420 - p * tall;
        line(x, px, py, px, py + 14, `rgba(255,${Math.round(250 - 80 * p)},${Math.round(230 - 170 * p)},${(1 - p) * stage})`, 2);
      }
    });
  }
  x.globalCompositeOperation = 'source-over';
  if (stage > 0) { // marquesina curva
    x.save(); x.globalAlpha = stage; x.font = `74px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'center';
    const msg = 'DANCE. CELEBRATE. LIVE FOREVER.   ';
    const widths = [...msg].map((ch) => x.measureText(ch).width), total = widths.reduce((s, v) => s + v, 0);
    for (const [dy, w, st] of [[0, 104, '#3a0e30'], [-52, 5, '#dc5aff'], [52, 5, '#dc5aff']]) {
      x.strokeStyle = st; x.lineWidth = w; x.beginPath(); x.moveTo(160, 1010 + dy); x.quadraticCurveTo(540, 1100 + dy, 920, 1010 + dy); x.stroke();
    }
    let px = 160 - ((u * 190) % total);
    for (let i = 0; px < 920; i++) {
      const w = widths[i % widths.length], cx = px + w / 2;
      if (cx > 180 && cx < 900) { const q = (cx - 540) / 380; x.fillStyle = '#fff5be'; x.fillText([...msg][i % widths.length], cx, 1010 + 45 * (1 - q * q)); }
      px += w;
    }
    x.restore();
  }
  for (const row of art.crowd) { // el público salta a compás
    const dy = Math.abs(Math.sin((a.beatPos ?? u * 2.1) * Math.PI + row.phase)) * 14 * Math.min(1, react);
    x.drawImage(row.canvas, 0, row.top + 14 - dy);
  }
  x.globalCompositeOperation = 'lighter';
  const intro = 1 - smoothstep(1.5, 2.4, u), grow = smoothstep(0.8, 2, u);
  fireRing(x, u, 590 + 180 * grow, 230 * (1 + 1.9 * grow), intro * smoothstep(0, 0.35, u));
  fireworks(x, u);
  const yk = smoothstep(6.4, 7.3, u);
  if (yk > 0) { // año en el cielo
    x.font = `330px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeStyle = `rgba(255,180,70,${0.35 * yk})`; x.lineWidth = 24; x.strokeText('2027', 540, 380, 900);
    x.strokeStyle = `rgba(255,235,170,${0.85 * yk})`; x.lineWidth = 7; x.strokeText('2027', 540, 380, 900);
  }
  x.globalCompositeOperation = 'source-over';
  crown(x, (1 - smoothstep(0.9, 1.4, u)) * smoothstep(0, 0.35, u));
  if (u > 1) { // título dorado
    const pop = smoothstep(1, 2.2, u), shrink = smoothstep(4.4, 6.4, u);
    const s = (0.3 + 0.7 * pop) * (1 + 0.06 * smoothstep(2.4, 3.9, u)) * (1 - 0.33 * shrink);
    x.globalAlpha = pop; x.drawImage(art.title, 540 - 520 * s, 720 + 80 * shrink - 280 * s, 1040 * s, 560 * s); x.globalAlpha = 1;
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
      // En un clip sigue su propio reloj; en la vista del estudio (sin final) se repite cada 12 s.
      const u = env.dur > 1e8 ? env.local % 12 : Math.max(0, env.local) * p.speed;
      const s = Math.min(W / 1080, H / 1920);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#02040e'; x.fillRect(0, 0, W, H);
      x.setTransform(s, 0, 0, s, (W - 1080 * s) / 2, (H - 1920 * s) / 2);
      x.save(); x.beginPath(); x.rect(0, 0, 1080, 1920); x.clip();
      paint(x, art, u, a, Math.min(1.5, p.react));
      x.restore();
      tex.needsUpdate = true;
      mat.uniforms.uOpacity.value = p.opacity;
      mat.uniforms.uGlow.value = 0.98 + 0.12 * Math.min(2, p.glow);
    },
  };
}
