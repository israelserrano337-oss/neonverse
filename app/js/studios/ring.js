// Aro de barras (ecualizador). Las alturas salen de la pista del aro (audio/ring-track.js), calculada una vez por canción:
// aquí solo se leen y se colocan. Todo es función de t, así que exportar repite exactamente lo que se ve.
import * as THREE from 'three';
import { shaderMaterial, setCommon } from '../engine/materials.js';
import { PAL_GLSL } from '../engine/glsl.js';
import { clamp } from '../core/util.js';
import { RING_BANDS, ringAt } from '../audio/ring-track.js';
import { R0, TONE, quads, ringSize, ringY, mirrorAt } from './stage.js';

const only = ['halo'];
export const RING_PARAMS = [
  { key: 'style', label: 'Estilo de las barras', options: [{ value: 'tube', label: 'Tubos de neón' }, { value: 'led', label: 'Bloques LED' }, { value: 'thin', label: 'Líneas finas' }, { value: 'dots', label: 'Puntos' }], value: 'tube', only },
  { key: 'layout', label: 'Reparto de la música', options: [{ value: 'down', label: 'Graves abajo' }, { value: 'up', label: 'Graves arriba' }, { value: 'quad', label: 'Cuatro lados iguales' }, { value: 'full', label: 'Vuelta completa (sin espejo)' }], value: 'down', only },
  { key: 'paint', label: 'Reparto del color', options: [{ value: 'blend', label: 'Degradado alrededor' }, { value: 'height', label: 'Por altura (de la base a la punta)' }, { value: 'zones', label: 'Por zonas' }, { value: 'spin', label: 'Gira con la música' }, { value: 'kick', label: 'Cambia con cada bombo' }], value: 'blend', only },
  { key: 'bars', label: 'Número de barras', min: 60, max: 240, step: 4, value: 180, only, rebuild: true },
  { key: 'inner', label: 'Barras hacia dentro (sobre la foto)', min: 0, max: 1.5, step: 0.01, value: 0.45, only },
  { key: 'fall', label: 'Caída de las barras', min: 0.3, max: 3, step: 0.01, value: 1, only },
  { key: 'punch', label: 'Golpe del bombo (late y lanza ondas)', min: 0, max: 1.5, step: 0.01, value: 1, only },
  { key: 'spin', label: 'Giro del aro', min: -2, max: 2, step: 0.01, value: 0, only },
];

