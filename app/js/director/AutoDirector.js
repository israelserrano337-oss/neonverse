// AUTO DIRECTOR AI — generación local por reglas creativas + análisis musical + semilla (determinista).
import { createRNG, hashInt, clamp, lerp, deepClone } from '../core/util.js';
import { TRACKS } from '../core/store.js';
import { PROFILE_BY_ID, PROFILES } from './profiles.js';
import { TUNNEL_BY_ID } from '../studios/tunnels.js';
import { MESH_BY_ID } from '../studios/meshes.js';

// Fluido, humo, metal y seda: cada cuántas escenas con partículas pueden ser el protagonista, según el perfil
const FLOW = {
  cyberpunk: { amount: 0.3, fluid: 2, smoke: 1, metal: 2, silk: 1 }, 'techno-underground': { amount: 0.35, fluid: 1, smoke: 2, metal: 1, silk: 1 }, 'hard-techno': { amount: 0.3, fluid: 2, smoke: 1, metal: 2, silk: 1 },
  industrial: { amount: 0.3, fluid: 1, smoke: 3, metal: 3, silk: 1 }, psytrance: { amount: 0.5, fluid: 3, smoke: 2, metal: 2, silk: 2 }, trance: { amount: 0.45, fluid: 2, smoke: 2, metal: 1, silk: 3 }, synthwave: { amount: 0.2, fluid: 1, smoke: 1, metal: 1, silk: 2 },
  'dark-energy': { amount: 0.45, fluid: 1, smoke: 3, metal: 1, silk: 2 }, 'electric-dreams': { amount: 0.45, fluid: 2, smoke: 2, metal: 2, silk: 3 }, 'neon-festival': { amount: 0.45, fluid: 3, smoke: 1, metal: 2, silk: 2 }, cosmic: { amount: 0.45, fluid: 2, smoke: 3, metal: 1, silk: 3 },
  apocalypse: { amount: 0.35, fluid: 1, smoke: 3, metal: 1, silk: 1 }, 'plasma-dimension': { amount: 0.5, fluid: 2, smoke: 3, metal: 2, silk: 2 }, 'holographic-world': { amount: 0.35, fluid: 2, smoke: 2, metal: 3, silk: 2 }, 'future-rave': { amount: 0.45, fluid: 3, smoke: 1, metal: 2, silk: 2 },
};
const isFlow = (c) => ['fluid', 'smoke', 'metal', 'silk'].includes(c.type);
const LIGHT_OVERLAYS = ['particles', 'lightlines', 'laser', 'rings', 'spiral'];
// Ecualizadores preferidos por perfil
const EQ_WEIGHTS = {
  cyberpunk: { matrix: 3, pulsar: 2, reactor: 1, vortex: 1 }, 'techno-underground': { reactor: 3, vortex: 2, matrix: 1 }, 'hard-techno': { vortex: 3, reactor: 2, pulsar: 2 },
  industrial: { reactor: 3, matrix: 2 }, psytrance: { vortex: 3, pulsar: 3 }, trance: { reactor: 3, pulsar: 2, vortex: 1 }, synthwave: { matrix: 3, vortex: 1 },
  'dark-energy': { reactor: 3, pulsar: 2 }, 'electric-dreams': { pulsar: 3, matrix: 1 }, 'neon-festival': { matrix: 2, pulsar: 2, vortex: 2 }, cosmic: { pulsar: 3, reactor: 2 },
  apocalypse: { vortex: 2, matrix: 2, reactor: 1 }, 'plasma-dimension': { pulsar: 2, vortex: 2 }, 'holographic-world': { matrix: 3, reactor: 2 }, 'future-rave': { vortex: 2, pulsar: 2, reactor: 2, matrix: 2 },
};
const SECTION_NAMES = { intro: 'Intro', verse: 'Estrofa', build: 'Subida', drop: 'Drop', break: 'Pausa', outro: 'Final' };
export { SECTION_NAMES };

/** Rejilla de compases y secciones en tiempo de línea de tiempo (0 = inicio del recorte). */
export function musicalGrid(analysis, trimStart, duration) {
  const bars = [];
  const db = analysis.d?.downbeat ?? 0;
  const startPos = Math.floor(analysis.beatPos(trimStart) - db);
  for (let k = Math.floor(startPos / 4) * 4 + db; ; k += 4) {
    const tt = analysis.beatTime(k) - trimStart;
    if (tt > duration - 0.05) break;
    if (tt >= -0.05) bars.push(Math.max(0, tt));
    if (bars.length > 4000) break;
  }
  if (!bars.length || bars[0] > 0.05) bars.unshift(0);
  const sections = analysis.sections
    .map((s) => ({ ...s, start: Math.max(0, s.start - trimStart), end: Math.min(duration, s.end - trimStart) }))
    .filter((s) => s.end - s.start > 0.2);
  if (!sections.length) sections.push({ start: 0, end: duration, type: 'verse', energy: 0.6 });
  sections[0].start = 0; sections[sections.length - 1].end = duration;
  const beatLen = 60 / (analysis.bpm || 120);
  return { bars, sections, beatLen };
}

