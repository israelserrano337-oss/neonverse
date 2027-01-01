// «Fluido de partículas»: en cada compás estallan manchas de luz en espejo y miles de trazos se van con la corriente.
// El motor (engine/fluido.js) dibuja en el mismo WebGL que Three.js: no hay segundo lienzo ni copias de imagen.
// La imagen depende solo de t, así que la exportación repite lo que enseña la vista previa.
import * as THREE from 'three';
import { Fluido } from '../engine/fluido.js';
import { shaderMaterial } from '../engine/materials.js';
import { clamp } from '../core/util.js';

const BOTH = ['fluid', 'smoke'];
/** Controles propios (los demás estilos de partículas no los enseñan). */
export const FLUID_PARAMS = [
  { key: 'every', label: 'Golpes por ráfaga', only: BOTH, options: [1, 2, 4, 8, 16].map((v) => ({ value: v, label: v + ({ 2: ' (medio compás)', 4: ' (un compás)' }[v] || '') })), value: 2 },
  { key: 'mirror', label: 'Espejos', only: BOTH, options: [{ value: 4, label: 'Cuatro' }, { value: 2, label: 'Dos' }, { value: 1, label: 'Ninguno' }], value: 4 },
  { key: 'swirl', label: 'Remolinos', only: BOTH, min: 0, max: 2, step: 0.05, value: 1 },
  { key: 'trail', label: 'Duración de la luz', only: BOTH, min: 0.4, max: 2.5, step: 0.05, value: 1 },
  { key: 'variant', label: 'Variación', only: BOTH, min: 1, max: 50, step: 1, value: 1 },
];

const PREVIEW_STEPS = 40; // pasos de simulación por fotograma en la vista previa, para no bloquearla al saltar de sitio
const SMOKE_STEPS = 24; // el humo usa una tinta cuatro veces más fina
const RISE = 8; // pasos (1/60 s) que tarda en encenderse una ráfaga: sin destellos de un fotograma
const COLORS = ['ff0000', '00ff00', '0000ff', 'ff0000']; // el fluido lleva tres pesos; los colores de la paleta se ponen al final

// ---------------------------------------------------------------- simulaciones compartidas
// Dos capas iguales en el mismo instante (las dos caras de una transición, un clip cortado en dos) usan la misma
// simulación. Al soltarla queda libre un tiempo: cambiar un control o pasar al clip siguiente no empieza de cero.
const shared = new WeakMap(); // contexto WebGL -> { used: Map(firma -> sim), idle: [] }
function registry(gl) {
  let r = shared.get(gl);
  if (!r) {
    r = { used: new Map(), idle: [] };
    shared.set(gl, r);
    gl.canvas.addEventListener?.('webglcontextrestored', () => shared.delete(gl), { once: true }); // sus texturas ya no existen
  }
  return r;
}
function acquire(gl, sign) {
  const r = registry(gl);
  let s = r.used.get(sign);
  if (!s) {
    const i = r.idle.findIndex((x) => x.sign === sign);
    s = i >= 0 ? r.idle.splice(i, 1)[0] : r.idle.pop() || { f: new Fluido({ gl }) };
    if (s.sign !== sign) s.frame = ''; // viene de otros ajustes: lo último que dibujó no vale, aunque t no haya cambiado (en pausa)
    Object.assign(s, { sign, refs: 0, home: r });
    r.used.set(sign, s);
  }
  s.refs++;
  return s;
}
function release(s) {
  if (!s || --s.refs > 0) return;
  s.home.used.delete(s.sign);
  s.home.idle.push(s);
  while (s.home.idle.length > 2) s.home.idle.shift().f.liberar();
}

// ---------------------------------------------------------------- ráfagas
/** Ráfagas de la canción: una cada `every` golpes contados desde el primer compás, más fuertes cuanto más suena. */
export function burstPlan(music, every, react) {
  const force = (t) => {
    const l = music.level(t);
    return l <= 0.02 && react > 0 ? 0 : clamp(0.6 + (l - 0.6) * react, 0.15, 1); // en silencio no estalla nada
  };
  return Fluido.plan({ golpes: music.beats, cada: every, fuerza: force });
}
const plans = new WeakMap(); // música -> Map(ajustes -> plan)
function planFor(music, every, react) {
  let m = plans.get(music);
  if (!m) plans.set(music, (m = new Map()));
  const k = every + '|' + react;
  if (!m.has(k)) { if (m.size > 12) m.clear(); m.set(k, burstPlan(music, every, react)); }
  return m.get(k);
}

