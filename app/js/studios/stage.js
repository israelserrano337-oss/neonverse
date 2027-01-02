// Escenario con focos (fondo). Va bien con el aro de barras (ring.js), que se refleja entonces en el suelo.
// Todo es función de t y de los golpes de la canción: los focos cambian de postura en cada pulso.
import * as THREE from 'three';
import { shaderMaterial, setCommon } from '../engine/materials.js';
import { clamp } from '../core/util.js';
import { RING_BANDS, ringAt } from '../audio/ring-track.js';

export const R0 = 7.5; // radio del aro: la pantalla mide 12,5 de medio ancho
/** 1 en vertical (9:16) y 0 en cuadrado y apaisado, donde todo va más centrado y pequeño para que quepa. */
const tall = (aspect) => clamp((1 / (aspect || 0.5625) - 1) / 0.777);
/** Alto del suelo y del espejo del reflejo, medidos desde abajo (0 a 1). */
export const floorAt = (aspect) => 0.2 + 0.14 * tall(aspect);
/** Tamaño y altura del aro en el cuadro (1 = medio ancho o alto), para colocar lo que va dentro. */
export const ringSize = (aspect) => 0.7 + 0.3 * tall(aspect);
export const ringY = (aspect) => 0.05 + 0.19 * tall(aspect);
/** Ajustes de una foto para que quede dentro del aro. */
export const photoInRing = (aspect) => ({ frame: 'circle', frameScale: +(R0 / 12.5 * ringSize(aspect)).toFixed(2), scale: 1, offsetX: 0, offsetY: +ringY(aspect).toFixed(2), rotate: 0 });
export const mirrorAt = (aspect) => 0.16 + 0.1 * tall(aspect);

