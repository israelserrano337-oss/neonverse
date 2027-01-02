// NEONVERSE AI 2.0 — arranque y coordinación de módulos.
import { Store, newProject, normalizeProject, TRACKS } from './core/store.js';
import { APP_VERSION } from './version.js';
import { MediaStore } from './core/media.js';
import { uid, debounce, clamp, formatTime, deepClone, schemaDefaults } from './core/util.js';
import { Player } from './audio/player.js';
import { decodeAudio, analyzeBuffer, audioContext, staleAudio } from './audio/loader.js';
import { longLimits, isLong, probeDuration, extractSegment, encodeWav, isIOSDevice } from './audio/segment.js';
import { CrashGuard, OPS } from './core/crashguard.js';
import { SyntheticAnalysis, BAND_NAMES } from './audio/analysis.js';
import { Engine } from './engine/Engine.js';
import { evaluate, studioComposition, addClip, removeClip, splitClip, duplicateClip, getClip } from './timeline/model.js';
import { TimelineView } from './timeline/TimelineView.js';
import { Exporter } from './export/Exporter.js';
import { isIOS } from './export/mobile.js';
import { buildSlideshow } from './timeline/slideshow.js';
import { setPhotoProvider, has3D } from './timeline/model.js';
import { buildEvents, clipsAt, stateAt, setModeAt, addNudge, modeAt, BS_MODES, movesToSmart } from './beatsync/BeatSync.js';
import { generate, smartRandom } from './director/AutoDirector.js';
import { TUNNELS } from './studios/tunnels.js';
import { MESHES } from './studios/meshes.js';
import { PARTICLES } from './studios/particles.js';
import { watchViewport } from './ui/viewport.js';
import { EQUALIZERS } from './studios/equalizers.js';
import { PHOTO_SETTINGS, PHOTO_CLIP_PARAMS } from './studios/photos.js';
import { TRANSITION_PARAMS } from './studios/transitions.js';
import { EFFECT_PARAMS, LIGHTING_PARAMS } from './studios/effects.js';
import { isDirectorFilter } from './studios/palettes.js';
import { toast, modal, el, icon } from './ui/controls.js';
import { SECTIONS } from './ui/sections.js';

const QUALITY = {
  performance: { level: 'p', previewMax: 640, fps: 30, particles: 0.4, segments: 0.5, bloomScale: 0.25, maxPhoto: 1024 },
  balanced: { level: 'b', previewMax: 960, fps: 30, particles: 0.7, segments: 0.75, bloomScale: 0.25, maxPhoto: 2048 },
  quality: { level: 'q', previewMax: 1920, fps: 60, particles: 1, segments: 1, bloomScale: 0.25, maxPhoto: 2048 },
  export: { level: 'x', particles: 1, segments: 1, bloomScale: 0.25, maxPhoto: 4096 },
};
const PREFS_KEY = 'neonverse-prefs';
/** h:mm:ss para mezclas largas, m:ss para el resto. */
const formatLong = (x) => { x = Math.max(0, Math.floor(x)); const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), sec = x % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(sec).padStart(2, '0'); };