function weightedPick(rng, weights, recent = [], penalty = 0.12) {
  const items = Object.entries(weights).map(([value, w]) => ({ value, weight: w * (recent.includes(value) ? penalty : 1) }));
  return rng.weighted(items);
}
function rangeOf(rng, r, scale = 1) { return clamp(lerp(r[0], r[1], rng.next()) * scale); }

/**
 * Genera la composición completa.
 * @param {object} o { project, analysis, duration, profileId, controls, seed, keepFrozen, onlySceneId }
 * @returns {{ tracks, scenes, summary }}
 */
export function generate(o) {
  const { project, analysis, duration } = o;
  const profile = PROFILE_BY_ID[o.profileId] || PROFILES[0];
  const C = o.controls;
  const seed = o.seed >>> 0;
  const trim = project.audio?.trimStart || 0;
  const { bars, sections, beatLen } = musicalGrid(analysis, trim, duration);
  const barLen = beatLen * 4;
  const photos = project.photos || [];
  const [arW, arH] = project.aspect === 'custom' ? [project.customSize?.w || 1080, project.customSize?.h || 1920] : String(project.aspect || '9:16').split(':').map(Number);
  const portraitOut = arW / arH < 0.9;
  const prevScenes = project.director?.scenes || [];
  const prevTracks = project.timeline.tracks;

  // ---- 1. Escenas alineadas a compases
  const baseBars = Math.round(lerp(1.5, 12, clamp(C.sceneDuration * 0.75 + (1 - C.sceneSpeed) * 0.25)));
  const snapPow = (n) => [1, 2, 4, 8, 16].reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), 4);
  const barIndex = (t) => { let i = 0; while (i + 1 < bars.length && bars[i + 1] <= t + 0.02) i++; return i; };
  const scenes = [];
  sections.forEach((sec, si) => {
    const factor = sec.type === 'drop' ? 0.5 : sec.type === 'break' || sec.type === 'intro' || sec.type === 'outro' ? 1.6 : 1;
    const per = Math.max(1, snapPow(baseBars * factor));
    let b0 = barIndex(sec.start);
    let start = sec.start;
    while (start < sec.end - 0.1) {
      const b1 = b0 + per;
      let end = b1 < bars.length ? bars[b1] : sec.end;
      if (end > sec.end - barLen * 0.75 || end <= start) end = sec.end;
      scenes.push({ start, end, section: sec.type, energy: sec.energy ?? 0.6, sectionIndex: si, firstOfSection: start === sec.start });
      start = end; b0 = b1;
    }
  });

  // ---- 2. Semillas por escena; escenas congeladas se conservan
  const rngRoot = createRNG(seed);
  const out = Object.fromEntries(TRACKS.map((t) => [t, []]));
  const outScenes = [];
  const recent = { tunnels: [], meshes: [], particles: [], photoFx: [], transitions: [], equalizers: [] };
  let photoCursor = Math.floor(rngRoot.next() * Math.max(1, photos.length));
  // golpes de batería reales (una vez por generación), en tiempo de línea de tiempo
  // Todos los golpes (separación corta) en tiempo de audio. El cambio «en cada golpe» se ancla a la rejilla de tiempos:
  // solo en un tiempo donde suena un golpe, y en el instante exacto de ese golpe. Antes se tomaban golpes con
  // separación mínima de ~0,42 s y el primero que llegaba: en un redoble (golpes cada 0,17 s) los cambios caían
  // a destiempo y dejaban huecos (vídeo del iPhone, últimos 10 s).
  const hitsAudio = analysis.drumHits && !analysis.synthetic ? analysis.drumHits({ mode: 'hits', minGap: 0.1 }).map((h) => h.t) : [];
  const onBeatHits = (s0, s1) => {
    const out = [], tol = Math.min(0.08, beatLen * 0.2);
    if (!hitsAudio.length || !analysis.beatPos) return out;
    let j = 0;
    for (let k = Math.ceil(analysis.beatPos(s0 + trim) - 1e-6); ; k++) {
      const bt = analysis.beatTime(k), tl = bt - trim;
      if (tl >= s1 || !Number.isFinite(bt)) break;
      if (tl <= s0) continue;
      while (j < hitsAudio.length && hitsAudio[j] < bt - tol) j++;
      let best = null; for (let q = j; q < hitsAudio.length && hitsAudio[q] <= bt + tol; q++) if (best === null || Math.abs(hitsAudio[q] - bt) < Math.abs(best - bt)) best = hitsAudio[q];
      if (best !== null && (!out.length || best - trim - out[out.length - 1] > beatLen * 0.5)) out.push(best - trim);
    }
    return out;
  };
  // Fluido, humo, metal y seda llevan su propio azar: las escenas donde no salen quedan como antes con la misma semilla.
  // Una escena (un drop si lo hay, si no la de más energía) lo lleva siempre, para que esté en todos los vídeos.
  const flow = FLOW[profile.id] || { amount: 0.35, fluid: 1, smoke: 1, metal: 1, silk: 1 };
  const flowRng = createRNG(hashInt(seed ^ 0x0f1d0));
  // Las ráfagas siguen lo que suena: en un trozo casi en silencio no se vería nada
  const loud = scenes.map((s) => { if (!analysis.level) return 1; let m = 0; for (let j = 1; j < 8; j++) m += analysis.level(trim + s.start + (s.end - s.start) * j / 8) / 7; return m; });
  const flowMin = 0.75 * Math.max(...loud);
  const flowBest = scenes.map((_, i) => i).filter((i) => scenes[i].end - scenes[i].start > 2 && loud[i] >= flowMin);
  const flowDrops = flowBest.filter((i) => scenes[i].section === 'drop');
  const flowStar = C.particles < 0.05 || !flowBest.length ? -1 : flowDrops.length ? flowRng.pick(flowDrops) : flowBest.reduce((a, b) => (scenes[b].energy > scenes[a].energy ? b : a));
  let flowLast = -9;
  const sceneSeeds = scenes.map((_, i) => hashInt(seed ^ hashInt(i * 2654435761)));

  scenes.forEach((sc, i) => {
    const old = prevScenes.find((s) => Math.abs(s.start - sc.start) < 0.05 && Math.abs(s.end - sc.end) < 0.05);
    let sceneSeed = sceneSeeds[i];
    let sceneId = `s${i}_${(sceneSeed >>> 0).toString(36)}`;
    const keepFrozen = o.keepFrozen && old?.frozen;
    const keepOther = o.onlySceneId && old && old.id !== o.onlySceneId;
    if (o.onlySceneId && old && old.id === o.onlySceneId) { sceneSeed = hashInt(sceneSeed ^ (o.regenNonce || 1)); sceneId = `s${i}_${(sceneSeed >>> 0).toString(36)}`; }
    if (keepFrozen || keepOther) {
      for (const t of TRACKS) for (const c of prevTracks[t]) if (c.sceneId === old.id) out[t].push(deepClone(c));
      outScenes.push({ ...old });
      for (const c of prevTracks.tunnels) if (c.sceneId === old.id) recent.tunnels.push(c.type);
      if ((prevTracks.particles || []).some((c) => c.sceneId === old.id && isFlow(c))) flowLast = i;
      return;
    }
    const rng = createRNG(sceneSeed);
    const e = clamp(sc.energy * 0.7 + (sc.section === 'drop' ? 0.3 : sc.section === 'build' ? 0.15 : 0));
    const len = sc.end - sc.start;
    const I = C.intensity;
    let k = 0;
    const cid = (tr) => `${sceneId}_${tr}${k++}`;
    const push = (track, type, start, dur, params) => out[track].push({ id: cid(track[0]), track, type, start: +start.toFixed(4), dur: +Math.max(0.1, dur).toFixed(4), params, sceneId });

    // Túnel principal
    const tType = weightedPick(rng, profile.tunnels, recent.tunnels.slice(-2));
    recent.tunnels.push(tType);
    const tDef = TUNNEL_BY_ID[tType];
    const speed = Math.min(2, profile.speed * lerp(0.55, 1.55, e) * lerp(0.75, 1.3, I));
    const tParams = {
      ...(tDef.defaults || {}),
      speed: +speed.toFixed(3),
      glow: +((tDef.defaults?.glow ?? 1.2) * Math.min(1.15, profile.glow) * lerp(0.7, 1.05, I)).toFixed(3),
      camera: +clamp(C.camera * profile.camera * 2 * rng.range(0.6, 1.2)).toFixed(3),
      rotation: +((rng.next() - 0.5) * 0.6 * (0.5 + C.camera)).toFixed(3),
      react: +lerp(0.4, 1.6, C.sensitivity).toFixed(3),
      density: Math.round((tDef.defaults?.density ?? 28) * lerp(0.7, 1.3, C.complexity)),
      direction: sc.section === 'break' && rng.chance(0.25) ? 'backward' : 'forward',
      colorMode: rng.chance(0.12) ? 4 : 0,
      colorShift: +rng.next().toFixed(3),
      perspective: Math.round(lerp(62, 92, e) + rng.range(-6, 6)),
    };
    push('tunnels', tType, sc.start, len, tParams);
    // Segundo túnel superpuesto
    if (rng.chance(profile.layering * C.complexity * (0.6 + e * 0.6))) {
      const pool = Object.fromEntries(LIGHT_OVERLAYS.filter((x) => x !== tType).map((x) => [x, 1]));
      const t2 = weightedPick(rng, pool);
      push('tunnels', t2, sc.start, len, { ...(TUNNEL_BY_ID[t2].defaults || {}), speed: +(speed * rng.range(0.8, 1.4)).toFixed(3), opacity: +rng.range(0.35, 0.65).toFixed(3), glow: 1.1, react: tParams.react, camera: tParams.camera, colorShift: +rng.next().toFixed(3), scale: +rng.range(0.6, 1.4).toFixed(3) });
    }
    // Ecualizador 3D (Reactor, Púlsar, Vórtice, Matriz): más probable en drops y subidas
    let hasEq = false;
    const eqAmt = C.equalizers ?? 0.4; // control «Ecualizadores 3D» (0 = nunca)
    const eqChance = eqAmt <= 0.001 ? 0 : Math.min(0.95, lerp(0.05, 0.9, eqAmt) * lerp(0.7, 1.15, C.complexity) * (sc.section === 'drop' ? 1.3 : sc.section === 'build' ? 1 : 0.55));
    if (rng.chance(eqChance)) {
      const eType = weightedPick(rng, EQ_WEIGHTS[profile.id] || { reactor: 1, pulsar: 1, vortex: 1, matrix: 1 }, recent.equalizers.slice(-1), 0.2);
      recent.equalizers.push(eType); hasEq = true;
      // el ecualizador es el protagonista de la escena: los túneles quedan de fondo
      for (const c of out.tunnels) if (c.sceneId === sceneId) { c.params.opacity = +((c.params.opacity ?? 0.9) * 0.55).toFixed(3); c.params.glow = +((c.params.glow ?? 1.2) * 0.8).toFixed(3); }
      rng.next(); // aquí se sorteaba «Hielo y oro»; se conserva la tirada para que cada semilla siga dando la misma composición
      push('equalizers', eType, sc.start, len, { react: +lerp(0.6, 1.4, C.sensitivity).toFixed(3), speed: +(profile.speed * lerp(0.7, 1.3, e)).toFixed(3), height: +lerp(0.7, 1.3, I).toFixed(3), orbit: +(0.2 + 0.5 * C.camera).toFixed(3), colorMode: 0, colorShift: +rng.next().toFixed(3), glow: +lerp(0.9, 1.2, I).toFixed(3) });
    }
    // Malla eléctrica
    if (rng.chance((hasEq ? 0.35 : 1) * profile.meshChance * lerp(0.4, 1.3, C.complexity) * (0.6 + 0.5 * e))) {
      const mType = weightedPick(rng, profile.meshes, recent.meshes.slice(-1));
      recent.meshes.push(mType);
      push('meshes', mType, sc.start, len, { ...(MESH_BY_ID[mType].defaults || {}), amplitude: +lerp(0.5, 1.4, e * I).toFixed(3), speed: +(profile.speed * lerp(0.6, 1.3, e)).toFixed(3), bassReact: +lerp(0.4, 1.6, C.sensitivity).toFixed(3), opacity: +rng.range(0.55, 0.9).toFixed(3), colorShift: +rng.next().toFixed(3), rotation: +((rng.next() - 0.5) * 0.4).toFixed(3) });
    }
    // Partículas
    if (rng.chance(0.25 + 0.7 * C.particles)) {
      const pType = weightedPick(rng, profile.particles, recent.particles.slice(-1));
      recent.particles.push(pType);
      push('particles', pType, sc.start, len, { density: +lerp(0.4, 1.6, C.particles).toFixed(3), speed: +(profile.speed * lerp(0.6, 1.3, e)).toFixed(3), react: tParams.react, glow: +(1.1 * profile.glow).toFixed(3), colorShift: +rng.next().toFixed(3) });
    }
    // Fluido de partículas, humo de neón, metal líquido o seda de neón, en lugar de las partículas de la escena (nunca en dos escenas seguidas)
    {
      const fr = createRNG(hashInt(sceneSeed ^ 0x5e0f)), mine = out.particles.find((c) => c.sceneId === sceneId);
      const roll = fr.chance(flow.amount), kind = weightedPick(fr, { fluid: flow.fluid, smoke: flow.smoke, metal: flow.metal, silk: flow.silk });
      if ((i === flowStar && !o.onlySceneId) || (mine && roll && C.particles >= 0.05 && !hasEq && i > flowLast + 1 && i !== flowStar - 1 && len > 2 && loud[i] >= 0.35)) {
        flowLast = i;
        if (mine) out.particles.splice(out.particles.indexOf(mine), 1);
        push('particles', kind, sc.start, len, {
          density: +lerp(0.7, 1.3, C.particles).toFixed(3), speed: +lerp(0.75, 1.25, e).toFixed(3), react: tParams.react, every: kind !== 'silk' && (sc.section === 'drop' || sc.section === 'build') ? 2 : 4,
          mirror: fr.chance(0.8) ? 4 : 2, swirl: +fr.range(0.8, 1.5).toFixed(2), variant: 1 + Math.floor(fr.next() * 50), colorMode: fr.chance(0.15) ? 4 : 0, colorShift: +fr.next().toFixed(3), glow: 1, opacity: 1,
        });
        // es el protagonista: túnel y malla quedan de fondo para que se lea
        for (const c of [...out.tunnels, ...out.meshes]) if (c.sceneId === sceneId) { c.params.opacity = +((c.params.opacity ?? 0.9) * 0.45).toFixed(3); c.params.glow = +((c.params.glow ?? 1.2) * 0.75).toFixed(3); }
      }
    }
    // Fotografías: reparto equitativo; en drops, enmarcadas en el túnel; en pausas, a pantalla completa
    // Con fotos en el proyecto, nunca más de ~8 s seguidos sin ninguna (en el vídeo del iPhone hubo 15 s solo con un túnel)
    const lastPhotoEnd = out.photos.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
    const photoGap = sc.end - lastPhotoEnd;
    if (photos.length && (rng.chance(lerp(0.15, 1, C.photoAmount) * (sc.section === 'drop' ? 0.85 : 1)) || (C.photoAmount > 0.05 && photoGap > 8))) {
      const beatsBase = sc.section === 'drop' ? 4 : 8;
      // golpes por foto (potencia de 2): más fotos y más rápido con «cantidad de fotografías» y «velocidad de escenas»
      const beatsPer = [1, 2, 4, 8, 16].reduce((a, b) => (Math.abs(b - beatsBase * lerp(1.6, 0.4, (C.sceneSpeed + C.photoAmount) / 2)) < Math.abs(a - beatsBase * lerp(1.6, 0.4, (C.sceneSpeed + C.photoAmount) / 2)) ? b : a), 4);
      let grid = [];
      // En drops y subidas con bastantes fotos: la foto cambia en cada golpe de batería (con impacto)
      let onHits = false;
      if ((sc.section === 'drop' || sc.section === 'build') && C.photoAmount >= 0.45 && hitsAudio.length) {
        const hs = onBeatHits(sc.start + 0.15, sc.end - 0.15);
        if (hs.length >= 2) { grid = [sc.start, ...hs]; onHits = true; }
      }
      if (!onHits) {
        for (let k = Math.round(analysis.beatPos(sc.start + trim)); grid.length < 64; k += beatsPer) { const tt = analysis.beatTime(k) - trim; if (tt >= sc.end - 0.1) break; if (tt >= sc.start - 0.02) grid.push(Math.max(sc.start, tt)); }
        if (!grid.length || grid[0] > sc.start + 0.05) grid.unshift(sc.start);
      }
      const hitPool = profile.photoFx.glitch || profile.photoFx.rgbsplit ? ['punch', 'rgb', 'glitch', 'punch', 'shake'] : ['punch', 'punch', 'shake', 'rgb'];
      const count = grid.length;
      // aspecto común a toda la escena (para que el fundido cruzado sea entre fotos iguales)
      const framedRoll = sc.section === 'drop' || sc.section === 'build' ? rng.chance(0.65) : rng.chance(0.25);
      // Con ecualizador, la foto siempre enmarcada (y delante): a pantalla completa, sus barras pasaban por la cara
      // y subían el brillo de toda la imagen en cada bombo (vídeo del iPhone, 31-37 s)
      const framed = hasEq || framedRoll;
      // Sin marco: de fondo (el 3D brilla encima) casi siempre. La mezcla aditiva lava la foto sobre el neón y a
      // pantalla completa delante tapa todo el 3D: esta solo en intro y pausas.
      const calm = sc.section === 'break' || sc.section === 'intro' || sc.section === 'outro';
      // a pantalla completa delante taparía el ecualizador entero: con ecualizador, nunca
      const blend = framed ? 'front' : rng.weighted([{ value: 'back', weight: 3 }, { value: 'screen', weight: 0.4 }, { value: 'front', weight: calm && !hasEq ? 2 : 0 }]);
      const frame = framed ? rng.pick(profile.masks.filter((m) => m !== 'none').concat(['circle'])) : 'none';
      // Fotos horizontales en vídeo vertical: a pantalla completa solo se vería un tercio. Van en una forma
      // (círculo, hexágono o rombo), que conserva bastante más de la imagen.
      const shapes = profile.masks.filter((m) => m === 'circle' || m === 'hexagon' || m === 'diamond');
      const shapeFrame = frame === 'circle' || frame === 'hexagon' || frame === 'diamond' ? frame : rng.pick(shapes.length ? shapes : ['circle', 'hexagon']);
      for (let j = 0; j < count; j++) {
        const segEnd = j + 1 < count ? grid[j + 1] : sc.end, seg = segEnd - grid[j];
        const ov = j + 1 < count ? (onHits ? Math.min(0.15, seg * 0.45) : Math.min(0.35, Math.max(0.1, seg * 0.3))) : 0;
        const pd = seg;
        const ph = photos[photoCursor % photos.length]; photoCursor++;
        const wide = portraitOut && ph.w && ph.h && ph.w / ph.h > 1.15;
        // con cambios en cada golpe: solo efectos de movimiento (los de luz cambiarían el brillo en cada golpe)
        const fx = onHits ? rng.pick(['cinezoom', 'parallax', 'zoom3d', 'camera']) : weightedPick(rng, profile.photoFx, recent.photoFx.slice(-2), 0.3);
        recent.photoFx.push(fx);
        const lead = onHits && j > 0 ? Math.min(0.1, (grid[j] - grid[j - 1]) * 0.3) : 0; // fundido de ~0,15 s centrado en el golpe: sin escalones de brillo a 30 FPS
        push('photos', 'photo', grid[j] - lead, seg + ov + lead, {
          photoId: ph.id, effect: fx, effectAmount: +Math.min(fx === 'distortion' ? 0.35 : 1, rng.range(0.4, 0.85)).toFixed(3), // la distorsión fuerte deja las caras irreconocibles
          motion: rng.pick(['in', 'out', 'left', 'right', 'orbit', 'drift']), motionAmount: +rng.range(0.3, 0.8).toFixed(3),
          parallax: +rng.range(0.1, 0.6).toFixed(3), depth: +rng.range(0, 0.6).toFixed(3), react: +lerp(0.3, 1.2, C.sensitivity).toFixed(3),
          hitFx: onHits && j > 0 ? hitPool[j % hitPool.length] : 'none', hitAmount: 0.75, matchLuma: true, hitDelay: +lead.toFixed(4),
          fadeIn: +(j === 0 ? Math.min(0.9, Math.max(0.25, pd * 0.28), pd * 0.6) : onHits ? Math.min(0.15, (grid[j] - grid[j - 1]) * 0.45) : Math.min(0.35, Math.max(0.1, (grid[j] - grid[j - 1]) * 0.3))).toFixed(3), fadeOut: +(j + 1 < count ? (blend === 'screen' ? ov : 0) : Math.max(Math.min(0.9, pd * 0.28), Math.min(0.45, pd * 0.5))).toFixed(3), // mezcla aditiva: fundido simétrico (si no, se sumarían)
          // De fondo, la foto va algo más tenue para que el neón se lea encima (si no, las caras se queman);
          // bajo un ecualizador, más aún: su halo y el resplandor tapaban la cara con una banda blanca.
          level: !(wide && !framed) && blend !== 'front' ? (hasEq ? 0.62 : 0.8) : hasEq ? 0.85 : 1,
          blend: wide && !framed ? 'front' : blend, frame: wide && (!framed || frame === 'rounded' || frame === 'soft' || frame === 'neonframe') ? shapeFrame : frame,
        });
      }
    }
    // Foto a pantalla completa de fondo: los túneles se dibujan encima (mezcla aditiva) y sus líneas cruzaban la cara.
    // Más tenues y menos brillo, como con el ecualizador (vídeo del iPhone, 48-60 s).
    if (out.photos.some((c) => c.sceneId === sceneId && c.params.blend === 'back' && (!c.params.frame || c.params.frame === 'none'))) {
      for (const c of out.tunnels) if (c.sceneId === sceneId) { c.params.opacity = +((c.params.opacity ?? 0.9) * 0.7).toFixed(3); c.params.glow = +((c.params.glow ?? 1.2) * 0.85).toFixed(3); }
    }
    // Sobre fotos o ecualizador: más transparente, para no tapar las caras ni las barras. El metal taparía igual: ahí sale humo
    if (hasEq || out.photos.some((c) => c.sceneId === sceneId)) for (const c of out.particles) if (c.sceneId === sceneId && isFlow(c)) { c.params.opacity = 0.6; if (c.type === 'metal') c.type = 'smoke'; }
    // Túnel disperso (líneas, láser, partículas) sin nada más: la pantalla queda casi negra. Se añade una capa de partículas.
    const alone = !['equalizers', 'meshes', 'particles', 'photos'].some((tr) => out[tr].some((c) => c.sceneId === sceneId)) && out.tunnels.filter((c) => c.sceneId === sceneId).length < 2;
    if (alone && ['lightlines', 'laser', 'particles'].includes(tType)) {
      const pType = weightedPick(rng, profile.particles, recent.particles.slice(-1)); recent.particles.push(pType);
      push('particles', pType, sc.start, len, { density: +lerp(0.8, 1.6, C.particles).toFixed(3), speed: +(profile.speed * lerp(0.6, 1.3, e)).toFixed(3), react: tParams.react, glow: +(1.1 * profile.glow).toFixed(3), colorShift: +rng.next().toFixed(3) });
    }
    // Ecualizador con fotos en la misma escena: menos resplandor, para que no se coma la foto
    if (hasEq && out.photos.some((c) => c.sceneId === sceneId)) for (const c of out.equalizers) if (c.sceneId === sceneId) { c.params.glow = +(c.params.glow * 0.72).toFixed(3); c.params.core = 0.55; } // el halo del núcleo es lo que formaba la banda blanca
    // Fundido cruzado: si la foto que entra no tapa del todo (partículas, desintegración, holograma, mezcla aditiva),
    // la anterior debe desvanecerse a la vez; si no, desaparecería de golpe por debajo.
    const scenePhotos = out.photos.filter((c) => c.sceneId === sceneId).sort((x, y) => x.start - y.start);
    // Una foto «tapa» a la anterior solo si ocupa toda la pantalla, es opaca y va en la misma capa.
    // Con marco (es más pequeña) o en otra capa, la anterior seguía al 100 % y desaparecía de golpe al acabar.
    const covers = (c) => (!c.frame || c.frame === 'none') && c.blend !== 'screen' && !['particles', 'disintegrate', 'hologram'].includes(c.effect);
    for (let j = 0; j + 1 < scenePhotos.length; j++) {
      const nx = scenePhotos[j + 1].params, pv = scenePhotos[j].params;
      if (!covers(nx) || !covers(pv) || nx.blend !== pv.blend) {
        // misma ventana que el fundido de entrada: las dos curvas son smoothstep, así que las opacidades suman 1
        // (antes la saliente acababa 0,1 s más tarde y a mitad del cambio las dos estaban casi al 90 %: destello)
        const cur = scenePhotos[j];
        cur.params.fadeOut = nx.fadeIn;
        cur.dur = +(scenePhotos[j + 1].start + nx.fadeIn - cur.start).toFixed(4);
      }
    }
    outScenes.push({ id: sceneId, start: sc.start, end: sc.end, seed: sceneSeed, frozen: false, section: sc.section, energy: +e.toFixed(3) });
  });

  // ---- 3. Iluminación y filtros por sección
  const rngS = createRNG(hashInt(seed ^ 0x51ec));
  sections.forEach((sec, si) => {
    const pal = profile.palettes[(si + Math.floor(rngS.next() * 2)) % profile.palettes.length];
    out.lighting.push({ id: `L${si}_${seed.toString(36)}`, track: 'lighting', type: 'light', start: sec.start, dur: sec.end - sec.start, params: { palette: pal, brightness: +lerp(0.82, 1.02, C.intensity).toFixed(3), bloom: +(sec.type === 'drop' ? lerp(0.9, 1.2, C.intensity) : lerp(0.7, 1, C.intensity)).toFixed(3), saturation: 1, hueShift: 0, pulse: +lerp(0.1, 0.55, C.sensitivity).toFixed(3) } });
    const fEntries = Object.entries(profile.filters);
    const [fid, fr] = fEntries[si % fEntries.length];
    out.effects.push({ id: `F${si}_${seed.toString(36)}`, track: 'effects', type: 'filter', start: sec.start, dur: sec.end - sec.start, params: { filter: fid, amount: +rangeOf(rngS, fr, lerp(0.6, 1.2, C.intensity)).toFixed(3), sync: 'continuous', rate: 1 } });
  });

  // ---- 4. Efectos en las partes intensas (seguros: campanas por golpe/compás)
  const rngE = createRNG(hashInt(seed ^ 0xeffec7));
  outScenes.forEach((s) => {
    if (s.energy < 0.6 || C.aggression < 0.05) return;
    if (!rngE.chance(lerp(0.2, 0.95, C.aggression) * s.energy)) return;
    const fx = weightedPick(rngE, profile.effects);
    out.effects.push({ id: `E_${s.id}`, track: 'effects', type: fx, start: s.start, dur: s.end - s.start, params: { amount: +lerp(0.15, 0.7, C.aggression).toFixed(3), sync: fx === 'scanlines' || fx === 'chromatic' || fx === 'noise' ? 'continuous' : rngE.chance(0.7) ? 'beat' : 'bar', rate: 1 }, sceneId: s.id });
  });

  // ---- 5. Transiciones en los límites de escena
  const rngT = createRNG(hashInt(seed ^ 0x7a115));
  const safeCuts = project.director?.safeCuts !== false;
  for (let i = 1; i < outScenes.length; i++) {
    const s = outScenes[i], prev = outScenes[i - 1];
    const sectionChange = s.section !== prev.section;
    const p = C.transitionFreq * (sectionChange ? 1 : 0.55);
    if (!rngT.chance(p)) {
      // Corte suave: fundido breve en lugar de un corte seco (evita saltos bruscos de brillo)
      // 2 golpes (0,5-0,8 s): con 1 golpe (0,36 s a 165 BPM) el fundido entre dos escenas muy distintas daba saltos de brillo
      if (safeCuts) { const d = Math.min(0.8, Math.max(0.5, beatLen * 2)); out.transitions.push({ id: `T${i}_${s.id}_cut`, track: 'transitions', type: 'fade', start: +Math.max(0, s.start - d / 2).toFixed(4), dur: +d.toFixed(4), params: { speed: 1, direction: 0, intensity: 0.5, color: 'c0' } }); }
      continue;
    }
    const high = s.energy > 0.62 || prev.energy > 0.7;
    const pool = high ? profile.transitions.high : profile.transitions.low;
    const type = weightedPick(rngT, pool, recent.transitions.slice(-1), 0.35);
    recent.transitions.push(type);
    const fast = ['glitch', 'digital', 'rgb'].includes(type);
    // Mínimos: más cortas, el cambio de una escena oscura a una clara (o al revés) saltaba de brillo de un fotograma a otro
    let dur = type === 'flash' ? Math.max(0.8, beatLen * 2) : fast ? Math.max(0.3, beatLen * rngT.pick([0.5, 1])) : Math.max(0.9, beatLen * (high ? 2 : rngT.pick([2, 4])) * lerp(1.2, 0.7, C.sceneSpeed));
    dur = Math.min(dur, (s.end - s.start) * 0.5, (prev.end - prev.start) * 0.5);
    if (dur < 0.15) continue;
    const start = fast ? s.start - dur * 0.5 : s.start - dur * 0.5;
    out.transitions.push({ id: `T${i}_${s.id}`, track: 'transitions', type, start: +Math.max(0, start).toFixed(4), dur: +dur.toFixed(4), params: { speed: fast ? 1.4 : 1, direction: Math.round(rngT.range(0, 360)), intensity: +lerp(0.45, 0.95, C.aggression * 0.5 + C.intensity * 0.5).toFixed(3), color: rngT.pick(['c0', 'c1', 'c2', 'white']) } });
  }

  const summary = {
    profile: profile.name, scenes: outScenes.length, sections: sections.length,
    clips: TRACKS.reduce((n, t) => n + out[t].length, 0),
    tunnelTypes: new Set(out.tunnels.map((c) => c.type)).size,
  };
  return { tracks: out, scenes: outScenes, summary };
}

/** «Aleatorio inteligente»: perfil y controles al azar dentro de rangos que funcionan. */
export function smartRandom(seed) {
  const r = createRNG(seed);
  const profile = r.pick(PROFILES).id;
  const controls = {
    intensity: +r.range(0.55, 0.95).toFixed(2), sceneSpeed: +r.range(0.35, 0.85).toFixed(2), transitionFreq: +r.range(0.4, 0.9).toFixed(2),
    aggression: +r.range(0.2, 0.75).toFixed(2), photoAmount: +r.range(0.4, 0.9).toFixed(2), sceneDuration: +r.range(0.3, 0.7).toFixed(2),
    camera: +r.range(0.3, 0.8).toFixed(2), particles: +r.range(0.3, 0.85).toFixed(2), complexity: +r.range(0.4, 0.9).toFixed(2), sensitivity: +r.range(0.5, 0.9).toFixed(2), equalizers: +r.range(0.2, 0.7).toFixed(2),
  };
  return { profile, controls };
}