// El degradado de la paleta no gira con el tiempo en estas piezas: cada zona conserva su color
export const TONE = /* glsl */ `vec3 tone(float u, float mode){ return mode < 0.5 ? palRaw(min(u, 0.6666)) : layerColor(u, mode); }`;
/** Rectángulos instanciados: un cuadro unidad y un atributo de 4 valores por copia. */
export function quads(n, material) {
  const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
  g.index = plane.index; g.setAttribute('position', plane.attributes.position);
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aBar', attr); g.instanceCount = n;
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false;
  return mesh;
}
// ------------------------------------------------------------ escenario
const MAX_HEADS = 14, only = ['stage'];
export const STAGE_PARAMS = [
  { key: 'rig', label: 'Movimiento de los focos', options: [{ value: 'auto', label: 'Automático (cambia con la canción)' }, { value: 'sweep', label: 'Barrido' }, { value: 'fan', label: 'Abanico' }, { value: 'cross', label: 'Cruce' }, { value: 'wave', label: 'Ola' }, { value: 'chase', label: 'Persecución' }, { value: 'hit', label: 'Golpe de bombo' }, { value: 'bars', label: 'Ecualizador de luz' }, { value: 'spot', label: 'Todos al aro' }], value: 'auto', only },
  { key: 'lights', label: 'Color de los focos', options: [{ value: 'auto', label: 'Automático (cambia con la canción)' }, { value: 'gold', label: 'Dorado' }, { value: 'white', label: 'Blanco' }, { value: 'palette', label: 'Los tres colores' }, { value: 'swap', label: 'Dos colores que se alternan al pulso' }, { value: 'bar', label: 'Un color por compás' }], value: 'auto', only },
  { key: 'floor', label: 'Luces del suelo', options: [{ value: 'auto', label: 'Automático (cambia con la canción)' }, { value: 'rings', label: 'Aros de luz' }, { value: 'waves', label: 'Ondas con el bombo' }, { value: 'tiles', label: 'Pista LED' }, { value: 'none', label: 'Solo el reflejo' }], value: 'auto', only },
  { key: 'top', label: 'Focos también arriba', type: 'toggle', value: true, only },
  { key: 'haze', label: 'Humo en los haces', min: 0, max: 1, step: 0.01, value: 0.55, only },
];
// Lo que comparten las dos pasadas del escenario
const STAGE_HEAD = /* glsl */ `
${TONE}
uniform vec2 uRes; uniform float uFloor, uGlow, uOpacity, uShift, uMode, uTime, uBeamW, uLow, uKick, uHaze, uStep; uniform vec4 uHead[${MAX_HEADS}], uTint[${MAX_HEADS}], uFloorFx; uniform vec3 uAge; uniform vec2 uRing; uniform int uN;
varying vec2 vUv;
float M(){ return uMode > 5.5 ? 0.0 : uMode; }
vec3 tint(vec4 k){ return mix(mix(tone(k.x + uShift, M()), vec3(0.95, 0.58, 0.2), k.y), vec3(1.0, 0.97, 0.93), k.z); } // paleta, dorado o blanco`;
// Haces y humo: son difusos, así que se pintan en una imagen pequeña y el escenario la extiende. Es lo que más cuesta: un bucle por foco
// en cada píxel. A tamaño completo solo queda lo nítido (focos, aros, baldosas).
const BEAM_FRAG = /* glsl */ `
${STAGE_HEAD}
void main(){
  vec2 p = (vUv - vec2(0.5, uFloor)) * uRes; bool low = p.y < 0.0; float y = abs(p.y), roof = uRes.y * (1.0 - uFloor);
  // El suelo refleja los focos: del revés, ondulado, más ancho y cada vez más apagado
  vec2 q = low ? vec2(p.x + 0.007 * sin(y * 95.0 + uTime * 2.0) + 0.004 * sin(y * 233.0 - uTime * 1.3), y * 1.5) : p;
  float fade = low ? 0.42 * exp(-y * 3.8) * (0.75 + 0.25 * sin(y * 160.0 + uTime * 1.7)) : 1.0, wide = low ? 1.6 : 1.0;
  vec3 light = vec3(0.0), air = vec3(0.0);
  for (int i = 0; i < uN; i++) {
    vec4 h = uHead[i]; // uTint.w = 1: cuelga del techo y mira hacia abajo
    vec2 r = (uTint[i].w > 0.5 ? vec2(q.x, roof - q.y) : q) - vec2(h.x, 0.055); float al = dot(r, h.yz); if (al <= 0.0) continue;
    float z = dot(r, vec2(h.z, -h.y)) / (uBeamW * wide * (0.45 + 0.42 * al)); if (abs(z) > 1.7) continue; // la mayoría de los haces no tocan este punto
    float k = smoothstep(0.0, 0.03, al) * h.w * fade; vec3 b = tint(uTint[i]);
    air += b * (exp(-2.2 * z * z) * k * (0.16 + 0.44 * exp(-al * 2.2))); light += mix(b, vec3(1.0), 0.4) * (exp(-9.0 * z * z) * k * exp(-al * 3.6) * 0.34);
  }
  if (air.r + air.g + air.b > 0.002) { // el humo solo se calcula dentro de los haces
    float haze = mix(1.0, 0.35 + 1.3 * (0.65 * vnoise(q * vec2(5.0, 3.0) + vec2(uTime * 0.16, -uTime * 0.1)) + 0.35 * vnoise(q * 13.0 - vec2(uTime * 0.22, uTime * 0.13))), uHaze);
    light += air * haze;
  }
  gl_FragColor = vec4(light, 1.0);
}`;
const STAGE_FRAG = /* glsl */ `
${STAGE_HEAD}
uniform sampler2D uLight;
float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
float hoop(vec2 p, vec2 r, float w){ float e = length(p / r), d = abs(e - 1.0) * e / max(1e-4, length(p / (r * r))); return smoothstep(w, w * 0.25, d); }
void main(){
  vec2 p = (vUv - vec2(0.5, uFloor)) * uRes; // en medidas del lado corto de la pantalla, con el suelo en 0
  bool low = p.y < 0.0; float y = abs(p.y), px = length(vec2(dFdx(p.x), dFdy(p.y))) * 0.7, roof = uRes.y * (1.0 - uFloor);
  vec3 red = tone(0.6666, M()), mid = tone(0.3333, M()), cold = tone(0.0, M()), pale = mix(vec3(1.0), cold, 0.5);
  float top = y / roof;
  vec3 c = low ? vec3(0.022, 0.022, 0.034) + red * (0.006 + 0.05 * uLow) * smoothstep(0.0, 0.5, y) : mix(vec3(0.05, 0.05, 0.08) + red * (0.03 + 0.07 * uLow), vec3(0.022, 0.022, 0.038), smoothstep(0.0, 0.75, top));
  // Contraluz detrás del aro, que late con el bombo
  if (!low) { float r = length(p - vec2(0.0, uRing.x)) / uRing.y; c += uGlow * mid * (0.035 + 0.1 * uKick) * exp(-max(0.0, r - 0.9) * 2.6); }
  vec3 light = texture2D(uLight, vUv).rgb; float body = 0.0, rimL = 0.0;
  if (!low && min(y, roof - y) < 0.16) for (int i = 0; i < uN; i++) { // cuerpo de los focos y brillo de la lente, solo junto al suelo y al techo
    vec4 h = uHead[i]; vec2 s = uTint[i].w > 0.5 ? vec2(p.x, roof - p.y) : p; if (s.y > 0.16 || abs(s.x - h.x) > 0.3) continue;
    vec2 g = s - vec2(h.x, 0.032), l = vec2(dot(g, vec2(h.z, -h.y)), dot(g, h.yz));
    float d = min(box(l, vec2(0.024, 0.027)), min(box(s - vec2(h.x, 0.005), vec2(0.037, 0.008)), box(vec2(abs(g.x) - 0.031, g.y + 0.004), vec2(0.0045, 0.026))));
    body = max(body, smoothstep(px, -px, d)); rimL = max(rimL, smoothstep(px, -px, box(l - vec2(0.0, 0.0225), vec2(0.024, 0.0045))));
    vec2 e = l - vec2(0.0, 0.03); light += h.w * mix(tint(uTint[i]), vec3(1.0), 0.45) * (exp(-dot(e * vec2(1.0, 1.7), e * vec2(1.0, 1.7)) * 2200.0) * 0.8 + 0.12 * exp(-length(e) * 24.0));
  }
  c = mix(c, vec3(0.03, 0.026, 0.04) + 0.05 * rimL, body) + light * uGlow * (0.8 + 0.35 * uLow); // los focos respiran con los graves
  float th = max(0.0032, px);
  // Suelo en perspectiva: g son medidas del suelo de verdad, con el centro debajo del aro
  if (low) {
    float d = y + 0.05, far = smoothstep(0.03, 0.16, y); vec2 g = vec2(p.x / d, 1.0 / d - 5.2); float s = length(g), fs = fwidth(s);
    c += uGlow * mix(red, mid, 0.35) * (0.05 + 0.16 * uKick) * exp(-s * 0.55) * smoothstep(0.0, 0.05, y); // charco de luz bajo el aro
    if (uFloorFx.y > 0.003) for (int i = 0; i < 3; i++) { // ondas que nacen en cada bombo
      float t = uAge[i] / 1.15; if (t < 1.0) { float R = 0.5 + 7.5 * t, e = abs(s - R), w = 0.05 + 0.1 * t; c += uGlow * uFloorFx.y * mix(pale, red, min(1.0, t * 1.6)) * (1.0 - t) * smoothstep(0.0, 0.05, t) * (0.95 * smoothstep(w + fs, w * 0.3, e) + 0.2 * exp(-e * 2.5) * step(s, R)) * smoothstep(0.0, 0.03, y); }
    }
    if (uFloorFx.z > 0.003) { // pista LED: baldosas que cambian al pulso en anillos desde el centro
      vec2 u = g * 4.0, id = floor(u), f = abs(fract(u) - 0.5), fw = fwidth(u); float line = smoothstep(0.47, 0.47 - max(0.02, 1.2 * max(fw.x, fw.y)), max(f.x, f.y));
      float n0 = floor(uStep), ring = length((id + 0.5) / 4.0), k = smoothstep(0.0, 0.3, fract(uStep)), h0 = hash21(id + 7.3 * (n0 - 1.0)), h1 = hash21(id + 7.3 * n0);
      float a0 = smoothstep(0.35, 0.95, h0 * 0.75 + 0.35 * cos(ring * 1.7 - (n0 - 1.0) * 1.57)), a1 = smoothstep(0.35, 0.95, h1 * 0.75 + 0.35 * cos(ring * 1.7 - n0 * 1.57)), on = mix(a0, a1, k) * (0.6 + 0.4 * uLow) + 0.05;
      vec3 b = mix(tone(0.3333 * floor(h0 * 2.99), M()), tone(0.3333 * floor(h1 * 2.99), M()), k);
      c += uGlow * uFloorFx.z * b * on * line * far * 0.5 * exp(-s * 0.1);
    }
  }
  vec2 e = p + vec2(0.0, 0.06 * uRes.y); float k = (0.55 + 0.45 * uLow) * uFloorFx.x; // aros de luz
  if (abs(e.y) < 0.05 * uRes.y + 0.02 && uFloorFx.x > 0.003) c += uGlow * (red * (hoop(e, vec2(0.47 * uRes.x, 0.021 * uRes.y), th * 1.5) * 0.7 + hoop(e, vec2(0.47 * uRes.x, 0.021 * uRes.y), th * 6.0) * 0.08) * k + pale * hoop(e, vec2(0.6 * uRes.x, 0.032 * uRes.y), th) * 0.45 * uFloorFx.x);
  if (y < 0.05 || (!low && y > 0.53 && y < 0.87)) for (int i = 0; i < 4; i++) { // rayas de luz al fondo
    float a = hash11(float(i) + 11.0), b = hash11(float(i) + 31.7), l = uRes.x * (0.18 + 0.3 * a), x = (fract(uTime * (0.05 + 0.07 * a) * (i == 1 || i == 3 ? 1.0 : -1.0) + b) - 0.5) * (uRes.x + 2.0 * l), h = i < 3 ? 0.008 + 0.02 * b : 0.55 + 0.3 * b;
    c += uGlow * (i == 1 || i == 3 ? red : pale) * smoothstep(0.5 * l, 0.0, abs(p.x - x)) * smoothstep(th * 1.2, th * 0.4, abs(p.y - h)) * (i < 3 ? 0.7 : 0.25) * (1.0 - body);
  }
  gl_FragColor = vec4(c * uPalIntensity, uOpacity);
}`;

