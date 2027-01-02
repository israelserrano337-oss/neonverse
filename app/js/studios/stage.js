// Aro de barras (ecualizador) y Escenario con focos (fondo). Van bien juntos: el aro se refleja entonces en el suelo.
// Todo es función de t: los cuadritos que flotan salen del espectro del último segundo, no del fotograma anterior.
import * as THREE from 'three';
import { shaderMaterial, setCommon } from '../engine/materials.js';
import { clamp } from '../core/util.js';

const BANDS = 32, SIDE = 90, R0 = 7.5; // radio del aro: la pantalla mide 12,5 de medio ancho
/** 1 en vertical (9:16) y 0 en cuadrado y apaisado, donde todo va más centrado y pequeño para que quepa. */
const tall = (aspect) => clamp((1 / (aspect || 0.5625) - 1) / 0.777);
/** Alto del suelo y del espejo del reflejo, medidos desde abajo (0 a 1). */
export const floorAt = (aspect) => 0.2 + 0.14 * tall(aspect);
/** Tamaño y altura del aro en el cuadro (1 = medio ancho o alto), para colocar lo que va dentro. */
const ringSize = (aspect) => 0.7 + 0.3 * tall(aspect), ringY = (aspect) => 0.05 + 0.19 * tall(aspect);
/** Ajustes de una foto para que quede dentro del aro. */
export const photoInRing = (aspect) => ({ frame: 'circle', frameScale: +(R0 / 12.5 * ringSize(aspect)).toFixed(2), scale: 1, offsetX: 0, offsetY: +ringY(aspect).toFixed(2), rotate: 0 });
const mirrorAt = (aspect) => 0.16 + 0.1 * tall(aspect);

/**
 * Niveles de las 32 bandas en t (`level`) y altura de sus cuadritos (`peak`, que caen desde lo más alto del último segundo).
 * El espectro viene muy igualado (los graves casi no se mueven), así que cada banda se mide por cuánto se aparta de su propia
 * media de alrededor, y el bombo real empuja los graves. `kick` es su pulso y `ages`, los segundos desde los últimos bombos.
 */
export function haloLevels(at, t, { gain = 1, fall = 1, kick = 0, ages = [] } = {}) {
  const mean = new Float32Array(BANDS), dev = new Float32Array(BANDS), level = new Float32Array(BANDS), peak = new Float32Array(BANDS), tmp = new Float32Array(BANDS);
  let sum = 0;
  for (let j = Math.ceil((t - 2.4) / 0.1); j * 0.1 <= t + 2.4; j++) {
    const w = 1 - Math.abs(j * 0.1 - t) / 2.4, s = at(j * 0.1, tmp); sum += w;
    for (let i = 0; i < BANDS; i++) { mean[i] += s[i] * w; dev[i] += s[i] * s[i] * w; }
  }
  for (let i = 0; i < BANDS; i++) { mean[i] /= sum; dev[i] = Math.sqrt(Math.max(0, dev[i] / sum - mean[i] * mean[i])); }
  const drop = (d) => 0.9 * fall * d * d + 12 * Math.max(0, d - 0.7) ** 2; // lo que ha caído un cuadrito; al segundo ya no cuenta
  const lift = (v, i) => { const q = Math.max(0, 0.3 + (0.34 * (v - mean[i])) / (dev[i] + 0.035)) * gain; return (q / (1 + 0.3 * q)) * Math.min(1, 1.6 * mean[i]); };
  for (const [d, w] of [[0, 0.5], [0.02, 0.3], [0.04, 0.2]]) { const s = at(t - d, tmp); for (let i = 0; i < BANDS; i++) level[i] += lift(s[i], i) * w; }
  // Siempre en los mismos instantes (múltiplos de 1/30) y en t: si se movieran con t, los cuadritos temblarían a 60 fps
  const last = Math.floor(t * 30);
  for (let k = -1; k < 30; k++) { const d = k < 0 ? 0 : t - (last - k) / 30, s = at(t - d, tmp), c = drop(d); for (let i = 0; i < BANDS; i++) peak[i] = Math.max(peak[i], lift(s[i], i) - c); }
  const low = (i) => 0.5 * gain * (1 - (i / 8) ** 2);
  for (let i = 0; i < 8; i++) {
    level[i] += low(i) * Math.min(1, kick);
    for (const g of ages) if (g >= 0) peak[i] = Math.max(peak[i], 0.35 * gain + low(i) - drop(g) - 2 * g * g); // caen más deprisa: el siguiente bombo llega enseguida
    peak[i] = Math.max(peak[i], level[i]);
  }
  const sharp = (a) => a.map((v, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(BANDS - 1, i + 2); j++) { s += a[j]; n++; } return Math.max(0, v + 1.1 * (v - s / n)); });
  return { level: sharp(level), peak: sharp(peak) };
}
const between = (a, k) => { const p = k * (BANDS - 1), i = Math.min(BANDS - 2, Math.floor(p)), q = p - i, s = q * q * (3 - 2 * q); return a[i] + (a[i + 1] - a[i]) * s; };