const MIRROR = /* glsl */ `
uniform float uMirror, uFloorY;
vec4 place(vec2 q){ if (uMirror > 0.0) q.y = 2.0 * uFloorY - q.y; vY = q.y; return projectionMatrix * modelViewMatrix * vec4(q, 0.0, 1.0); }`;
// El reflejo solo se ve por debajo del suelo y se apaga al bajar
const FADE = 'float seen = uMirror > 0.0 ? uMirror * smoothstep(uFloorY - 0.4, uFloorY - 1.4, vY) * smoothstep(uFloorY - 15.0, uFloorY - 1.0, vY) : 1.0;';
// uPaint: x = color por altura (0/1), y = el color da la vuelta entera (0/1)
const PAINT = /* glsl */ `uniform vec2 uPaint; vec3 paint(float u, float h, float mode){ u = mix(u, 0.6666 * clamp(h, 0.0, 1.0), uPaint.x); return uPaint.y > 0.5 && mode < 0.5 ? palRaw(u) : tone(u, mode); }`;
const BAR_VERT = /* glsl */ `
attribute vec4 aBar; // ángulo, radio interior, radio exterior, color
uniform float uW, uSquare;
varying vec2 vP; varying vec2 vR; varying vec3 vCol; varying float vY;
${MIRROR}
${PAL_GLSL}
${TONE}
${PAINT}
uniform float uShift, uMode, uR, uTop;
void main(){
  vec2 d = vec2(sin(aBar.x), cos(aBar.x)), n = vec2(d.y, -d.x);
  vec2 r = uSquare > 0.0 ? vec2(aBar.z - uSquare, aBar.z + uSquare) : aBar.yz;
  float pad = uW * 0.5, a = mix(r.x - pad, r.y + pad, position.y + 0.5), x = position.x * (uSquare > 0.0 ? 2.0 * uSquare + uW : uW * 1.7);
  vP = vec2(x, a); vR = r;
  vCol = paint(aBar.w + uShift, uSquare > 0.0 ? abs(0.5 * (r.x + r.y) - uR) / uTop : 0.0, uMode); // un color por barra: no hace falta repetirlo en cada píxel
  gl_Position = place(d * a + n * x);
  if (uMirror > 0.0 && min(d.y * r.x, d.y * r.y) > uFloorY + 15.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // su reflejo cae donde ya no se ve: fuera
}`;
const BAR_FRAG = /* glsl */ `
${TONE}
${PAINT}
uniform float uGlow, uOpacity, uShift, uMode, uW, uSquare, uMirror, uFloorY, uStyle, uR, uTop, uLow;
varying vec2 vP; varying vec2 vR; varying vec3 vCol; varying float vY;
void main(){
  ${FADE}
  float px = length(vec2(dFdx(vP.x), dFdy(vP.x))), h = (vP.y - uR) / (vP.y > uR ? uTop : uR * 0.8);
  vec3 col = uPaint.x > 0.5 && uSquare <= 0.0 ? paint(0.0, abs(h), uMode) : vCol, c; float a; // «por altura» sí cambia a lo largo de la barra
  if (uSquare > 0.0) { // cuadrito
    vec2 e = abs(vP - vec2(0.0, 0.5 * (vR.x + vR.y))) - uSquare;
    a = smoothstep(px * 0.6, -px * 0.6, max(e.x, e.y)); c = mix(col, vec3(1.0), 0.5);
  } else if (uStyle > 0.5) { // bloques LED o puntos: solo se encienden los que alcanza la barra
    float pitch = uStyle > 1.5 ? max(uW * 1.35, 0.3) : 0.46, k = floor((vP.y - uR) / pitch), y = (fract((vP.y - uR) / pitch) - 0.5) * pitch, mid = uR + (k + 0.5) * pitch;
    float on = smoothstep(-0.25, 0.25, (mid - vR.x) / pitch) * smoothstep(-0.25, 0.25, (vR.y - mid) / pitch), last = smoothstep(1.6, 0.4, (vR.y - mid) / pitch) * step(uR, mid);
    float e = uStyle > 1.5 ? length(vec2(vP.x, y)) - min(uW * 0.5, pitch * 0.42) : max(abs(vP.x) - uW * 0.47, abs(y) - pitch * 0.34);
    a = smoothstep(px * 0.6, -px * 0.6, e) * on; c = mix(col * (0.62 + 0.3 * clamp(abs(h), 0.0, 1.0)), mix(col, vec3(1.0), 0.6), 0.75 * last);
  } else { // tubo: contorno oscuro, color, brillo por el centro y la punta encendida
    float r = uW * 0.5, tip = smoothstep(1.5, 0.0, vR.y - vP.y) * smoothstep(0.3, 1.6, vR.y - uR), d = length(vec2(vP.x, vP.y - clamp(vP.y, vR.x + r, max(vR.x + r, vR.y - r))));
    float body = smoothstep(r + px * 0.6, r - px * 0.6, d), edge = 0.55 * smoothstep(r * 1.55 + px, r, d), n = min(1.0, abs(vP.x) / r);
    a = max(body, edge);
    c = mix(col * (0.42 + 0.58 * sqrt(1.0 - n * n)), mix(col, vec3(1.0), 0.55), 0.5 * exp(-n * n * 7.0) + 0.4 * tip) * body / max(a, 0.001);
  }
  if (vP.y < uR - 0.2) a *= 0.8; // hacia dentro, un poco más claras para no tapar la foto
  a *= seen * uOpacity; if (a < 0.004) discard;
  gl_FragColor = vec4(c * uGlow * uPalIntensity, a);
}`;
const RING_VERT = /* glsl */ `
uniform float uR; varying vec2 vP; varying float vY;
${MIRROR}
void main(){ vP = position.xy * uR * 2.5; gl_Position = place(vP); }`;
const RING_FRAG = /* glsl */ `
${TONE}
${PAINT}
uniform float uGlow, uOpacity, uShift, uMode, uR, uLow, uMirror, uFloorY, uHue;
varying vec2 vP; varying float vY;
void main(){
  ${FADE}
  float r = length(vP), px = length(vec2(dFdx(r), dFdy(r))), d = abs(r - uR), th = abs(r - uR * (1.02 + 0.035 * uLow));
  float w = 0.12 + 0.07 * uLow, body = smoothstep(w + px * 0.6, w - px * 0.6, d), edge = 0.75 * smoothstep(w + 0.13 + px, w + 0.03, d), line = smoothstep(0.03 + px, 0.03 - px * 0.5, th) * 0.8;
  float y = vP.y / uR, a = max(max(body, edge), line);
  vec3 col = paint(0.4133 + uHue + uShift, 0.5, uMode), c = mix(col, vec3(1.0), 0.2 + 0.3 * y * y + 0.25 * uLow) * max(body, line) / max(a, 0.001);
  a *= seen * uOpacity; if (a < 0.004) discard;
  gl_FragColor = vec4(c * uGlow * uPalIntensity, a);
}`;
// Ondas que salen del aro con cada bombo: una corona estrecha por onda, que solo cubre lo que brilla.
// aBar = coseno, seno, 0 borde de dentro / 1 de fuera, número de onda
const WAVE_VERT = /* glsl */ `
attribute vec4 aBar; uniform float uR, uShift, uMode, uHue; uniform vec3 uAge; varying vec2 vP; varying vec2 vW; varying vec3 vCol;
${PAL_GLSL}
${TONE}
${PAINT}
void main(){
  float t = (aBar.w < 0.5 ? uAge.x : aBar.w < 1.5 ? uAge.y : uAge.z) / 0.75, k = max(0.0, 1.0 - t) * max(0.0, 1.0 - t), R = uR * (1.0 + 1.25 * (1.0 - k));
  vW = vec2(R, k * smoothstep(0.0, 0.08, t)); vCol = mix(paint(uHue + uShift, 0.0, uMode), vec3(1.0), 0.25);
  vP = aBar.xy * (aBar.z > 0.5 ? R + 0.14 : max(uR * 0.99, R - 0.5 - 2.3 * (1.0 - t)));
  gl_Position = t < 1.0 ? projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const WAVE_FRAG = /* glsl */ `