const mod = (a, n) => ((a % n) + n) % n, smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Posturas que usa el modo automático según la fuerza de la frase: tranquila, media y fuerte. */
const SHOWS = [['sweep', 'spot', 'bars'], ['wave', 'fan', 'bars', 'sweep'], ['cross', 'chase', 'fan', 'hit', 'wave']];
const FLOORS = ['rings', 'waves', 'tiles'], LIGHTS = ['gold', 'palette', 'swap', 'bar'];
/** Lo elegido para una frase de 4 compases: cambia en cada frase y nunca repite la anterior. */
export const showFor = (n, force = 1) => { const l = SHOWS[clamp(force, 0, 2)]; return { rig: l[mod(n, l.length)], floor: force === 2 ? (mod(n, 2) ? 'waves' : 'tiles') : FLOORS[mod(n + force, 2)], lights: LIGHTS[mod(n, LIGHTS.length)] }; };
/**
 * Postura del foco i de n: [inclinación, potencia]. Los focos salen disparados en cada pulso y se frenan al llegar; ninguna postura
 * enciende todo a la vez.
 * @param {{pos:number, t:number, kick:number, kickIndex:number, band:(k:number)=>number, aim:number}} c  pos: pulsos desde el primer compás
 */
export function headPose(rig, i, n, c) {
  const x = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, at = c.pos + 0.08, b = Math.floor(at), f = at - b, go = 1 - (1 - Math.min(1, f / 0.6)) ** 2.6, step = (fn) => fn(b - 1) + (fn(b) - fn(b - 1)) * go, sway = 0.05 * Math.sin(c.t * 0.9 + i * 1.7);
  switch (rig) {
    case 'fan': return [x * step((k) => (mod(k, 2) ? 0.95 : 0.12)) + sway, 0.62 + 0.45 * c.kick + 0.15 * Math.cos(Math.PI * (b + i))];
    case 'cross': return [-x * step((k) => [0.2, 0.75, 1.05, 0.75][mod(k, 4)]) + sway, 0.6 + 0.45 * (mod(b + (i % 2), 2) ? 1 - 0.55 * smooth(f * 2.5) : 0.35)];
    case 'wave': return [0.55 * Math.sin(step((k) => (k * Math.PI) / 4) + i * 0.95) + 0.3 * x, 0.55 + 0.5 * (0.5 + 0.5 * Math.sin(step((k) => (k * Math.PI) / 2) + i * 1.3))];
    case 'chase': { const two = c.pos * 2, dir = mod(Math.floor(b / 4), 2) ? n - 1 - i : i, age = mod(two - dir, n); return [0.34 * x + 0.16 * Math.sin(step((k) => (k * Math.PI) / 2)) + sway, 0.2 + 1.15 * Math.min(1, mod(age + 0.18, n) / 0.18) * Math.exp(-Math.min(age, n - 0.18) * 0.85)]; }
    case 'hit': { const mine = mod(i + (c.kickIndex || 0), 2) === 0; return [x * (0.25 + 0.55 * c.kick) + sway, mine ? 0.45 + 0.75 * c.kick : 0.5 - 0.3 * c.kick]; }
    case 'bars': return [0.1 * x + 0.5 * sway, 0.16 + 1.2 * c.band(1 - Math.abs(x))]; // graves en el centro
    case 'spot': return [c.aim + 0.07 * Math.sin(c.t * 1.1 + i * 2), 0.55 + 0.4 * c.kick * (mod(i + b, 2) ? 1 : 0.4)];
    default: return [0.5 * Math.sin((c.pos * Math.PI) / 8 + 0.9 * x) + 0.12 * Math.sin(c.t * 0.9 + i * 0.8), 0.62 + 0.3 * Math.cos((c.pos * Math.PI) / 2 - i * 1.1)];
  }
}
/** Color de un foco: [sitio en la paleta, dorado, blanco]. */
export function headTint(lights, i, n, c, own) {
  const b = Math.floor(c.pos), bar = Math.floor(c.pos / 4), k = smooth((c.pos - b) / 0.35);
  if (lights === 'gold') return own ? [0, 0, 0] : [0, 1, 0];
  if (lights === 'white') return [0, 0, 1];
  if (lights === 'swap') { const on = mod(i + b, 2), w = on ? k : 1 - k; return [0.6666 * w, 0, 0.12]; }
  if (lights === 'bar') { const u = (m) => mod(m, 3) / 3, w = smooth((c.pos - bar * 4) / 1); return [w < 1 && u(bar) === 0 ? 0.6666 + 0.3333 * w : u(bar - 1) + (u(bar) - u(bar - 1)) * w, 0, 0]; }
  return [(mod(i, 3) / 3) * 0.9999, 0, 0];
}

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