// El degradado de la paleta no gira con el tiempo en estas piezas: cada zona conserva su color
const TONE = /* glsl */ `vec3 tone(float u, float mode){ return mode < 0.5 ? palRaw(min(u, 0.6666)) : layerColor(u, mode); }`;
// ------------------------------------------------------------ piezas del aro
/** Rectángulos instanciados: un cuadro unidad y un atributo de 4 valores por copia. */
function quads(n, material) {
  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
  g.index = plane.index; g.setAttribute('position', plane.attributes.position);
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aBar', attr); g.instanceCount = n;
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false;
  return mesh;
}
const MIRROR = /* glsl */ `
uniform float uMirror, uFloorY;
vec4 place(vec2 q){ if (uMirror > 0.0) q.y = 2.0 * uFloorY - q.y; vY = q.y; return projectionMatrix * modelViewMatrix * vec4(q, 0.0, 1.0); }`;
// El reflejo solo se ve por debajo del suelo y se apaga al bajar
const FADE = 'float seen = uMirror > 0.0 ? uMirror * smoothstep(uFloorY - 0.4, uFloorY - 1.4, vY) * smoothstep(uFloorY - 15.0, uFloorY - 1.0, vY) : 1.0;';
const BAR_VERT = /* glsl */ `
attribute vec4 aBar; // ángulo, radio interior, radio exterior, color
uniform float uW, uSquare;
varying vec2 vP; varying vec2 vR; varying float vC; varying float vY;
${MIRROR}
void main(){
  vec2 d = vec2(sin(aBar.x), cos(aBar.x)), n = vec2(d.y, -d.x);
  vec2 r = uSquare > 0.0 ? vec2(aBar.z - uSquare, aBar.z + uSquare) : aBar.yz;
  float pad = uW * 0.5, a = mix(r.x - pad, r.y + pad, position.y + 0.5), x = position.x * (uSquare > 0.0 ? 2.0 * uSquare + uW : uW * 1.7);
  vP = vec2(x, a); vR = r; vC = aBar.w;
  gl_Position = place(d * a + n * x);
}`;
const BAR_FRAG = /* glsl */ `
${TONE}
uniform float uGlow, uOpacity, uShift, uMode, uW, uSquare, uMirror, uFloorY;
varying vec2 vP; varying vec2 vR; varying float vC; varying float vY;
void main(){
  ${FADE}
  float px = length(vec2(dFdx(vP.x), dFdy(vP.x)));
  vec3 col = tone(vC + uShift, uMode), c; float a;
  if (uSquare > 0.0) { // cuadrito
    vec2 e = abs(vP - vec2(0.0, 0.5 * (vR.x + vR.y))) - uSquare;
    a = smoothstep(px * 0.6, -px * 0.6, max(e.x, e.y)); c = mix(col, vec3(1.0), 0.55);
  } else { // tubo: contorno oscuro, color y brillo por el centro
    float r = uW * 0.5, d = length(vec2(vP.x, vP.y - clamp(vP.y, vR.x + r, max(vR.x + r, vR.y - r))));
    float body = smoothstep(r + px * 0.6, r - px * 0.6, d), edge = 0.55 * smoothstep(r * 1.55 + px, r, d), n = min(1.0, abs(vP.x) / r);
    a = max(body, edge);
    c = mix(col * (0.42 + 0.58 * sqrt(1.0 - n * n)), mix(col, vec3(1.0), 0.55), 0.5 * exp(-n * n * 7.0)) * body / max(a, 0.001);
  }
  a *= seen * uOpacity; if (a < 0.004) discard;
  gl_FragColor = vec4(c * uGlow * uPalIntensity, a);
}`;
const RING_VERT = /* glsl */ `
uniform float uR; varying vec2 vP; varying float vY;
${MIRROR}
void main(){ vP = position.xy * uR * 2.5; gl_Position = place(vP); }`;
const RING_FRAG = /* glsl */ `
${TONE}
uniform float uGlow, uOpacity, uShift, uMode, uR, uLow, uMirror, uFloorY;
varying vec2 vP; varying float vY;
void main(){
  ${FADE}
  float r = length(vP), px = length(vec2(dFdx(r), dFdy(r))), d = abs(r - uR), th = abs(r - uR * (1.02 + 0.035 * uLow));
  float body = smoothstep(0.145 + px * 0.6, 0.145 - px * 0.6, d), edge = 0.75 * smoothstep(0.27 + px, 0.17, d), line = smoothstep(0.03 + px, 0.03 - px * 0.5, th) * 0.8;
  float y = vP.y / uR, a = max(max(body, edge), line);
  vec3 col = tone(0.4133 + uShift, uMode), c = mix(col, vec3(1.0), 0.2 + 0.3 * y * y) * max(body, line) / max(a, 0.001);
  a *= seen * uOpacity; if (a < 0.004) discard;
  gl_FragColor = vec4(c * uGlow * uPalIntensity, a);
}`;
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