uniform float uGlow, uOpacity, uR, uAmt; varying vec2 vP; varying vec2 vW; varying vec3 vCol;
void main(){
  float r = length(vP), d = r - vW.x, a = vW.y * (smoothstep(0.1, 0.02, abs(d)) * 0.5 + 0.16 * exp(-abs(d) * 1.6) * step(d, 0.0));
  a *= uAmt * uOpacity * step(uR, r); if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * uGlow * uPalIntensity, min(a, 1.0));
}`;
function waveRings(material) {
  const S = 96, at = [], ix = [], g = new THREE.BufferGeometry();
  for (let w = 0; w < 3; w++) for (let i = 0; i <= S; i++) { const q = (i / S) * Math.PI * 2, b = at.length / 4; at.push(Math.cos(q), Math.sin(q), 0, w, Math.cos(q), Math.sin(q), 1, w); if (i < S) ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  g.setAttribute('aBar', new THREE.Float32BufferAttribute(at, 4)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3)); g.setIndex(ix);
  const o = new THREE.Mesh(g, material); o.frustumCulled = false; return o;
}
// Chispas: dos corrientes de puntos que rodean el aro. aBar = número, azar, azar, azar
const SPARK_VERT = /* glsl */ `
attribute vec4 aBar; uniform float uTime, uR, uFlow, uEnergy, uSize; varying vec2 vP; varying float vC; varying float vL;
void main(){
  float s = mod(aBar.x, 2.0), j = aBar.x / 180.0, b = aBar.z * 3.0 - 1.5, a = (s > 0.5 ? 1.0 : -1.0) * (uFlow - j * 1.9) + s * 2.4, e = a + 0.4 * b * j;
  float r = uR * (1.12 + 0.34 * sin(a * 1.5 + s * 2.0 + uTime * 0.17)) + b * (0.5 + 2.5 * j), d = uSize * (0.11 + 0.28 * aBar.y * aBar.y) * (1.0 + 0.5 * uEnergy);
  vL = (1.0 - j * 0.8) * (0.55 + 0.45 * sin(uTime * (2.0 + 3.0 * aBar.y) + aBar.x * 2.4)); vC = floor(aBar.w * 3.0) / 3.0; vP = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vec2(cos(e) * r, -sin(e) * r * (0.94 + 0.1 * b)) + vP * d, 0.0, 1.0);
}`;
const SPARK_FRAG = /* glsl */ `
${TONE}
uniform float uGlow, uOpacity, uShift, uMode, uAmt; varying vec2 vP; varying float vC; varying float vL;
void main(){ float r = length(vP), a = (smoothstep(0.62, 0.42, r) + 0.25 * smoothstep(1.0, 0.3, r)) * vL * uAmt * uOpacity; if (a < 0.004) discard;
  gl_FragColor = vec4(mix(tone(vC * 0.9999 + uShift, uMode), vec3(1.0), 0.1) * uGlow * uPalIntensity, min(a, 1.0)); }`;

/** Qué banda (0 graves … 1 agudos) y qué sitio del degradado (0..1) tiene la barra i de n, empezando arriba y en el sentido del reloj. */
export function barPlace(layout, i, n) {
  const u = (i + 0.5) / n, half = u < 0.5 ? u * 2 : 2 - u * 2; // half: 0 arriba, 1 abajo
  if (layout === 'up') return [0.02 + 0.9 * half, half];
  if (layout === 'quad') { const q = Math.abs(((u * 4) % 1) * 2 - 1); return [0.02 + 0.9 * (1 - q), 1 - q]; }
  if (layout === 'full') { const k = u < 0.94 ? u / 0.94 : 1 - (u - 0.94) / 0.06; return [0.02 + 0.9 * k, 1 - half]; } // el último tramo vuelve a los graves, sin escalón
  return [0.02 + 0.9 * (1 - half), 1 - half];
}
/** Altura entre bandas: curva suave, para que el aro no se vea a escalones. */
export const between = (a, k) => { const p = clamp(k) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(p)), q = p - i, s = q * q * (3 - 2 * q); return a[i] + (a[i + 1] - a[i]) * s; };

export function buildHalo(p) {
  const N = clamp(Math.round((p.bars ?? 180) / 4) * 4, 60, 240), group = new THREE.Group(), NB = THREE.NormalBlending, pitch = (2 * Math.PI * R0) / N;
  const shared = { uR: { value: R0 }, uFloorY: { value: 0 }, uLow: { value: 0 }, uPaint: { value: new THREE.Vector2() }, uHue: { value: 0 }, uTop: { value: 10 }, uStyle: { value: 0 }, uW: { value: pitch * 0.74 } };
  const mat = (vertex, fragment, extra = {}, blending = NB) => shaderMaterial({ vertex, fragment, blending, side: THREE.DoubleSide, uniforms: { uMirror: { value: 0 }, uSquare: { value: 0 }, ...shared, ...extra } });
  const plane = (m, r0, r1) => { const o = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72), m); // solo la corona que se ve: un cuadro entero costaba pintar miles de puntos vacíos
    o.frustumCulled = false; return o; };
  const bar = (o) => quads(N, mat(BAR_VERT, BAR_FRAG, o)), ring = (o) => plane(mat(RING_VERT, RING_FRAG, o), 0.35, 0.46);
  const square = { uSquare: { value: Math.min(0.15, pitch * 0.4) } }, mi = () => ({ uMirror: { value: 0.32 } });
  const waves = waveRings(mat(WAVE_VERT, WAVE_FRAG, { uAge: { value: new THREE.Vector3(9, 9, 9) }, uAmt: { value: 1 } }, THREE.AdditiveBlending));
  const mirror = [bar(mi()), bar({ ...square, ...mi() }), ring(mi())], bars = bar(), caps = bar(square), hoop = ring(); // se pintan en el orden en que se crean
  mirror[0].geometry.setAttribute('aBar', bars.geometry.attributes.aBar); mirror[1].geometry.setAttribute('aBar', caps.geometry.attributes.aBar);
  const sparks = quads(180, mat(SPARK_VERT, SPARK_FRAG, { uFlow: { value: 0 }, uSize: { value: 1 }, uAmt: { value: 1 } }, THREE.AdditiveBlending));
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 180; i++) sparks.geometry.attributes.aBar.array.set([i, rnd(i, 1), (rnd(i, 2) + rnd(i, 3) + rnd(i, 4)) / 3, rnd(i, 5)], i * 4);
  const all = [waves, ...mirror, bars, caps, hoop, sparks], level = new Float32Array(RING_BANDS), peak = new Float32Array(RING_BANDS);
  group.add(...all);
  let sites = null, layout = null;
  return {
    object: group,
    update(t, a, p, env) {
      if (layout !== p.layout) { layout = p.layout; sites = Array.from({ length: N }, (_, i) => barPlace(layout, i, N)); }
      const tan = Math.tan((env.fov * Math.PI) / 360), size = (p.scale ?? 1) * ringSize(env.aspect);
      const D = 12.5 / (tan * Math.min(1, env.aspect)) / size; // medio ancho (o medio alto) de la pantalla = 12,5
      const half = tan * D, cy = ringY(env.aspect) * half, sp = p.speed ?? 1, kick = Math.min(1, a.kickPulse || 0);
      // por encima de lo normal crecen a la mitad: con todo al máximo las barras llenaban el cuadro de golpe
      const calm = (v) => (v > 1 ? 1 + (v - 1) * 0.5 : v), react = calm(Math.min(1.5, p.react ?? 1)) * Math.min(1, a.gain ?? 1), punch = (p.punch ?? 1) * Math.min(1, react);
      const beat = 1 + 0.045 * punch * kick;
      group.position.set(0, cy, -D); group.scale.setScalar(beat);
      group.rotation.set(p.tilt || 0, 0.3 * (p.orbit ?? 0.35) * Math.sin(t * 0.23), 0);
      if (a.ring) ringAt(a.ring, a.ringTime, { fall: p.fall ?? 1, hang: Math.max(0.2, p.trail ?? 1) }, level, peak); else { level.fill(0); peak.fill(0); }
      const H = 9 * calm(p.height ?? 1) * react, turn = (p.spin || 0) * (0.18 * t * sp + 0.35 * (a.kickTravel || 0) * Math.min(1, react));
      const inner = p.inner ?? 0.45, B = bars.geometry.attributes.aBar, C = caps.geometry.attributes.aBar, paint = p.paint || 'blend';
      const ki = a.kickIndex ?? 0, hue = paint === 'spin' ? (0.03 * t + 0.22 * (a.travel || 0)) * sp : paint === 'kick' ? (ki - 1 + Math.min(1, (a.kickAge0 ?? 9) / 0.16)) / 3 : 0;
      for (let i = 0, n = 0; i < N; i++, n += 4) {
        const [k, u] = sites[i], v = between(level, k), out = 0.26 + H * v, inn = inner > 0 ? Math.min(R0 * 0.6, (0.2 + H * 0.5 * v) * inner) : 0;
        const col = paint === 'zones' ? (u > 0.88 ? 0.6666 : 0.6666 * clamp((0.88 - u) / 0.66)) : paint === 'spin' ? i / N + hue : 0.6666 * (1 - u) + hue;
        const g = ((i + 0.5) / N) * Math.PI * 2 + turn;
        B.array[n] = C.array[n] = g; B.array[n + 1] = R0 - inn; B.array[n + 2] = R0 + out; C.array[n + 2] = R0 + Math.max(out, 0.26 + H * between(peak, k)) + 0.5; B.array[n + 3] = C.array[n + 3] = col;
      }
      B.needsUpdate = C.needsUpdate = true;
      shared.uFloorY.value = ((2 * mirrorAt(env.aspect) - 1) * half - cy) / beat;
      shared.uLow.value = Math.max(level[3], kick) * Math.min(1, react); shared.uTop.value = Math.max(2, H); shared.uHue.value = hue;
      shared.uPaint.value.set(paint === 'height' ? 1 : 0, paint === 'spin' || paint === 'kick' ? 1 : 0);
      shared.uStyle.value = p.style === 'led' ? 1 : p.style === 'dots' ? 2 : 0; shared.uW.value = pitch * (p.style === 'thin' ? 0.34 : p.style === 'led' ? 0.84 : 0.74);
      for (const m of all) setCommon(m.material, p, { uGlow: Math.min(1.6, 0.35 + 0.6 * (p.glow ?? 1.1)) / Math.max(1, (H * (0.75 + 0.25 * punch)) / 9) ** 0.85, // cuanto más grande, menos brillo por barra: nunca deslumbra
         uTime: t, uEnergy: a.energySoft ?? a.energy ?? 0 });
      for (const m of mirror) m.visible = !!env.stage;
      const W = waves.material.uniforms; W.uAge.value.set(a.kickAge0 ?? 9, a.kickAge1 ?? 9, a.kickAge2 ?? 9); W.uAmt.value = punch; waves.visible = punch > 0.01;
      const core = p.core ?? 1, U = sparks.material.uniforms; sparks.visible = core > 0.01;
      U.uFlow.value = t * 0.55 * sp + 0.5 * (a.travel || 0) * Math.min(1, react) + 0.25 * punch * (a.kickTravel || 0); U.uAmt.value = Math.min(1, core); U.uSize.value = 0.7 + 0.3 * core;
    },
  };
}