// ---------------------------------------------------------------- capa
const VERT = /* glsl */ `
uniform sampler2D tMean; varying vec2 vUv; varying vec3 vMean;
void main(){
  vUv = uv; vMean = vec3(0.0);
  for (int i = 0; i < 9; i++) vMean += texture2D(tMean, (vec2(float(i % 3), float(i / 3)) + 0.5) / 3.0).rgb / 9.0;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const COMMON = /* glsl */ `
uniform sampler2D tLight, tHalo; uniform float uAuto; uniform vec2 uFold, uPx; uniform float uGlow, uOpacity, uShift, uMode;
varying vec2 vUv; varying vec3 vMean;
vec3 vivid(float u){ vec3 c = layerColor(u + uShift, uMode); float m = max(c.r, max(c.g, c.b)); return pow(c / max(m, 1e-3), vec3(2.2)) * m; }
`;
const FRAG = COMMON + /* glsl */ `
void main(){
  vec2 q = mix(vUv, abs(vUv * 2.0 - 1.0), uFold); // espejos
  mat3 C = mat3(vivid(0.0), vivid(1.0 / 3.0), vivid(2.0 / 3.0));
  vec3 c = C * texture2D(tLight, q).rgb * 1.6, h = C * texture2D(tHalo, q).rgb * 0.24;
  c = (c + h / (1.0 + 1.5 * max(h.r, max(h.g, h.b)))) * uGlow * uPalIntensity;
  c -= 0.45 * min(c.r, min(c.g, c.b)); // color más vivo donde se mezclan los tres de la paleta
  // Exposición automática: cuando se enciende media pantalla a la vez, baja. Sin ella, cada ráfaga sería un destello
  c /= 1.0 + uAuto * luma(max(C * vMean, 0.0)) * uGlow * uPalIntensity;
  // Exposición que conserva el tono: lo fuerte se queda en color en vez de quemarse en blanco, y lo tenue no vela el fondo
  float m = max(c.r, max(c.g, c.b)), k = 1.3 * (1.0 - exp(-1.25 * m * m / (m + 0.07)));
  c *= k / max(m, 1e-4);
  // alfa premultiplicado: lo negro deja ver la foto y lo brillante la tapa, así el color no se lava encima
  gl_FragColor = vec4(c, min(1.0, k)) * uOpacity;
}`;
// Humo: la misma corriente, pero se ve la tinta que arrastra. El relieve sale de cómo cambia su densidad alrededor.
const FRAG_SMOKE = COMMON + /* glsl */ `
float dens(vec2 q){ vec3 c = texture2D(tLight, q).rgb; return log(1.0 + 3.0 * (c.r + c.g + c.b)); }
void main(){
  vec2 q = mix(vUv, abs(vUv * 2.0 - 1.0), uFold);
  mat3 C = mat3(vivid(0.0), vivid(1.0 / 3.0), vivid(2.0 / 3.0));
  vec3 w = texture2D(tLight, q).rgb, h = C * texture2D(tHalo, q).rgb;
  float d = w.r + w.g + w.b;
  vec2 g = vec2(dens(q + vec2(uPx.x, 0.0)) - dens(q - vec2(uPx.x, 0.0)), dens(q + vec2(0.0, uPx.y)) - dens(q - vec2(0.0, uPx.y)));
  vec3 n = normalize(vec3(-g * 3.4, 1.0));
  float side = max(0.0, dot(n, vec3(0.37, 0.56, 0.74))), rim = 1.0 - n.z;
  vec3 v = w * w * w / max(d * d, 1e-6); // manda el color que más hay: la mezcla de dos opuestos sería barro
  vec3 c = C * v / max(v.r + v.g + v.b, 1e-4);
  c -= 0.85 * min(c.r, min(c.g, c.b));
  d /= 1.0 + 0.06 * uAuto * (vMean.r + vMean.g + vMean.b); // exposición automática: sin ella, cada ráfaga sería un destello
  float k = 1.0 - exp(-0.55 * d * d / (d + 0.9)); // lo tenue desaparece: quedan huecos negros entre las volutas
  c *= k * (0.1 + 0.55 * side * side + 2.2 * rim) * 1.7 * uGlow * uPalIntensity;
  c += h * 0.05 * uGlow / (1.0 + uAuto * luma(C * vMean));
  gl_FragColor = vec4(c, min(1.0, k * 0.9)) * uOpacity; // el humo tapa un poco lo que tiene detrás
}`;

const layer = (smoke) => () => {
  const ext = () => { const x = new THREE.ExternalTexture(null); x.userData.shared = true; return x; };
  const light = ext(), halo = ext(), mean = ext();
  const mat = shaderMaterial({
    vertex: VERT, fragment: smoke ? FRAG_SMOKE : FRAG,
    uniforms: { tLight: { value: light }, tHalo: { value: halo }, tMean: { value: mean }, uAuto: { value: 10 }, uFold: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2() } },
  });
  Object.assign(mat, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  const group = new THREE.Group(); // en un grupo, como las fotos: así su orden cuenta y queda por encima de ellas
  group.add(mesh);
  let sim = null, failed = false;
  return {
    object: group,
    update(t, a, p, env) {
      mesh.visible = false;
      if (failed) return;
      const { engine } = env, r = engine.renderer, gl = r.getContext(), music = engine.music();
      const W = engine.size.w, H = engine.size.h, exact = env.quality.level === 'x';
      const react = (a.gain ?? 1) > 0 ? Math.round(clamp(p.react * Math.min(1.5, a.gain ?? 1), 0, 2) * 20) / 20 : 0;
      const count = clamp(20 * p.density * (env.quality.particles ?? 1), 1, 40);
      const flow = { espejo: p.mirror, fuerza: clamp(p.speed, 0.15, 2.5), rizos: p.swirl, rastro: p.trail, variacion: p.variant, subida: RISE };
      const draw = smoke
        ? { ...flow, num: clamp(3 * p.density, 1, 4), tam: clamp(p.size * 0.9, 0.3, 2.2), humo: clamp(p.spread, 0.3, 3) }
        : { ...flow, tam: clamp(p.spread, 0.3, 2.2), trazo: clamp(p.size, 0.2, 3), particulas: count };
      const sign = JSON.stringify([music.key, p.every, react, draw]);
      try {
        if (sim?.sign !== sign || sim.home !== shared.get(gl)) { const old = sim; sim = null; release(old); sim = acquire(gl, sign); }
        const frame = `${t}|${W}x${H}|${exact}`;
        if (sim.frame !== frame || sim.late) {
          sim.out = sim.f.dibujar({ W, H, t, plan: planFor(music, p.every, react), clave: music.key + '|' + p.every + '|' + react, paleta: COLORS, ...draw, limite: exact ? Infinity : smoke ? SMOKE_STEPS : PREVIEW_STEPS, capas: true });
          sim.frame = frame; sim.late = sim.f.atrasado;
          r.resetState(); // el motor del fluido deja WebGL a su manera: Three.js vuelve a empezar de cero
        }
      } catch (e) { failed = true; console.warn('Fluido de partículas:', e); r.resetState(); return; }
      if (sim.late) engine.pending = true; // aún no ha llegado a t (se acaba de saltar): que se dibuje otra vez
      light.sourceTexture = sim.out.luz; halo.sourceTexture = sim.out.halo; mean.sourceTexture = sim.out.media;
      const u = mat.uniforms, beat = Math.min(1, a.kickPulse || 0) * Math.min(1, p.react);
      u.uFold.value.fromArray(sim.out.uS);
      u.uPx.value.set((1 + sim.out.uS[0]) * 0.004 * Math.min(1, H / W), (1 + sim.out.uS[1]) * 0.004 * Math.min(1, W / H)); // relieve: a la misma distancia en cualquier tamaño
      u.uGlow.value = p.glow * (0.92 + 0.14 * beat);
      u.uOpacity.value = p.opacity; u.uShift.value = p.colorShift; u.uMode.value = p.colorMode;
      mesh.visible = true;
    },
    dispose() { release(sim); sim = null; },
  };
};
export const fluidLayer = layer(false), smokeLayer = layer(true);