export function buildHalo(p, env) {
  const group = new THREE.Group(), NB = THREE.NormalBlending;
  const look = (extra = {}) => ({ uW: { value: (2 * Math.PI * R0 / (2 * SIDE)) * 0.74 }, uR: { value: R0 }, uSquare: { value: 0 }, uMirror: { value: 0 }, uFloorY: { value: 0 }, uLow: { value: 0 }, ...extra });
  const bar = (o) => quads(2 * SIDE, shaderMaterial({ vertex: BAR_VERT, fragment: BAR_FRAG, blending: NB, side: THREE.DoubleSide, uniforms: look(o) }));
  const ring = (o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shaderMaterial({ vertex: RING_VERT, fragment: RING_FRAG, blending: NB, side: THREE.DoubleSide, uniforms: look(o) })); m.frustumCulled = false; return m; };
  const sq = () => ({ uSquare: { value: 0.135 } }), mi = () => ({ uMirror: { value: 0.32 } });
  const mirror = [bar(mi()), bar({ ...sq(), ...mi() }), ring(mi())], bars = bar(), caps = bar(sq()), hoop = ring(); // se pintan en el orden en que se crean
  mirror[0].geometry.setAttribute('aBar', bars.geometry.attributes.aBar); mirror[1].geometry.setAttribute('aBar', caps.geometry.attributes.aBar);
  const sparks = quads(180, shaderMaterial({ vertex: SPARK_VERT, fragment: SPARK_FRAG, uniforms: look({ uFlow: { value: 0 }, uSize: { value: 1 }, uAmt: { value: 1 } }) }));
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 180; i++) sparks.geometry.attributes.aBar.array.set([i, rnd(i, 1), (rnd(i, 2) + rnd(i, 3) + rnd(i, 4)) / 3, rnd(i, 5)], i * 4);
  const all = [...mirror, bars, caps, hoop, sparks];
  group.add(...all);
  return {
    object: group,
    update(t, a, p, env) {
      const tan = Math.tan((env.fov * Math.PI) / 360), size = (p.scale ?? 1) * ringSize(env.aspect);
      const D = 12.5 / (tan * Math.min(1, env.aspect)) / size; // medio ancho (o medio alto) de la pantalla = 12,5
      const half = tan * D, cy = ringY(env.aspect) * half;
      group.position.set(0, cy, -D);
      group.rotation.set(p.tilt || 0, 0.3 * (p.orbit ?? 0.35) * Math.sin(t * 0.23), 0);
      // por encima de lo normal crecen a la mitad: con todo al máximo las barras llenaban el cuadro de golpe
      const calm = (v) => (v > 1 ? 1 + (v - 1) * 0.5 : v), react = calm(Math.min(1.5, p.react ?? 1)), at = env.spectrumAt || ((_, out) => { out.set(a.spectrum); return out; });
      const { level, peak } = haloLevels(at, t, { gain: react * (a.gain ?? 1), fall: 1 / Math.max(0.2, p.trail ?? 1), kick: a.kickPulse ?? a.beat ?? 0, ages: [a.kickAge0, a.kickAge1, a.kickAge2] });
      const H = 10.5 * calm(p.height ?? 1), B = bars.geometry.attributes.aBar, C = caps.geometry.attributes.aBar;
      for (let i = 0, n = 0; i < SIDE; i++) {
        const u = (i + 0.5) / SIDE, k = 0.03 + (1 - u) * 0.87, v = between(level, k), col = u < 0.12 ? 0.6666 : 0.6666 * Math.min(1, (u - 0.12) / 0.66);
        const out = 0.3 + H * v, inn = Math.min(R0 * 0.8, 0.25 + H * 0.42 * v), top = Math.max(out, 0.3 + H * Math.max(v, between(peak, k))) + 0.5;
        for (const s of [-1, 1]) { const g = s * u * Math.PI; B.array.set([g, R0 - inn, R0 + out, col], n); C.array.set([g, 0, R0 + top, col], n); n += 4; }
      }
      B.needsUpdate = C.needsUpdate = true;
      const floorY = (2 * mirrorAt(env.aspect) - 1) * half - cy;
      for (const m of all) {
        setCommon(m.material, p, { uGlow: Math.min(1.6, 0.35 + 0.6 * (p.glow ?? 1.1)), uTime: t, uFloorY: floorY, uLow: level[2], uEnergy: a.energySoft ?? a.energy ?? 0 });
      }
      for (const m of mirror) m.visible = !!env.stage;
      const core = p.core ?? 1, U = sparks.material.uniforms; sparks.visible = core > 0.01;
      U.uFlow.value = t * 0.55 * (p.speed ?? 1) + 0.5 * (a.travel || 0) * Math.min(1, react); U.uAmt.value = Math.min(1, core); U.uSize.value = 0.7 + 0.3 * core;
    },
  };
}