const FULL_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Tamaño de la pasada de los haces: la mitad del cuadro, sin bajar de 240 ni pasar de 400 en el lado corto. */
export const beamSize = (w, h) => { const s = Math.min(w, h), k = Math.min(1, Math.min(400, Math.max(240, s / 2)) / s); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };

export function stageScene(p) {
  const NB = THREE.NormalBlending, vec = () => Array.from({ length: MAX_HEADS }, () => new THREE.Vector4()), heads = vec(), tints = vec();
  const mat = shaderMaterial({
    blending: NB, uniforms: { uRes: { value: new THREE.Vector2(1, 1.78) }, uFloor: { value: 0.34 }, uBeamW: { value: 0.06 }, uLow: { value: 0 }, uKick: { value: 0 }, uHaze: { value: 0.5 }, uStep: { value: 0 }, uHead: { value: heads }, uTint: { value: tints }, uFloorFx: { value: new THREE.Vector4(1, 0, 0, 0) }, uAge: { value: new THREE.Vector3(9, 9, 9) }, uRing: { value: new THREE.Vector2(0.6, 0.3) }, uN: { value: 6 }, uLight: { value: null } },
    vertex: FULL_VERT, fragment: STAGE_FRAG,
  });
  // Pasada pequeña de los haces: mismos datos que el escenario (también sus colores propios)
  const beams = shaderMaterial({ blending: THREE.NoBlending, vertex: FULL_VERT, fragment: BEAM_FRAG }), cam = new THREE.Camera(), soft = new THREE.Scene(), softQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), beams);
  beams.uniforms = mat.uniforms; softQuad.frustumCulled = false; soft.add(softQuad); let light = null;
  const drawBeams = (engine) => {
    const q = engine.renderer, [w, h] = beamSize(engine.size.w, engine.size.h);
    if (!light) light = new THREE.WebGLRenderTarget(w, h, { type: engine.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    else if (light.width !== w || light.height !== h) light.setSize(w, h);
    mat.uniforms.uLight.value = light.texture; q.setRenderTarget(light); q.render(soft, cam);
  };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); back.frustumCulled = false;
  const air = quads(18, shaderMaterial({ vertex: AIR_VERT, fragment: AIR_FRAG, blending: NB, uniforms: { uRes: mat.uniforms.uRes } }));
  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 18; i++) air.geometry.attributes.aBar.array.set([i, rnd(i, 1), rnd(i, 2), rnd(i, 3)], i * 4);
  const group = new THREE.Group(), level = new Float32Array(RING_BANDS); group.add(back, air);
  return {
    object: group,
    update(t, a, p, env) {
      const as = env.aspect || 0.5625, W = Math.max(1, as), HH = W / as, u = mat.uniforms, react = Math.min(1.5, p.react ?? 1), r1 = Math.min(1, react), dir = p.direction === 'backward' ? -1 : 1, sp = p.speed ?? 1;
      const floorY = floorAt(as), roof = HH * (1 - floorY), kick = Math.min(1, a.kickPulse || 0) * r1, ringC = (0.5 + 0.5 * ringY(as) - floorY) * HH; // centro del aro sobre el suelo
      u.uRes.value.set(W, HH); u.uFloor.value = floorY; u.uBeamW.value = 0.062 * Math.sqrt((p.thickness ?? 0.06) / 0.06); u.uLow.value = Math.min(1, (a.bassSoft ?? a.bass ?? 0) * react);
      u.uKick.value = kick; u.uHaze.value = p.haze ?? 0.55; u.uRing.value.set(ringC, (R0 / 25) * ringSize(as) * Math.min(W, HH)); u.uAge.value.set(...[0, 1, 2].map((k) => (r1 > 0.05 ? a['kickAge' + k] ?? 9 : 9)));
      // La velocidad va en mitades y dobles, para que los focos sigan yendo al pulso
      const mul = sp < 0.05 ? 0 : 2 ** Math.round(Math.log2(Math.max(0.25, sp))), pos = (a.barPos ?? 0) * 4 * mul, n0 = a.phrase ?? 0, w = smooth(((a.barPos ?? 0) * 4 - n0 * 16) / 1.2);
      if (a.ring) ringAt(a.ring, a.ringTime, { fall: 0.6 }, level);
      const now = showFor(n0, a.force ?? 1), before = showFor(n0 - 1, a.forcePrev ?? 1), pick = (k) => (p[k] && p[k] !== 'auto' ? [p[k], p[k]] : [before[k], now[k]]);
      const [rA, rB] = pick('rig'), [lA, lB] = pick('lights'), [fA, fB] = pick('floor');
      const nF = Math.max(2, Math.min(8, Math.round(((p.density ?? 28) * 6) / 28))), nT = p.top === false ? 0 : Math.max(2, Math.min(MAX_HEADS - nF, Math.round(nF * 0.7))), n = (u.uN.value = nF + nT);
      const c = { pos, t: t * Math.max(0.2, sp), kick, kickIndex: a.kickIndex ?? 0, aim: 0, band: (k) => Math.min(1, level[Math.round(clamp(1 - k, 0.02, 0.98) * (RING_BANDS - 1))]) * r1 };
      for (let i = 0; i < n; i++) { // dos grupos, con un hueco en el centro
        const up = i >= nF, m = up ? nT : nF, j = up ? i - nF : i, x = m > 1 ? (j / (m - 1)) * 2 - 1 : 0, hx = W * ((up ? 0.43 : 0.4) * x + (m > 3 && !up ? 0.045 * Math.sign(x) : 0));
        c.aim = Math.atan2(-hx, (up ? roof - ringC : ringC) - 0.055);
        const A = headPose(rA, j, m, c), B = headPose(rB, j, m, c), g = dir * (A[0] + (B[0] - A[0]) * w) * (0.25 + 0.75 * r1) + (p.rotation || 0), pw = A[1] + (B[1] - A[1]) * w;
        heads[i].set(hx, Math.sin(g), Math.cos(g), (up ? 0.6 : 1) * (0.8 + (pw - 0.8) * r1));
        const tA = headTint(lA, j, m, c, !!p.own), tB = headTint(lB, j, m, c, !!p.own);
        tints[i].set(w < 0.5 ? tA[0] : tB[0], tA[1] + (tB[1] - tA[1]) * w, tA[2] + (tB[2] - tA[2]) * w, up ? 1 : 0);
      }
      const fx = (k) => (fA === k ? 1 - w : 0) + (fB === k ? w : 0);
      u.uFloorFx.value.set(Math.max(0.35 * (fx('waves') + fx('tiles')), fx('rings')), fx('waves'), fx('tiles'), 0); u.uStep.value = pos;
      for (const m of [mat, air.material]) setCommon(m, p, { uTime: t, uGlow: 0.2 + 0.7 * Math.min(2.2, p.glow ?? 1.2) });
      if (env.engine?.renderer) drawBeams(env.engine);
    },
    dispose() { light?.dispose(); light = null; beams.dispose(); softQuad.geometry.dispose(); },
  };
}
