# Fotos que cambian en cada golpe (Beat-Sync), como en un vídeo real: la entrada con zoom no puede ser un destello
# (un retrato claro sobre fondo oscuro llena el cuadro de golpe) y la foto tiene que llegar siempre a los bordes.
import asyncio, os, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUERTO = str(5203 + os.getpid() % 90)
FOTOS = """() => ['retrato-a', 'retrato-b', 'lisa'].map((n, i) => { const c = document.createElement('canvas'); c.width = 540; c.height = 960; const x = c.getContext('2d');
  if (n === 'lisa') { x.fillStyle = '#b0a8a0'; x.fillRect(0, 0, 540, 960); }
  else { x.fillStyle = '#12141a'; x.fillRect(0, 0, 540, 960); x.fillStyle = i ? '#f0d0b0' : '#e8dcd4'; x.beginPath(); x.ellipse(270, 470, 200, 330, 0, 0, 7); x.fill(); x.fillStyle = '#3a2620'; for (const k of [180, 360]) x.fillRect(k - 30, 400, 60, 22); x.fillRect(200, 640, 140, 26); }
  return [n + '.png', c.toDataURL('image/png').split(',')[1]]; })"""
MIDE = """async ([modo, seda, t0, seg]) => { const n = window.neon, E = n.engine, pr = n.store.project, { evaluate } = await import('./js/timeline/model.js'), W = 180, H = 320, gl = E.renderer.getContext(), b = new Uint8Array(W * H * 4);
  const todas = window.__fotos || (window.__fotos = pr.photos.slice()); pr.photos = modo === 'lisa' ? todas.slice(2) : todas.slice(0, 2);
  for (const k in pr.timeline.tracks) pr.timeline.tracks[k] = [];
  if (seda) pr.timeline.tracks.particles = [{ id: 'sd', track: 'particles', type: 'silk', start: 0, dur: 600, params: { glow: 1, opacity: 1, every: 4 } }];
  n.exporting = true; for (const f of pr.photos) await n.ensurePhoto(f); E.setCanvasSize(W, H); const l = []; let hueco = 0, peor = 0;
  for (let i = 0; i < seg * 30; i++) { const t = t0 + i / 30;
    E.render({ t, comp: evaluate(pr, t), project: pr, audioFor: n.audioFor(t), quality: n.qualityFor('export'), width: W, height: H, target: null }); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b);
    let s = 0; const Y = (k) => 0.2126 * b[k] + 0.7152 * b[k + 1] + 0.0722 * b[k + 2]; for (let k = 0; k < b.length; k += 4) s += Y(k); l.push(s / (W * H));
    if (modo === 'lisa') { let h = 0; for (let y = 0; y < H; y += 4) for (const x of [0, 1, W - 2, W - 1]) if (Y((y * W + x) * 4) < 40) h++; for (let x = 0; x < W; x += 4) for (const y of [0, 1, H - 2, H - 1]) if (Y((y * W + x) * 4) < 40) h++; if (h) hueco++; peor = Math.max(peor, h); } }
  const d = (s) => { let m = 0; for (let i = s; i < l.length; i++) m = Math.max(m, Math.abs(l[i] - l[i - s])); return +m.toFixed(1); };
  return { salto1: d(1), salto3: d(3), media: +(l.reduce((a, b) => a + b) / l.length).toFixed(1), sinCubrir: hueco, peor }; }"""
async def main():
    srv = subprocess.Popen(['node', os.path.join(ROOT, 'scripts/serve.mjs'), '--port', PUERTO], stdout=subprocess.DEVNULL); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            page = await (await b.new_context(bypass_csp=True)).new_page()
            await page.goto('http://localhost:' + PUERTO + '/index.html')
            await page.wait_for_function('window.neon && window.neon.engine', timeout=30000)
            await page.evaluate("async () => { const p = await (await fetch('examples/demo-neon-techno.neonverse')).json(); await window.neon.importProjectData(p); window.neon.store.project.photos = []; }")
            await page.wait_for_function('!window.neon.analysis.synthetic', timeout=60000)
            import base64
            for nombre, datos in await page.evaluate(FOTOS):
                n = await page.evaluate('window.neon.store.project.photos.length')
                await page.set_input_files('input[type=file][accept*=image]', {'name': nombre, 'mimeType': 'image/png', 'buffer': base64.b64decode(datos)})
                await page.wait_for_function('(n) => window.neon.store.project.photos.length > n', arg=n, timeout=20000)
            ok = True
            for tr in (sys.argv[1:] or ['zoom', 'flash', 'rgbglitch', 'cut', 'crossfade']):
                await page.evaluate("(tr) => { const a = window.neon; a.bsMode('kick'); Object.assign(a.store.project.beatSync, { enabled: true, transition: tr, look: 'full' }); }", tr)
                r = await page.evaluate(MIDE, ['retratos', tr == 'zoom', 8, 3]); e = await page.evaluate(MIDE, ['lisa', False, 8, 3])
                bien = r['salto1'] < 20 and r['salto3'] < 25 and r['media'] > 40 and e['sinCubrir'] == 0; ok &= bien
                print(f"{'bien ' if bien else 'FALLO'} {tr:10s} salto {r['salto1']} / {r['salto3']} · brillo {r['media']} · fotogramas con borde sin cubrir {e['sinCubrir']} (peor {e['peor']})")
            print('TODO OK' if ok else 'FALLOS'); await b.close()
            assert ok
    finally: srv.terminate()
asyncio.run(main())