// ------------------------------------------------------------ escenario
const MAX_HEADS = 12;
const STAGE_FRAG = /* glsl */ `
${TONE}
uniform vec2 uRes; uniform float uFloor, uGlow, uOpacity, uShift, uMode, uTime, uBeamW, uLow; uniform vec4 uHead[${MAX_HEADS}]; uniform int uN;
varying vec2 vUv;
vec3 tint(float u){ return uMode > 5.5 ? vec3(0.95, 0.58, 0.2) : tone(u + uShift, uMode); } // «Hielo y oro»: focos dorados
float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
float hoop(vec2 p, vec2 r, float w){ float e = length(p / r), d = abs(e - 1.0) * e / max(1e-4, length(p / (r * r))); return smoothstep(w, w * 0.25, d); }
void main(){
  vec2 p = (vUv - vec2(0.5, uFloor)) * uRes; // en medidas del lado corto de la pantalla, con el suelo en 0
  bool low = p.y < 0.0; float y = abs(p.y), px = length(vec2(dFdx(p.x), dFdy(p.y))) * 0.7;
  vec3 red = tone(0.6666, uMode > 5.5 ? 0.0 : uMode), pale = mix(vec3(1.0), tone(0.0, uMode > 5.5 ? 0.0 : uMode), 0.5);
  float top = y / (uRes.y * (1.0 - uFloor));
  vec3 c = low ? vec3(0.022, 0.022, 0.034) + red * (0.006 + 0.05 * uLow) * smoothstep(0.0, 0.5, y) : mix(vec3(0.05, 0.05, 0.08) + red * (0.03 + 0.07 * uLow), vec3(0.022, 0.022, 0.038), smoothstep(0.0, 0.75, top));
  // El suelo refleja los focos: del revés, ondulado, más ancho y cada vez más apagado
  vec2 q = low ? vec2(p.x + 0.007 * sin(y * 95.0 + uTime * 2.0) + 0.004 * sin(y * 233.0 - uTime * 1.3), y * 1.5) : p;
  float fade = low ? 0.34 * exp(-y * 4.2) * (0.75 + 0.25 * sin(y * 160.0 + uTime * 1.7)) : 1.0, wide = low ? 1.6 : 1.0;
  vec3 light = vec3(0.0); float body = 0.0, rimL = 0.0;
  for (int i = 0; i < uN; i++) {
    vec4 h = uHead[i]; vec2 r = q - vec2(h.x, 0.055); float al = dot(r, h.yz), ac = dot(r, vec2(h.z, -h.y)), w = uBeamW * wide * (0.45 + 0.42 * max(al, 0.0)), z = ac / w, k = smoothstep(0.0, 0.03, al);
    vec3 b = tint(float(i) / float(uN) * 0.6666);
    light += h.w * (b * exp(-2.2 * z * z) * k * (0.16 + 0.44 * exp(-al * 2.2)) + mix(b, vec3(1.0), 0.4) * exp(-9.0 * z * z) * k * exp(-al * 3.6) * 0.32) * fade;
    if (!low && y < 0.16) { // cuerpo del foco y brillo de la lente
      vec2 g = p - vec2(h.x, 0.032), l = vec2(dot(g, vec2(h.z, -h.y)), dot(g, h.yz));
      float d = min(box(l, vec2(0.024, 0.027)), min(box(p - vec2(h.x, 0.005), vec2(0.037, 0.008)), box(vec2(abs(g.x) - 0.031, g.y + 0.004), vec2(0.0045, 0.026))));
      body = max(body, smoothstep(px, -px, d)); rimL = max(rimL, smoothstep(px, -px, box(l - vec2(0.0, 0.0225), vec2(0.024, 0.0045))));
      vec2 e = l - vec2(0.0, 0.03); light += h.w * mix(b, vec3(1.0), 0.45) * (exp(-dot(e * vec2(1.0, 1.7), e * vec2(1.0, 1.7)) * 2200.0) * 0.7);
    }
  }
  c = mix(c, vec3(0.03, 0.026, 0.04) + 0.05 * rimL, body) + light * uGlow * (0.75 + 0.5 * uLow); // los focos respiran con los graves
  // Aros de luz en el suelo y rayas al fondo
  vec2 e = p + vec2(0.0, 0.06 * uRes.y); float k = 0.55 + 0.45 * uLow, th = max(0.0032, px);
  c += uGlow * (red * (hoop(e, vec2(0.47 * uRes.x, 0.021 * uRes.y), th * 1.5) * 0.7 + hoop(e, vec2(0.47 * uRes.x, 0.021 * uRes.y), th * 6.0) * 0.08) * k + pale * hoop(e, vec2(0.6 * uRes.x, 0.032 * uRes.y), th) * 0.45);
  for (int i = 0; i < 4; i++) {
    float a = hash11(float(i) + 11.0), b = hash11(float(i) + 31.7), l = uRes.x * (0.18 + 0.3 * a), x = (fract(uTime * (0.05 + 0.07 * a) * (i == 1 || i == 3 ? 1.0 : -1.0) + b) - 0.5) * (uRes.x + 2.0 * l), h = i < 3 ? 0.008 + 0.02 * b : 0.55 + 0.3 * b;
    c += uGlow * (i == 1 || i == 3 ? red : pale) * smoothstep(0.5 * l, 0.0, abs(p.x - x)) * smoothstep(th * 1.2, th * 0.4, abs(p.y - h)) * (i < 3 ? 0.7 : 0.25) * (1.0 - body);
  }
  gl_FragColor = vec4(c * uPalIntensity, uOpacity);
}`;
// En el aire: cuadros translúcidos que derivan y trazos curvos de confeti. aBar = número, azar, azar, azar
const AIR_VERT = /* glsl */ `
attribute vec4 aBar; uniform vec2 uRes; uniform float uTime; varying vec2 vP; varying vec4 vK;
void main(){
  float i = aBar.x, a = aBar.y, b = aBar.z, c = aBar.w, arc = step(2.5, mod(i, 4.0)), dir = mod(i, 2.0) > 0.5 ? 1.0 : -1.0;
  vec2 o = fract(vec2(a + uTime * (0.006 + 0.012 * c) * dir, 1.0 - b + uTime * (0.008 + 0.014 * a))) * 2.0 - 1.0;
  float r = arc > 0.5 ? uTime * (0.5 + c) * (mod(i, 8.0) > 3.5 ? 1.0 : -1.0) + a * 6.0 : 0.12 * sin(uTime * 0.6 + i), s = arc > 0.5 ? 0.04 + 0.04 * b : 0.006 + 0.012 * c;
  vP = position.xy * 2.0; vK = vec4(arc, arc > 0.5 ? 0.5 + 0.4 * sin(uTime * 1.7 + i) : 0.12 + 0.3 * a, 0.8 + 0.7 * c, mod(i, 8.0) > 3.5 ? 1.0 : 0.0);
  vec2 q = mat2(cos(r), sin(r), -sin(r), cos(r)) * vP * s; gl_Position = vec4(o + q / uRes * 2.0, 0.0, 1.0);
}`;
const AIR_FRAG = /* glsl */ `
${TONE}
uniform float uMode, uOpacity; varying vec2 vP; varying vec4 vK;
void main(){
  float a = vK.y, m = uMode > 5.5 ? 0.0 : uMode; vec3 pale = mix(vec3(1.0), tone(0.0, m), 0.5);
  if (vK.x > 0.5) { float r = length(vP), g = atan(vP.y, vP.x), e = 0.06; a *= smoothstep(e, e * 0.3, abs(r - 0.9)) * smoothstep(vK.z, vK.z - 0.15, abs(g)); pale = vK.w > 0.5 ? pale : tone(0.6666, m); }
  if (a < 0.004) discard; gl_FragColor = vec4(pale, a * uOpacity);
}`;