class App {
  constructor() {
    this.prefs = Object.assign({ startup: 'ask', quality: null, previewScale: 1, fpsCap: 0, particleMul: 1, maxPhoto: 0, followPlayhead: true, autosave: true, hud: true }, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'));
    this.store = new Store(newProject());
    this.media = new MediaStore();
    this.player = new Player();
    this.exporter = new Exporter(this);
    this.analysis = new SyntheticAnalysis(30);
    this.audioBuffer = null;
    this.view = { mode: 'timeline', studio: null };
    this.section = 'home';
    this.exporting = false;
    this.studioClock = performance.now();
    this._views = {};
    this._a = [{}, {}, {}];
    this.actions = this.makeActions();
    this.photoLoads = new Map();
  }

  // ---------------------------------------------------------------- arranque
  async init() {
    const msg = (t) => { document.getElementById('boot-msg').textContent = t; };
    // Versión a la vista (carga y barra superior): así se sabe con qué versión se hizo cada vídeo
    for (const id of ['boot-ver', 'app-ver']) { const v = document.getElementById(id); if (v) v.textContent = 'v' + APP_VERSION; }
    document.title = `NEONVERSE AI 2.0 · v${APP_VERSION}`;
    msg('Creando motor gráfico…');
    this.canvas = document.getElementById('view');
    try { this.engine = new Engine(this.canvas); }
    catch (e) { msg('WebGL 2 no está disponible en este equipo/navegador.'); throw e; }
    // historial del espectro para los ecualizadores (mismo desfase y recorte que el resto del audio)
    this.engine.spectrumAt = (tt, out) => this.analysis.spectrumAt((this.store.project.audio?.trimStart || 0) + tt - (this.store.project.sync.offsetMs || 0) / 1000, out);
    this.engine.music = () => this.musicMap();
    const info = this.engine.info();
    this.gpu = info;
    if (!this.prefs.quality) this.prefs.quality = /intel|hd graphics|uhd|mali|adreno|apple|swiftshader|llvmpipe/i.test(info.renderer) ? 'balanced' : 'quality';
    this.mobileDevice = isIOS() || /android/i.test(navigator.userAgent);
    if (/iphone|ipad|android/i.test(navigator.userAgent)) this.prefs.quality = this.prefs.quality === 'quality' ? 'balanced' : this.prefs.quality;
    this.timeline = new TimelineView(document.getElementById('tl-canvas'), this);
    setPhotoProvider((project, t) => this.bsClips(project, t));
    this.buildNav();
    this.bindUI();
    this.setupMobile();
    CrashGuard.install((m) => toast('Se evitó un error: ' + m, true, 5000));
    this.crash = new URLSearchParams(location.search).get('selftest') ? null : CrashGuard.takeCrash();
    if (this.crash) { this.safeMode = true; this._prevQuality = this.prefs.quality; this.prefs.quality = 'performance'; this._safeQ = true; const qs = document.getElementById('quality-select'); if (qs) qs.value = 'performance'; try { this.resizePreview(true); } catch {} }
    this.engine.onRestore = () => { toast('Gráficos recuperados'); this.reloadPhotoTextures().catch(() => {}); this.requestRender(); };
    msg('Recuperando el último proyecto…');
    await this.restoreAutosave({ ask: !new URLSearchParams(location.search).get('selftest') });
    this.store.on('change', (kind) => this.onChange(kind));
    this.store.on('select', () => { this.timeline.dirty = true; if (this.section === 'timeline') this.renderSection(); });
    this.store.on('history', () => this.updateHistoryButtons());
    this.player.on('state', () => this.updateTransport());
    this.player.on('ended', () => this.updateTransport());
    this.syncHeader();
    this.go(this.store.project.timeline.tracks.tunnels.length ? 'timeline' : 'home');
    document.getElementById('boot').style.opacity = '0';
    setTimeout(() => document.getElementById('boot').remove(), 500);
    document.getElementById('app').classList.remove('hidden');
    this.resizePreview(true);
    new ResizeObserver(() => this.resizePreview()).observe(document.getElementById('stage'));
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    window.neon = this; // acceso para pruebas automáticas
  }

  /** iPhone / móvil: audio que ignora el interruptor de silencio, almacenamiento persistente, uso sin conexión. */
  setupMobile() {
    this.phone = window.matchMedia('(max-width: 860px)').matches;
    watchViewport();
    this.setupHud();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    try { navigator.storage?.persist?.(); } catch {}
    if (this.phone) document.getElementById('timeline-dock').classList.add('collapsed');
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Sin modo sin conexión', e));
    // al volver a la app tras bloquear el iPhone, el contexto de audio puede quedar suspendido
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (isIOSDevice()) staleAudio(); } else if (this.player.playing) { if (this.player.route === 'web') audioContext().resume?.(); else this.player.play(this.player.time); }
    });
    // antes de que el botón tocado haga lo suyo: si el sonido puede estar mudo, se estrena (solo vale dentro de un toque)
    document.addEventListener('click', () => this.player.wake(), true);
    if (this.prefs.audioRoute === 'element') this.player.route = 'element';
  }

  /** Etiquetas sobre la vista previa: tocar la imagen las quita o las devuelve, y se recuerda. */
  setupHud() {
    const hud = document.getElementById('hud');
    const apply = () => hud.classList.toggle('off', !this.prefs.hud);
    document.getElementById('stage-frame').addEventListener('click', () => {
      this.prefs.hud = !this.prefs.hud;
      if (!this.prefs.hud && !this.prefs.hudTip) { this.prefs.hudTip = true; toast('Etiquetas ocultas. Toca la imagen para volver a verlas.'); }
      this.savePrefs(); apply();
    });
    apply();
  }
  /** Aviso de trabajo en curso sobre la vista previa ('' = terminado). Se ve aunque las etiquetas estén ocultas. */
  hudNotice(text) {
    const s = document.getElementById('hud-section');
    s.textContent = text; s.classList.toggle('busy', !!text);
  }

  // ---------------------------------------------------------------- calidad
  qualityFor(mode = this.prefs.quality) {
    const q = { ...QUALITY[mode] || QUALITY.balanced };
    if (mode !== 'export') {
      q.particles *= this.prefs.particleMul;
      // Móvil: la vista previa mide ≤ 960 px de alto; 1280 px de foto basta y ocupa 2,5 veces menos memoria
      if (this.mobileDevice && mode !== 'performance') q.maxPhoto = Math.min(q.maxPhoto, 1280);
      if (this.prefs.maxPhoto) q.maxPhoto = this.prefs.maxPhoto;
      q.level += `${this.prefs.particleMul}`;
    }
    return q;
  }
  setQuality(mode) {
    this.prefs.quality = mode; this._safeQ = false; this.dynScale = 1; this.savePrefs();
    this.engine.disposeAll(); this.resizePreview(true);
    this.reloadPhotoTextures();
    document.getElementById('quality-select').value = mode;
  }
  savePrefs() { const pr = { ...this.prefs }; if (this._safeQ && pr.quality === 'performance') pr.quality = this._prevQuality; localStorage.setItem(PREFS_KEY, JSON.stringify(pr)); } // el modo seguro no se guarda

  frameAspect() {
    const p = this.store.project;
    if (p.aspect === 'custom') return (p.customSize?.w || 1080) / (p.customSize?.h || 1920);
    const [a, b] = p.aspect.split(':').map(Number);
    return a / b;
  }
  resizePreview(force = false) {
    if (this.exporting) return;
    const stage = document.getElementById('stage');
    const frame = document.getElementById('stage-frame');
    const W = stage.clientWidth - 20, H = stage.clientHeight - 20;
    if (W < 10 || H < 10) return;
    const ar = this.frameAspect();
    let w = W, h = W / ar;
    if (h > H) { h = H; w = H * ar; }
    frame.style.width = `${Math.floor(w)}px`; frame.style.height = `${Math.floor(h)}px`;
    const q = this.qualityFor();
    const dpr = Math.min(2, window.devicePixelRatio || 1) * this.prefs.previewScale;
    let rh;
    if (ar > 1) rh = Math.min(Math.round(h * dpr), Math.round(q.previewMax / ar));
    else rh = Math.min(Math.round(h * dpr), q.previewMax);
    rh = Math.max(2, Math.round(rh * (this.dynScale || 1))); // resolución dinámica (adaptResolution)
    const rw = Math.max(2, Math.round(rh * ar));
    if (force || this.pw !== rw || this.ph !== rh) { this.pw = rw; this.ph = rh; this.engine.setCanvasSize(rw, rh); this.canvas.style.width = '100%'; this.canvas.style.height = '100%'; }
    this.timeline.dirty = true;
  }

  // ---------------------------------------------------------------- audio para los módulos
  /** Devuelve audioFor(módulo): niveles del instante con la sincronía por módulo aplicada. */
  audioFor(t) {
    const p = this.store.project, sync = p.sync, a = this.analysis;
    const tA = (p.audio?.trimStart || 0) + t - (sync.offsetMs || 0) / 1000;
    const base = a.at(tA, this._a[0]);
    const sm = clamp(sync.smoothing ?? 0.5);
    if (sm > 0.01) {
      const b1 = a.at(tA - 0.03, this._a[1]), b2 = a.at(tA - 0.06, this._a[2]);
      for (const k of [...BAND_NAMES, 'energy', 'beat']) base[k] = base[k] * (1 - 0.5 * sm) + (b1[k] * 0.3 + b2[k] * 0.2) * sm;
    }
    const views = this._views;
    return (module) => {
      const m = sync.modules[module] || { enabled: true, bass: 1, mid: 1, treble: 1, beat: 1 };
      const v = views[module] || (views[module] = {});
      Object.assign(v, base);
      const g = (sync.global ?? 1) * (m.enabled ? 1 : 0);
      v.bass = Math.min(1.5, base.bass * m.bass * g);
      v.lowMid = Math.min(1.5, base.lowMid * m.mid * g);
      v.mid = Math.min(1.5, base.mid * m.mid * g);
      v.highMid = Math.min(1.5, base.highMid * m.treble * g);
      v.treble = Math.min(1.5, base.treble * m.treble * g);
      v.beat = Math.min(1.5, base.beat * m.beat * g);
      v.energy = Math.min(1.5, base.energy * g);
      v.bassSoft = Math.min(1.5, base.bassSoft * m.bass * g); v.midSoft = Math.min(1.5, base.midSoft * m.mid * g);
      v.trebleSoft = Math.min(1.5, base.trebleSoft * m.treble * g); v.energySoft = Math.min(1.5, base.energySoft * g);
      v.travelBass = base.travelBass * (m.enabled ? m.bass : 0);
      v.kickPulse = Math.min(1.5, (base.kickPulse || 0) * m.beat * g);
      v.hitPulse = Math.min(1.5, (base.hitPulse || 0) * m.beat * g);
      v.kickTravel = (base.kickTravel || 0) * (m.enabled ? m.beat : 0) * (sync.global ?? 1);
      v.gain = g;
      return v;
    };
  }

  /** La canción entera en tiempo de la línea de tiempo (para las visuales que necesitan todos los golpes, como el fluido). */
  musicMap() {
    const p = this.store.project, a = this.analysis, off = (p.sync.offsetMs || 0) / 1000 - (p.audio?.trimStart || 0), m = this._music;
    if (m && m.a === a && m.off === off) return m;
    return (this._music = { a, off, key: `m${(this._musicN = (this._musicN || 0) + 1)}`, beats: a.beatGrid().map((b) => b + off), level: (t) => a.level(t - off + 0.03) });
  }

  // ---------------------------------------------------------------- bucle de render
  loop(now) {
    requestAnimationFrame(this.loop);
    if (this.exporting || !this.engine) return;
    const q = this.qualityFor();
    const cap = this.prefs.fpsCap || q.fps;
    if (this._last && now - this._last < 1000 / cap - 2) return;
    const dt = this._last ? now - this._last : 16;
    this._last = now;
    this.player.tick();
    const t = this.player.time;
    const tr = this.store.project.timeline.tracks;
    // Sin clips 3D en la línea de tiempo, evaluate() usa las capas de los estudios: la vista previa
    // muestra exactamente lo que se exportará. Mientras está parado, el fondo se anima con el reloj del estudio.
    const idle = this.view.mode !== 'studio' && !this.player.playing && !has3D(this.store.project) && !this.store.project.audio;
    const studio = this.view.mode === 'studio' || idle;
    const st = studio ? (this.player.playing ? t : (now - this.studioClock) / 1000) : t;
    const key = `${this.store.version}|${t.toFixed(4)}|${this.pw}x${this.ph}|${this.view.mode}`;
    if (!studio && key === this._lastKey && !this._forceRender) { this.uiTick(t, dt, false); return; }
    this._lastKey = key; this._forceRender = false;
    let comp;
    if (idle) comp = evaluate(this.store.project, st);
    else comp = studio ? this.studioComp(st) : evaluate(this.store.project, t);
    try {
      this.engine.render({ t: st, comp, project: this.store.project, audioFor: this.audioFor(st), quality: q, width: this.pw, height: this.ph, target: null });
    } catch (e) { console.error(e); if (!this._renderErr) { this._renderErr = true; toast('Error de render: ' + e.message, true, 6000); } }
    if (this.engine.pending) this._forceRender = true;
    if (this.player.playing && !document.hidden) this.adaptResolution(dt, cap);
    this.uiTick(t, dt, true);
  }
  /**
   * Resolución dinámica de la vista previa (no afecta a la exportación): si durante ~1,5 s no se llega a los FPS
   * del modo, la resolución interna baja un 15 % (hasta el 60 %); si sobra margen durante ~8 s, vuelve a subir.
   */
  adaptResolution(dt, cap) {
    if (dt > 250) return; // pausa del navegador o pestaña recién vuelta: no es una medida válida
    const target = 1000 / cap, s = this.dynScale || 1;
    this._dtEma = this._dtEma ? this._dtEma * 0.9 + dt * 0.1 : dt;
    this._slowN = this._dtEma > target * 1.3 ? (this._slowN || 0) + 1 : 0;
    this._fastN = this._dtEma < target * 1.1 && s < 1 ? (this._fastN || 0) + 1 : 0;
    let ns = s;
    if (this._slowN > cap * 1.5 && s > 0.6) ns = Math.max(0.6, s * 0.85);
    else if (this._fastN > cap * 8) ns = Math.min(1, s / 0.85);
    if (ns !== s) { this.dynScale = ns; this._slowN = this._fastN = 0; this._dtEma = target; this.resizePreview(); }
  }
  requestRender() { this._forceRender = true; }

  studioComp(t) {
    const s = this.view.studio || {};
    const p = this.store.project;
    if (s.kind === 'transition') {
      const base = p.studio.tunnels.length ? p.studio.tunnels : [{ id: 'demoA', type: 'rings', params: {} }];
      const A = { photos: [], tunnels: base.map((c) => ({ ...c, start: 0, dur: 1e9 })), meshes: [], equalizers: [], particles: [] };
      const B = { photos: [], tunnels: [{ id: 'demoB', type: 'hexagons', params: { colorShift: 0.5, speed: 1.3 } }], meshes: [{ id: 'demoBm', type: 'wavy', params: {}, start: 0, dur: 1e9 }], equalizers: [], particles: [] };
      B.tunnels[0].start = 0; B.tunnels[0].dur = 1e9;
      const D = Math.max(0.2, s.duration || 1.5), cyc = D + 1.4;
      const ph = (t % cyc) - 0.7;
      const progress = clamp(ph / D);
      const flip = Math.floor(t / cyc) % 2 === 1;
      return { A: flip ? B : A, B: flip ? A : B, transition: { type: s.type, params: s.params, start: 0, dur: D }, progress, lighting: { current: null, previous: null }, effects: [] };
    }
    if (s.kind === 'photo') {
      const comp = studioComposition(p.studio, s.withTunnel ? ['tunnels'] : [], t);
      if (s.photoId) {
        const D = 6, local = t % D;
        comp.A.photos = [{ id: 'studio-photo-' + s.photoId, track: 'photos', type: 'photo', start: t - local, dur: D, params: { ...(s.fx || {}), photoId: s.photoId } }];
      }
      return comp;
    }
    return studioComposition(p.studio, s.kinds || ['tunnels'], t);
  }

  setView(mode, studio = null) {
    this.view = { mode, studio };
    if (mode === 'studio') this.studioClock = performance.now() - 2000;
    const b = document.getElementById('btn-view-mode');
    b.textContent = mode === 'studio' ? 'Vista: Estudio' : 'Vista: Línea de tiempo';
    b.classList.toggle('on', mode === 'studio');
    document.getElementById('hud-mode').textContent = mode === 'studio' ? 'ESTUDIO' : '';
    this.requestRender();
  }

  uiTick(t, dt, rendered) {
    this._fpsAcc = (this._fpsAcc || 0) * 0.9 + (rendered ? 1000 / Math.max(1, dt) : 0) * 0.1;
    if (!this._uiN || ++this._uiN > 6) {
      this._uiN = 1;
      document.getElementById('time-now').textContent = formatTime(t, true);
      document.getElementById('hud-fps').textContent = rendered ? `${Math.round(this._fpsAcc)} FPS${this.phone ? '' : ` · ${this.pw}×${this.ph}`}` : '';
      const a = this.audioFor(t)('lighting');
      const section = document.getElementById('hud-section');
      if (!section.classList.contains('busy')) section.textContent = this.analysis.synthetic ? '' : (this.store.project.audio ? a.section.toUpperCase() : '');
      document.getElementById('hud-bpm').textContent = this.store.project.audio ? `${this.analysis.bpm} BPM` : '';
      this.sectionTick?.(t, a);
    }
    if (this.player.playing && this.prefs.followPlayhead) this.timeline.follow(t);
    if (this.player.playing || this.timeline.dirty || this._lastTlT !== t) { this.timeline.draw(t); this._lastTlT = t; }
    this.drawScrub(t);
  }

  // ---------------------------------------------------------------- cambios del proyecto
  onChange(kind) {
    this.timeline.dirty = true;
    this.requestRender();
    if (kind === 'load' || kind === 'history' || kind === 'audio' || kind === 'aspect') {
      this.syncHeader();
      this.player.setRange(this.store.project.audio?.trimStart || 0, this.store.duration);
      if (kind !== 'history') this.timeline.zoomFit();
      this.resizePreview(true);
      if (kind !== 'live') this.renderSection();
    }
    if (kind === 'trim') this.player.setRange(this.store.project.audio?.trimStart || 0, this.store.duration);
    this.scheduleAutosave();
  }
  syncHeader() {
    const p = this.store.project;
    document.getElementById('project-name').value = p.name;
    document.getElementById('aspect-select').value = p.aspect;
    document.getElementById('quality-select').value = this.prefs.quality;
    document.getElementById('time-total').textContent = formatTime(this.store.duration);
    this.player.setRange(p.audio?.trimStart || 0, this.store.duration);
    if (!p.audio && this.analysis.synthetic && Math.abs(this.analysis.duration - this.store.duration) > 0.5) this.analysis = new SyntheticAnalysis(this.store.duration);
  }
  updateHistoryButtons() {
    const u = this.store.undoStack.at(-1), r = this.store.redoStack.at(-1);
    const bu = document.getElementById('btn-undo'), br = document.getElementById('btn-redo');
    bu.disabled = !u; br.disabled = !r;
    bu.title = u ? `Deshacer: ${u.label} (Ctrl+Z)` : 'Nada que deshacer';
    br.title = r ? `Rehacer: ${r.label} (Ctrl+Y)` : 'Nada que rehacer';
  }
  togglePlay() {
    if (this.player.route === 'web') audioContext().resume?.();
    if (!this.player.playing && this.audioBuffer && this.player.volume < 0.03) toast('El volumen está a cero: súbelo en Música → Reproductor', false, 4000);
    this.player.toggle();
  }
  updateTransport() {
    const b = document.getElementById('btn-play');
    b.textContent = this.player.playing ? '❚❚' : '▶';
    b.classList.toggle('playing', this.player.playing);
    document.getElementById('btn-loop').classList.toggle('on', this.player.loop.enabled);
  }

  // ---------------------------------------------------------------- sonido
  /** «¿No se oye?»: la primera vez reinicia el sonido; si se pulsa otra vez seguida, cambia de salida (Web Audio ↔ <audio>). */
  async reviveSound() {
    const p = this.player, again = performance.now() - (this._revived ?? -1e9) < 60000;
    this._revived = performance.now();
    if (!this.audioBuffer) { toast('Carga primero una canción'); return; }
    if (p.volume < 0.05) { p.setVolume(0.9); document.getElementById('volume').value = 0.9; }
    try { if (navigator.audioSession) { navigator.audioSession.type = 'auto'; navigator.audioSession.type = 'playback'; } } catch {}
    const t = p.time;
    p.pause();
    staleAudio(); p.wake();
    if (again) { p.setRoute(p.route === 'web' ? 'element' : 'web'); this.prefs.audioRoute = p.route; this.savePrefs(); }
    await p.play(t);
    toast(again ? `Salida ${p.route === 'element' ? 'alternativa' : 'normal'} activada` : 'Sonido reiniciado. Si sigue sin oírse, pulsa otra vez.', false, 4000);
  }
  /** Una línea para saber qué pasa si no se oye. */
  soundInfo() {
    const p = this.player;
    if (!this.audioBuffer) return 'Sin canción';
    const s = navigator.audioSession?.state;
    return `Salida ${p.route === 'element' ? 'alternativa' : `normal · ${audioContext().state} · ${audioContext().sampleRate} Hz`}${s ? ` · sesión ${s}` : ''} · volumen ${Math.round(p.volume * 100)} %`;
  }

  // ---------------------------------------------------------------- medios
  /**
   * Carga una canción. Las largas (mezclas de 1 h…) no se decodifican enteras: se elige un tramo y solo
   * se lee esa parte del archivo; el proyecto guarda únicamente el tramo (WAV), no la mezcla completa.
   */
  async loadAudioFile(file, { suggestStart = 0 } = {}) {
    try {
      toast('Leyendo la canción…');
      const lim = longLimits();
      const total = await probeDuration(file);
      let decoded, store = file, name = file.name, source = null;
      if (isLong({ duration: total, size: file.size }, lim)) {
        if (!Number.isFinite(total)) throw new Error('Canción demasiado grande y sin duración legible. Conviértela a MP3 o M4A.');
        this.autosave();
        const pick = await this.pickSegment(file, total, lim, suggestStart);
        if (!pick) return;
        decoded = await CrashGuard.run('segment', `${file.name} ${formatTime(pick.start)}`, async () => { const t0 = performance.now(); const r = await extractSegment(file, pick.start, pick.dur, (p) => this.hudNotice(`LEYENDO TRAMO ${Math.round(p * 100)}%`)); console.log(`[tramo] ${r.method} · ${(performance.now() - t0).toFixed(0)} ms · ${r.buffer.duration.toFixed(2)} s`); return r.buffer; });
        const base = file.name.replace(/\.[^.]+$/, '');
        name = `${base} (${formatLong(pick.start)}–${formatLong(pick.start + pick.dur)}).wav`;
        store = encodeWav(decoded);
        source = { name: file.name, start: +pick.start.toFixed(3), dur: pick.dur, total: +total.toFixed(2) };
      } else {
        this.autosave();
        decoded = await CrashGuard.run('audio', file.name, async () => {
          try { return await decodeAudio(await file.arrayBuffer()); }
          catch { throw new Error('Formato no compatible en este navegador. Prueba MP3, WAV o AAC.'); }
        });
      }
      const mediaId = await this.media.put(store, name);
      await this.setAudioBuffer(decoded, true);
      const old = this.store.project.audio;
      this.store.commit('Cargar música', (p) => {
        p.audio = { mediaId, name, mime: store.type, duration: decoded.duration, trimStart: 0, trimEnd: decoded.duration, markers: [], bpm: this.analysis.bpm, source };
      }, 'audio');
      if (old?.mediaId && old.mediaId !== mediaId) this.media.remove(old.mediaId);
      toast(`Música lista: ${this.analysis.bpm} BPM · ${this.analysis.sections.length} secciones`);
    } catch (e) { console.error(e); toast(e.message || 'No se pudo cargar la música', true, 5000); }
    finally { this.hudNotice(''); }
  }
  /** Selector de tramo para canciones largas: se escucha en streaming (sin cargar la mezcla en memoria). */
  async pickSegment(file, total, lim, suggestStart = 0) {
    const url = URL.createObjectURL(file);
    const lens = [15, 30, 45, 60, 90, 120, 180, 300, 600, 900].filter((x) => x <= lim.maxSegment && x < total);
    const st = { dur: lens.includes(60) ? 60 : lens[lens.length - 1] || Math.floor(total), start: 0 };
    st.start = Math.min(Math.max(0, suggestStart), Math.max(0, total - st.dur));
    const audio = el('audio', { controls: true, preload: 'metadata', src: url, style: { width: '100%' } });
    audio.playsInline = true;
    const range = el('input', { type: 'range', min: 0, max: Math.max(0, Math.floor(total - st.dur)), step: 1, value: Math.floor(st.start), style: { width: '100%' } });
    const label = el('p', { class: 'hint', style: { fontSize: '15px', color: 'var(--text, #fff)' } });
    const upd = () => { st.start = Math.min(st.start, Math.max(0, total - st.dur)); range.max = Math.max(0, Math.floor(total - st.dur)); range.value = Math.floor(st.start); label.textContent = `Tramo: ${formatLong(st.start)} → ${formatLong(st.start + st.dur)} (${st.dur} s)`; };
    range.oninput = () => { st.start = +range.value; upd(); };
    const nudge = (d) => el('button', { class: 'ghost-btn', onClick: () => { st.start = clamp(st.start + d, 0, Math.max(0, total - st.dur)); upd(); } }, (d > 0 ? '+' : '−') + Math.abs(d) + ' s');
    const durSel = el('select', { onChange: (e) => { st.dur = +e.target.value; upd(); } }, ...lens.map((x) => el('option', { value: x, selected: x === st.dur }, x < 60 ? `${x} s` : `${x / 60} min`)));
    const listen = el('button', { class: 'ghost-btn', onClick: () => { audio.currentTime = st.start; audio.play().catch(() => {}); } }, '▶ Escuchar el tramo');
    const here = el('button', { class: 'ghost-btn', onClick: () => { st.start = clamp(audio.currentTime, 0, Math.max(0, total - st.dur)); upd(); } }, '⤓ Empezar donde va el reproductor');
    upd();
    const body = el('div', { class: 'segment-picker' },
      el('p', {}, `«${file.name}» dura ${formatLong(total)} (${(file.size / 1048576).toFixed(0)} MB). Para no agotar la memoria${isLong({ duration: total, size: 0 }, longLimits(true)) ? ' del iPhone' : ''}, elige el tramo que quieres usar: solo se leerá esa parte.`),
      audio,
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', margin: '8px 0' } }, el('span', {}, 'Duración del tramo'), durSel),
      range, label,
      el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, nudge(-10), nudge(-1), nudge(1), nudge(10)),
      el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' } }, listen, here),
      el('p', { class: 'hint' }, 'Consejo: escucha la mezcla, pausa donde empieza la parte que te gusta y pulsa «Empezar donde va el reproductor».'));
    const r = await modal('Canción larga: elige el tramo', body, [{ label: 'Cancelar', value: 'cancel' }, { label: 'Usar este tramo', value: 'ok', primary: true }]);
    audio.pause(); audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url);
    return r === 'ok' ? { start: st.start, dur: Math.min(st.dur, total - st.start) } : null;
  }
  async setAudioBuffer(decoded, analyze = true) {
    this.audioBuffer = decoded;
    this.player.setBuffer(decoded);
    if (isIOSDevice()) staleAudio(); // el contexto nació al leer el archivo, no al tocar: mejor otro al darle al play
    if (analyze) {
      this.hudNotice('ANALIZANDO…');
      const t0 = performance.now();
      try { this.analysis = await analyzeBuffer(decoded, (p) => this.hudNotice(`ANALIZANDO ${Math.round(p * 100)}%`)); }
      finally { this.hudNotice(''); }
      console.log(`[análisis] ${(performance.now() - t0).toFixed(0)} ms · ${this.analysis.bpm} BPM`);
    }
    this.timeline.dirty = true;
    this.requestRender();
  }
  async addPhotoFiles(files) {
    const ok = [...files].filter((f) => /image\/(jpeg|png|webp|heic|heif)/.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!ok.length) { toast('Formatos admitidos: JPG, JPEG, PNG, WEBP (y HEIC del iPhone)', true); return; }
    toast(`Cargando ${ok.length} foto(s)…`);
    const added = [];
    for (const f of ok) {
      try {
        CrashGuard.begin('photos', f.name);
        const mediaId = await this.media.put(f, f.name);
        const img = await this.media.image(mediaId, this.qualityFor().maxPhoto);
        const id = uid('ph');
        this.engine.setPhotoImage(id, img);
        added.push({ id, mediaId, name: f.name.replace(/\.[^.]+$/, '') || `foto ${this.store.project.photos.length + added.length + 1}`, w: img.srcW, h: img.srcH, luma: +img.luma.toFixed(3), addedAt: Date.now(), settings: schemaDefaults(PHOTO_SETTINGS) });
      } catch (e) { console.warn('Foto no válida', f.name, e); }
      finally { CrashGuard.end(); }
    }
    if (added.length) this.store.commit(`Añadir ${added.length} foto(s)`, (p) => { p.photos.push(...added); }, 'photos');
    if (added.length && !this.store.project.timeline.tracks.photos.length) {
      this.makeSlideshow({ every: this.store.project.audio ? 'hits' : 2, look: 'full', effect: 'varied', hitFx: 'varied', minGap: 0.25 }, { keepEngine: true });
      // Primer lote de fotos: se activa el motor Beat-Sync en AUTO RITMO (el pase fijo queda como alternativa)
      this.store.commit('Activar Beat-Sync', (p) => { p.beatSync.enabled = true; });
      toast(`${added.length} foto(s) añadidas · Beat-Sync activo: ${this.bsEvents().length - 1} cambios en ${BS_MODES.find((m) => m.value === modeAt(this.store.project.beatSync, 0))?.label || 'automático'}. Ajústalo en Fotos.`, false, 4500);
      this.setView('timeline');
    } else toast(`${added.length} foto(s) añadidas · para usarlas: Fotos → «Crear pase al ritmo» o GENERAR VÍDEO`, false, 4500);
    if (this.section === 'photos' || this.section === 'director' || this.section === 'home') this.renderSection();
    return added;
  }
  async ensurePhoto(ph, max) {
    if (this.engine.photoTexture(ph.id) && (!max || this._photoMax === max)) return;
    const key = ph.id + '@' + max;
    if (this.photoLoads.has(key)) return this.photoLoads.get(key);
    const pr = (async () => { const img = await this.media.image(ph.mediaId, max || this.qualityFor().maxPhoto); if (img) this.engine.setPhotoImage(ph.id, img); })();
    this.photoLoads.set(key, pr);
    try { await pr; } finally { this.photoLoads.delete(key); }
  }
  async reloadPhotoTextures(max) {
    const m = max || this.qualityFor().maxPhoto;
    // Mismo tamaño que ya hay en la GPU: solo se cargan las que faltan. Otro tamaño: ensurePhoto sustituye cada
    // textura cuando la nueva ya está lista (setPhotoImage libera la anterior), sin dejar la foto en blanco entretanto.
    for (const ph of this.store.project.photos) await this.ensurePhoto(ph, m);
    this._photoMax = m;
    this.media.trimImages(m);
    this.requestRender();
  }
  async preloadPhotos(max) { await this.reloadPhotoTextures(max); }

  // ---------------------------------------------------------------- proyecto: guardar / abrir
  scheduleAutosave = debounce(() => this.autosave(), 1500);
  async autosave() {
    if (!this.prefs.autosave) return;
    try { await this.media.libPut('autosave', { project: deepClone({ ...this.store.project }), savedAt: Date.now() }); } catch (e) { console.warn('Autoguardado', e); }
  }
  /** Al abrir la app: continuar el último proyecto, empezar uno vacío o preguntar (Ajustes → «Al iniciar»). */
  async restoreAutosave({ ask = true } = {}) {
    try {
      const rec = await this.media.libGet('autosave');
      if (!rec?.project) return;
      const rp = rec.project;
      const empty = !rp.audio && !rp.photos?.length && !Object.values(rp.timeline?.tracks || {}).some((c) => c.length);
      if (empty) return; // nada que recuperar: no se pregunta
      let choice = this.prefs.startup || 'ask';
      if (this.crash) {
        const c = this.crash, heavyAudio = ['audio', 'segment', 'open'].includes(c.op);
        const body = el('div', {}, el('p', {}, `NEONVERSE se cerró mientras ${OPS[c.op] || c.op}${c.detail ? ` («${c.detail}»)` : ''}. En el iPhone suele ser por falta de memoria.`),
          el('p', { class: 'hint' }, 'Modo seguro activado para esta sesión: calidad de vista previa «Rendimiento».' + (c.op === 'export' ? ' Para exportar en el iPhone usa 720p o 1080p a 30 FPS.' : '') + (heavyAudio ? ' Las canciones largas ahora se cargan por tramos: solo se lee la parte que elijas.' : '')),
          c.repeat > 1 ? el('p', { class: 'hint' }, `Se ha cerrado ${c.repeat} veces seguidas en el mismo paso: abre el proyecto sin la música y vuelve a cargarla.`) : null);
        const acts = [{ label: 'Empezar proyecto nuevo', value: 'new' }, { label: 'Abrir sin la música', value: 'nomusic' }];
        if (!(heavyAudio && c.repeat > 1)) acts.push({ label: 'Abrir el proyecto', value: 'continue', primary: true });
        else acts[1].primary = true;
        const ch = await modal('Recuperación tras un cierre', body, acts);
        if (ch === 'new' || ch == null) { await this.media.libPut('autosave', null); return; }
        await this.openProject(rec.project, { silent: true, skipAudio: ch === 'nomusic' });
        return;
      }
      if (choice === 'ask' && ask) {
        const p = rec.project;
        const what = el('div', {}, el('p', {}, `Último proyecto: «${p.name}»`), el('p', { class: 'hint' }, `${p.audio ? 'Canción: ' + p.audio.name : 'Sin canción'} · ${p.photos?.length || 0} foto(s) · guardado ${new Date(rec.savedAt).toLocaleString('es-ES')}`),
          el('p', { class: 'hint' }, 'Puedes cambiar este comportamiento en Ajustes → «Al iniciar la app».'));
        choice = await modal('¿Continuar donde lo dejaste?', what, [{ label: 'Empezar proyecto nuevo', value: 'new' }, { label: 'Continuar', value: 'continue', primary: true }]);
      }
      if (choice === 'new') { await this.media.libPut('autosave', null); return; }
      if (choice === 'ask' && !ask) return;
      await this.openProject(rec.project, { silent: true });
    } catch (e) { console.warn('No se pudo recuperar el autoguardado', e); }
  }
  /** Quita todas las fotos del proyecto (y sus clips); los túneles, mallas y ecualizadores siguen igual. */
  removeAllPhotos() {
    // Las texturas y archivos se conservan para que Ctrl+Z pueda devolverlas al instante.
    this.store.commit('Quitar todas las fotos', (p) => { p.photos = []; p.timeline.tracks.photos = []; p.beatSync.enabled = false; p.beatSync.nudges = []; });
    this.store.select({});
  }
  async openProject(project, { silent = false, skipAudio = false } = {}) {
    const p = normalizeProject(project);
    this.player.stop();
    this.audioBuffer = null; this.player.setBuffer(null);
    this.analysis = new SyntheticAnalysis(p.duration || 30);
    for (const id of [...this.engine.textures.keys()]) this.engine.dropPhoto(id);
    this.store.replace(p, 'load');
    if (p.audio?.mediaId && skipAudio) {
      this.store.commit('Quitar música', (pp) => { pp.audio = null; }, 'audio');
      toast('Proyecto abierto sin la música: vuelve a cargarla (las canciones largas se cargan por tramos)', false, 6000);
    } else if (p.audio?.mediaId) {
      const it = await this.media.get(p.audio.mediaId);
      if (!it) { if (!silent) toast('Falta el archivo de música de este proyecto: vuelve a cargarlo', true, 5000); }
      else if (isLong({ duration: p.audio.duration, size: it.blob.size })) {
        // Proyecto antiguo con una canción larga entera: se pide el tramo en lugar de decodificarla toda
        const f = new File([it.blob], p.audio.name || 'cancion', { type: it.type || p.audio.mime || '' });
        await this.loadAudioFile(f, { suggestStart: p.audio.trimStart || 0 });
      } else {
        try { await CrashGuard.run('open', p.audio.name, async () => this.setAudioBuffer(await decodeAudio(await it.blob.arrayBuffer()), true)); } catch (e) { console.warn(e); toast('No se pudo leer la música del proyecto: vuelve a cargarla', true, 5000); }
      }
    }
    this.store._changed('load');
    for (const ph of p.photos) this.ensurePhoto(ph).catch(() => {});
    const toSmart = project.beatSync?.enabled && movesToSmart(project.beatSync);
    if (toSmart) toast('Las fotos de este proyecto pasan a AUTO RITMO: cambian siempre en el pulso. Si prefieres AUTO KICK, elígelo en Fotos.', false, 7000);
    else if (!silent) toast(`Proyecto abierto: ${p.name}`);
  }
  async saveToLibrary() {
    const p = this.store.project;
    const key = `project:${p.createdAt}`;
    await this.media.libPut(key, { project: deepClone(p), name: p.name, savedAt: Date.now(), clips: TRACKS.reduce((n, t) => n + p.timeline.tracks[t].length, 0) });
    toast(`Guardado en la biblioteca: ${p.name}`);
  }
  /** Archivo .neonverse con la música y las fotos incrustadas (para pasar del iPhone al PC). */
  async exportProjectFile() {
    const p = deepClone(this.store.project);
    toast('Empaquetando proyecto…');
    const media = {};
    if (p.audio?.mediaId) media[p.audio.mediaId] = { name: p.audio.name, data: await this.media.toDataURL(p.audio.mediaId) };
    for (const ph of p.photos) media[ph.mediaId] = { name: ph.name, data: await this.media.toDataURL(ph.mediaId) };
    const json = JSON.stringify({ ...p, media });
    const name = `${p.name.replace(/[\\/:*?"<>|]+/g, '_') || 'proyecto'}.neonverse`;
    await this.saveFile(name, json, 'application/json');
  }
  async importProjectFile(file) {
    try { await this.importProjectData(JSON.parse(await file.text())); }
    catch (e) { toast('No se pudo abrir: ' + e.message, true, 5000); }
  }
  async importProjectData(data) {
    {
      if (data.format !== 'neonverse-project') throw new Error('No es un proyecto de NEONVERSE');
      const media = data.media || {};
      delete data.media;
      for (const [id, m] of Object.entries(media)) if (m?.data) await this.media.fromDataURL(m.data, m.name, id);
      data.createdAt = data.createdAt || new Date().toISOString();
      await this.openProject(data);
    }
  }
  async saveFile(name, data, type) {
    if (window.neonDesktop?.saveFile) {
      const r = await window.neonDesktop.saveFile({ defaultName: name, data });
      if (r?.ok) toast(`Guardado: ${r.path}`); else if (r?.error) toast(r.error, true);
      return;
    }
    const blob = new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(`Descargado: ${name}`);
  }

  // ---------------------------------------------------------------- Beat-Sync Photo Engine PRO
  bsActive(project = this.store.project) { return !!(project.beatSync?.enabled && project.photos.length); }
  bsEvents(project = this.store.project) { return buildEvents(project.beatSync, this.analysis, project.audio?.trimStart || 0, this.store.duration); }
  /** Clips de foto del motor en t (o null si está apagado: entonces manda la pista de fotos). */
  bsClips(project, t) { return this.bsActive(project) ? clipsAt(project.beatSync, this.bsEvents(project), project.photos, t, this.store.duration) : null; }
  bsState(t = this.player.time) { const p = this.store.project; return this.bsActive() ? stateAt(p.beatSync, this.bsEvents(), p.photos, t) : null; }
  bsSet(patch, label = 'Beat-Sync') { this.store.commit(label, (p) => { Object.assign(p.beatSync, patch); }); }
  /**
   * Un modo vale siempre para toda la canción. Solo con «Grabar cambios mientras suena» (apagado al abrir la app) empieza en ese instante:
   * antes se grababa sin querer y el principio del vídeo seguía con el modo anterior.
   */
  bsRecord = false;
  bsMode(mode) { const t = this.bsRecord && this.player.playing ? this.player.time : 0; this.store.commit('Beat-Sync: modo', (p) => { p.beatSync.enabled = true; setModeAt(p.beatSync, t, mode); }); }
  bsAuto(on) { const cur = modeAt(this.store.project.beatSync, this.player.time); if (on === (cur !== 'off')) return; this.bsMode(on ? this.store.project.beatSync.resume || 'smart' : 'off'); }
  /** NEXT (+1) / PREVIOUS (−1) en el instante actual. */
  bsNudge(d) { if (!this.store.project.photos.length) return; const t = this.player.time; this.store.commit(d > 0 ? 'Beat-Sync: NEXT' : 'Beat-Sync: PREVIOUS', (p) => { p.beatSync.enabled = true; addNudge(p.beatSync, t, d); }); }
  bsReset() { this.store.commit('Beat-Sync: borrar cambios grabados', (p) => { p.beatSync.changes = []; p.beatSync.nudges = []; }); }

  /** Pase de fotos al ritmo en toda la canción (sustituye la pista de fotos). */
  makeSlideshow(opts, { keepEngine = false } = {}) {
    const clips = buildSlideshow({ project: this.store.project, analysis: this.analysis, duration: this.store.duration, ...opts });
    this.store.commit('Pase de fotos al ritmo', (p) => {
      p.timeline.tracks.photos = clips;
      if (!keepEngine) p.beatSync.enabled = false; // el pase fijo y el motor Beat-Sync no se usan a la vez
      // con fotos enmarcadas o de fondo hace falta un túnel detrás
      if (opts.look !== 'full' && !p.timeline.tracks.tunnels.length) p.timeline.tracks.tunnels.push({ id: uid('c'), track: 'tunnels', type: 'rings', start: 0, dur: this.store.duration, params: { speed: 0.9, glow: 1.1 } });
    });
    for (const ph of this.store.project.photos) this.ensurePhoto(ph).catch(() => {});
    return clips.length;
  }

  // ---------------------------------------------------------------- Auto Director
  runDirector({ seed, keepFrozen = false, onlySceneId = null, label = 'Generar vídeo' } = {}) {
    const p = this.store.project;
    if (!p.audio) toast('Sin música: genero una composición libre de ' + Math.round(this.store.duration) + ' s. Carga una canción para sincronizar.', false, 4000);
    const s = seed ?? p.director.seed;
    const t0 = performance.now();
    const r = generate({ project: p, analysis: this.analysis, duration: this.store.duration, profileId: p.director.profile, controls: p.director.controls, seed: s, keepFrozen, onlySceneId, regenNonce: (Date.now() & 0xffff) | 1 });
    // Con Beat-Sync encendido, su pase a pantalla completa sustituye a la pista de fotos y taparía las fotos del
    // director (enmarcadas en los drops, de fondo, por escena). El director manda: Beat-Sync se pausa.
    const pauseBS = !!(p.beatSync?.enabled && p.photos.length && r.tracks.photos.length);
    this.store.commit(label, (pp) => {
      for (const t of TRACKS) {
        // Regenerar una escena no cambia los colores del resto del vídeo: se conservan las luces y los filtros por sección
        if (onlySceneId && t === 'lighting') continue;
        if (onlySceneId && t === 'effects') { pp.timeline.tracks[t] = [...pp.timeline.tracks[t].filter(isDirectorFilter), ...r.tracks[t].filter((c) => !isDirectorFilter(c))]; continue; }
        pp.timeline.tracks[t] = r.tracks[t];
      }
      pp.director.scenes = r.scenes;
      pp.director.seed = s;
      pp.seed = s;
      if (pauseBS) pp.beatSync.enabled = false;
    }, 'director');
    if (pauseBS) toast('Beat-Sync en pausa: ahora mandan las fotos del Auto Director. Puedes volver a activarlo en Fotos.', false, 5000);
    this.engine.slots.forEach((sl) => sl.clear());
    for (const ph of p.photos) this.ensurePhoto(ph).catch(() => {});
    console.log(`[director] ${(performance.now() - t0).toFixed(0)} ms`, r.summary);
    return r.summary;
  }

  // ---------------------------------------------------------------- acciones de edición
  makeActions() {
    const app = this;
    return {
      addDefaultClip(track, t) {
        const p = app.store.project;
        const beat = 60 / (app.analysis.bpm || 120);
        const dur = track === 'transitions' ? beat * 2 : track === 'photos' ? 4 : beat * 16;
        let clip;
        switch (track) {
          case 'tunnels': clip = { type: p.studio.tunnels[0]?.type || TUNNELS[0].id, params: deepClone(p.studio.tunnels[0]?.params || {}) }; break;
          case 'meshes': clip = { type: p.studio.meshes[0]?.type || MESHES[0].id, params: deepClone(p.studio.meshes[0]?.params || {}) }; break;
          case 'particles': clip = { type: p.studio.particles[0]?.type || PARTICLES[0].id, params: {} }; break;
          case 'equalizers': clip = { type: p.studio.equalizers[0]?.type || EQUALIZERS[0].id, params: deepClone(p.studio.equalizers[0]?.params || {}) }; break;
          case 'photos': if (!p.photos.length) { toast('Primero añade fotografías', true); return; } clip = { type: 'photo', params: { ...schemaDefaults(PHOTO_CLIP_PARAMS), photoId: (p.photos.find((x) => x.id === app.store.selection.photoId) || p.photos[0]).id } }; break;
          case 'transitions': clip = { type: 'fade', params: schemaDefaults(TRANSITION_PARAMS) }; break;
          case 'lighting': clip = { type: 'light', params: { ...schemaDefaults(LIGHTING_PARAMS), palette: p.palette.id || 'cyber' } }; break;
          case 'effects': clip = { type: 'glitch', params: schemaDefaults(EFFECT_PARAMS) }; break;
          default: return;
        }
        let made;
        app.store.commit('Añadir clip', (pp) => { made = addClip(pp, track, { ...clip, start: track === 'transitions' ? t - dur / 2 : t, dur: track === 'photos' ? (p.photos.find((x) => x.id === clip.params.photoId)?.settings?.duration || dur) : dur }); });
        app.store.select({ clipId: made.id, track });
        return made;
      },
      insert(track, type, params, t = app.player.time, dur) {
        const beat = 60 / (app.analysis.bpm || 120);
        let made;
        app.store.commit('Insertar clip', (pp) => { made = addClip(pp, track, { type, params, start: t, dur: dur || beat * 16 }); });
        app.store.select({ clipId: made.id, track });
        return made;
      },
      split() {
        const id = app.store.selection.clipId; const t = app.player.time;
        if (!id) return toast('Selecciona un clip para cortarlo');
        let r; app.store.commit('Cortar clip', (p) => { r = splitClip(p, id, t); });
        if (!r) toast('El cursor debe estar dentro del clip', true);
      },
      duplicate() { const id = app.store.selection.clipId; if (!id) return toast('Selecciona un clip'); let d; app.store.commit('Duplicar clip', (p) => { d = duplicateClip(p, id); }); if (d) app.store.select({ clipId: d.id, track: d.track }); },
      remove() { const id = app.store.selection.clipId; if (!id) return; app.store.commit('Eliminar clip', (p) => removeClip(p, id)); app.store.select({}); },
      marker() { const t = +app.player.time.toFixed(3); app.store.commit('Añadir marcador', (p) => { p.timeline.markers.push(t); p.timeline.markers.sort((a, b) => a - b); }); toast(`Marcador en ${formatTime(t, true)}`); },
      undo() { const l = app.store.undo(); if (l) toast(`Deshecho: ${l}`); },
      redo() { const l = app.store.redo(); if (l) toast(`Rehecho: ${l}`); },
    };
  }

  // ---------------------------------------------------------------- interfaz general
  buildNav() {
    const box = document.getElementById('nav-items');
    for (const s of SECTIONS) {
      const b = el('button', { class: 'nav-btn', 'data-section': s.id, title: s.title, html: `${icon(s.icon)}<span>${s.label}</span>` });
      b.addEventListener('click', () => this.go(s.id));
      box.append(b);
    }
  }
  go(id) {
    const s = SECTIONS.find((x) => x.id === id) || SECTIONS[0];
    this.section = s.id;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.section === s.id));
    document.getElementById('panel-title').textContent = s.title;
    document.getElementById('panel-sub').textContent = s.sub || '';
    const dock = document.getElementById('timeline-dock');
    dock.classList.toggle('big', s.id === 'timeline');
    if (s.id === 'timeline') dock.classList.remove('collapsed');
    document.body.className = document.body.className.replace(/\bsec-\S+/g, '').trim() + ` sec-${s.id}`;
    if (this.phone) this.timeline.dirty = true;
    if (this.phone) { document.querySelector(`.nav-btn[data-section="${s.id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); document.getElementById('panel-body').scrollTop = 0; }
    this.sectionTick = null;
    if (!s.studio) this.setView('timeline');
    this.renderSection();
    setTimeout(() => this.resizePreview(), 220);
  }
  renderSection() {
    const s = SECTIONS.find((x) => x.id === this.section);
    const body = document.getElementById('panel-body');
    const scroll = body.scrollTop;
    body.innerHTML = '';
    this.sectionTick = null;
    try { s.render(this, body); } catch (e) { console.error(e); body.append(el('p', { class: 'note' }, 'Error en el panel: ' + e.message)); }
    body.scrollTop = scroll;
  }

  bindUI() {
    const $ = (id) => document.getElementById(id);
    $('btn-play').onclick = () => this.togglePlay();
    $('btn-stop').onclick = () => { this.player.stop(); this.updateTransport(); this.requestRender(); };
    $('btn-loop').onclick = () => {
      const l = this.player.loop;
      if (!l.enabled) { const t = this.player.time; const a = this.analysis.barStart ? this.analysis.barStart(t + (this.store.project.audio?.trimStart || 0)) - (this.store.project.audio?.trimStart || 0) : t; l.a = Math.max(0, a); l.b = Math.min(this.store.duration, l.a + (60 / this.analysis.bpm) * 16); }
      l.enabled = !l.enabled; this.updateTransport(); this.timeline.dirty = true;
      toast(l.enabled ? `Repetir fragmento ${formatTime(l.a, true)} – ${formatTime(l.b, true)}` : 'Repetición desactivada');
    };
    $('volume').oninput = (e) => this.player.setVolume(parseFloat(e.target.value));
    $('btn-view-mode').onclick = () => { if (this.view.mode === 'studio') this.setView('timeline'); else { const s = SECTIONS.find((x) => x.id === this.section); if (s.studio) this.setView('studio', s.studio(this)); else toast('La vista de estudio está en Túneles, Mallas, Fotografías y Transiciones'); } };
    $('btn-undo').onclick = () => this.actions.undo();
    $('btn-redo').onclick = () => this.actions.redo();
    $('btn-save').onclick = () => this.saveToLibrary();
    $('btn-export-top').onclick = () => this.go('export');
    $('project-name').onchange = (e) => this.store.commit('Renombrar', (p) => { p.name = e.target.value.trim() || 'Proyecto'; });
    $('aspect-select').onchange = (e) => this.store.commit('Cambiar formato', (p) => { p.aspect = e.target.value; }, 'aspect');
    $('quality-select').onchange = (e) => this.setQuality(e.target.value);
    $('tl-snap').onchange = (e) => { this.timeline.snap = e.target.checked; };
    document.querySelectorAll('[data-tl]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.tl;
      if (k === 'split') this.actions.split(); else if (k === 'duplicate') this.actions.duplicate(); else if (k === 'delete') this.actions.remove(); else if (k === 'marker') this.actions.marker();
      else if (k === 'zoom-in') this.timeline.zoom(1.4); else if (k === 'zoom-out') this.timeline.zoom(1 / 1.4); else if (k === 'zoom-fit') this.timeline.zoomFit();
      else if (k === 'toggle') { $('timeline-dock').classList.toggle('collapsed'); setTimeout(() => this.resizePreview(), 230); }
    }));
    $('file-audio').onchange = (e) => { if (e.target.files[0]) this.loadAudioFile(e.target.files[0]); e.target.value = ''; };
    $('file-photos').onchange = (e) => { if (e.target.files.length) this.addPhotoFiles(e.target.files); e.target.value = ''; };
    $('file-project').onchange = (e) => { if (e.target.files[0]) this.importProjectFile(e.target.files[0]); e.target.value = ''; };
    // Barra de desplazamiento con forma de onda
    const sc = $('scrub-canvas');
    const seekAt = (e) => { const r = sc.getBoundingClientRect(); this.player.seek(clamp((e.clientX - r.left) / r.width) * this.store.duration); };
    sc.addEventListener('pointerdown', (e) => { sc.setPointerCapture(e.pointerId); this._scrub = true; seekAt(e); });
    sc.addEventListener('pointermove', (e) => { if (this._scrub) seekAt(e); });
    sc.addEventListener('pointerup', () => { this._scrub = false; });
    // Arrastrar y soltar archivos
    let dragN = 0;
    window.addEventListener('dragenter', (e) => { e.preventDefault(); dragN++; document.body.classList.add('dragging'); });
    window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging'); } });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault(); dragN = 0; document.body.classList.remove('dragging');
      const files = [...(e.dataTransfer?.files || [])];
      const audio = files.find((f) => f.type.startsWith('audio/') || /\.(mp3|wav|aac|m4a|flac|ogg)$/i.test(f.name));
      const proj = files.find((f) => /\.neonverse$/i.test(f.name));
      const imgs = files.filter((f) => f.type.startsWith('image/'));
      if (proj) this.importProjectFile(proj);
      if (audio) this.loadAudioFile(audio);
      if (imgs.length) this.addPhotoFiles(imgs);
    });
    // Atajos de teclado
    window.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); this.actions.undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); this.actions.redo(); }
      else if (mod && k === 's') { e.preventDefault(); this.saveToLibrary(); }
      else if (k === ' ') { e.preventDefault(); this.togglePlay(); }
      else if (k === 'delete' || k === 'backspace') { if (this.store.selection.clipId) { e.preventDefault(); this.actions.remove(); } }
      else if (k === 's' && !mod) this.actions.split();
      else if (k === 'd' && !mod) this.actions.duplicate();
      else if (k === 'm' && !mod) this.actions.marker();
      else if (k === 'n' && !mod) this.bsNudge(1);
      else if (k === 'b' && !mod) this.bsNudge(-1);
      else if (k === 'home') this.player.seek(0);
      else if (k === 'arrowleft') this.player.seek(this.player.time - (e.shiftKey ? 5 : 60 / this.analysis.bpm));
      else if (k === 'arrowright') this.player.seek(this.player.time + (e.shiftKey ? 5 : 60 / this.analysis.bpm));
    });
    window.addEventListener('beforeunload', () => { this.autosave(); });
    this.updateHistoryButtons();
  }

  drawScrub(t) {
    const cv = document.getElementById('scrub-canvas');
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); this._scrubBg = null; }
    const g = cv.getContext('2d');
    const key = `${this.store.version}|${W}|${this.analysis.bpm}|${this.analysis.synthetic}`;
    if (!this._scrubBg || this._scrubKey !== key) {
      const off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height;
      const o = off.getContext('2d');
      o.fillStyle = '#0c0920'; o.fillRect(0, 0, off.width, off.height);
      if (!this.analysis.synthetic) {
        const trim = this.store.project.audio?.trimStart || 0;
        const wf = this.analysis.waveform(off.width, trim, trim + this.store.duration);
        const grd = o.createLinearGradient(0, 0, off.width, 0);
        grd.addColorStop(0, '#00f0ff'); grd.addColorStop(0.5, '#8a2bff'); grd.addColorStop(1, '#ff2bd6');
        o.fillStyle = grd;
        for (let i = 0; i < off.width; i++) { const h = Math.max(1, wf[i] * off.height * 0.9); o.fillRect(i, (off.height - h) / 2, 1, h); }
      }
      this._scrubBg = off; this._scrubKey = key;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this._scrubBg, 0, 0);
    const x = (t / this.store.duration) * cv.width;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, 0, cv.width - x, cv.height);
    g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2 * dpr, cv.height);
  }
}

const app = new App();
app.init().then(() => selftest(app)).catch((e) => { console.error(e); const m = document.getElementById('boot-msg'); if (m) m.textContent = 'Error al iniciar: ' + e.message; });

/** Autoprueba: abre el ejemplo con música, genera y exporta 4 s reales. Se activa con ?selftest=salida.mp4 */
async function selftest(app) {
  const q = new URLSearchParams(location.search).get('selftest');
  if (!q) return;
  const done = (r) => (window.neonDesktop?.selftestDone ? window.neonDesktop.selftestDone(r) : console.log('[selftest]', JSON.stringify(r)));
  try {
    const proj = await (await fetch('examples/demo-neon-techno.neonverse')).json();
    await app.importProjectData(proj);
    console.log('[selftest] proyecto', app.store.project.name, JSON.stringify(app.store.project.timeline.tracks.tunnels.slice(0, 2).map((c) => [c.type, c.start])));
    const caps = await app.exporter.capabilities();
    console.log('[selftest] gpu', JSON.stringify(app.engine.info()));
    const [qPath, qa, qb, qw, qh, qbs, qfps, qenc, qpix, qcodec, qcancel] = q.split('|');
    if (+qcancel > 0) setTimeout(() => app.exporter.cancel(), +qcancel); // prueba de cancelación a mitad
    if (qbs === 'studio') { // sin fotos ni clips 3D: el vídeo usa las capas de los estudios combinadas
      app.store.commit('selftest', (pp) => { for (const k of ['tunnels', 'meshes', 'equalizers', 'particles', 'photos']) pp.timeline.tracks[k] = []; pp.photos = []; pp.studio.tunnels = [{ id: 'st', type: 'hexgrid', params: {} }]; pp.studio.meshes = [{ id: 'sm', type: 'lattice', params: {} }]; pp.studio.equalizers = [{ id: 'se', type: 'reactor', params: {} }]; });
    } else if (qbs) { app.bsSet({ enabled: true, transition: 'cut' }); app.bsMode(qbs); console.log('[selftest] beatsync', JSON.stringify(app.bsEvents().map((e) => +e.t.toFixed(3)))); }
    const out = qPath.replace(/\\/g, '/');
    const folder = out.includes('/') ? out.slice(0, out.lastIndexOf('/')) : undefined;
    const name = out.slice(out.lastIndexOf('/') + 1).replace(/\.mp4$/i, '');
    let clipRange = null, clipFade = 0;
    if (/^clip\d+$/.test(qa || '')) { const { exportRange } = await import('./export/Exporter.js'); clipRange = exportRange({ total: app.store.duration, duration: +qa.slice(4), start: 'drop', analysis: app.analysis, trimStart: app.store.project.audio?.trimStart || 0 }); clipFade = 0.8; console.log('[selftest] tramo', JSON.stringify(clipRange)); }
    const r = await app.exporter.run({ fadeOut: clipFade, width: parseInt(qw, 10) || 540, height: parseInt(qh, 10) || 960, fps: parseInt(qfps, 10) || 30, codec: qcodec || 'h264', encoder: qenc || 'cpu', pixfmt: qpix || undefined, quality: 'normal', audioBitrate: 192, fileName: name, folder, range: clipRange || [Number.isFinite(parseFloat(qa)) ? +qa : 10, Number.isFinite(parseFloat(qb)) ? +qb : 14] });
    done({ ok: true, caps, ...r });
  } catch (e) { done({ ok: false, error: String(e.stack || e) }); }
}
export default app;