export function stageScene(p) {
  const NB = THREE.NormalBlending, heads = Array.from({ length: MAX_HEADS }, () => new THREE.Vector4());
  const mat = shaderMaterial({
    blending: NB, uniforms: { uRes: { value: new THREE.Vector2(1, 1.78) }, uFloor: { value: 0.34 }, uBeamW: { value: 0.06 }, uLow: { value: 0 }, uHead: { value: heads }, uN: { value: 6 } },
    vertex: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragment: STAGE_FRAG,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); back.frustumCulled = false;
  const air = quads(18, shaderMaterial({ vertex: AIR_VERT, fragment: AIR_FRAG, blending: NB, uniforms: { uRes: mat.uniforms.uRes } }));
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 18; i++) air.geometry.attributes.aBar.array.set([i, rnd(i, 1), rnd(i, 2), rnd(i, 3)], i * 4);
  const group = new THREE.Group(); group.add(back, air);
  return {
    object: group,
    update(t, a, p, env) {
      const as = env.aspect || 0.5625, W = Math.max(1, as), u = mat.uniforms, react = Math.min(1.5, p.react ?? 1);
      u.uRes.value.set(W, W / as); u.uFloor.value = floorAt(as); u.uBeamW.value = 0.062 * Math.sqrt((p.thickness ?? 0.06) / 0.06); u.uLow.value = Math.min(1, (a.bassSoft ?? a.bass ?? 0) * react);
      const n = u.uN.value = Math.max(2, Math.min(MAX_HEADS, Math.round(((p.density ?? 28) * 6) / 28))), dir = p.direction === 'backward' ? -1 : 1, sp = p.speed ?? 1;
      const go = t * 0.55 * sp + 0.25 * (a.travel || 0) * react * Math.min(1, sp);
      for (let i = 0; i < n; i++) { // dos grupos, con un hueco en el centro
        const x = (i / (n - 1)) * 2 - 1, g = dir * (0.42 * Math.sin(go) + 0.1 * Math.sin(t * 0.9 * sp + i * 0.8)) + (p.rotation || 0);
        heads[i].set(W * (0.4 * x + (n > 3 ? 0.045 * Math.sign(x) : 0)), Math.sin(g), Math.cos(g), 0.8 + 0.2 * Math.sin(t * 1.3 + i * 2.1));
      }
      for (const m of [mat, air.material]) setCommon(m, p, { uTime: t, uGlow: 0.2 + 0.7 * (p.glow ?? 1.2) });
    },
  };
}
