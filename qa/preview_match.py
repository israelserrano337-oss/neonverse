# Fluido, humo, metal y seda tienen que brillar lo mismo en la vista previa (180 px de ancho) que en el vídeo (1080 px).
import asyncio, os, subprocess, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIDE = """([tipo, W]) => { const n = window.neon, E = n.engine, pr = n.store.project, H = W * 16 / 9, y = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  n.exporting = true; E.setCanvasSize(W, H);
  const A = { photos: [], tunnels: [], meshes: [], equalizers: [], particles: [{ id: 'm', type: tipo, params: {}, start: 0, dur: 1e9 }] };
  E.render({ t: 9.4, comp: { A, B: null, transition: null, progress: 0, lighting: { current: null, previous: null }, effects: [] }, project: pr, audioFor: n.audioFor(9.4), quality: n.qualityFor('export'), width: W, height: H, target: null });
  y.drawImage(E.canvas, 0, 0, 36, 64); const d = y.getImageData(0, 0, 36, 64).data; let m = 0;
  for (let i = 0; i < d.length; i += 4) m += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return m / 2304; }"""
async def main():
    srv = subprocess.Popen(['node', os.path.join(ROOT, 'scripts/serve.mjs'), '--port', '5199'], stdout=subprocess.DEVNULL); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            page = await (await b.new_context(bypass_csp=True)).new_page()
            await page.goto('http://localhost:5199/index.html')
            await page.wait_for_function('window.neon && window.neon.engine', timeout=30000)
            await page.evaluate("async () => { const p = await (await fetch('examples/demo-neon-techno.neonverse')).json(); await window.neon.importProjectData(p); }")
            await page.wait_for_function('!window.neon.analysis.synthetic', timeout=60000)
            ok = True
            for tipo in ['fluid', 'smoke', 'metal', 'silk']:
                v = [await page.evaluate(MIDE, [tipo, w]) for w in (180, 1080)]
                good = v[0] > 2 and max(v) / min(v) < 1.25; ok &= good
                print(f"{tipo:6s} {'OK ' if good else 'MAL'} vista previa {v[0]:.1f} · vídeo {v[1]:.1f}")
            print('TODO OK' if ok else 'FALLOS'); await b.close()
            assert ok
    finally: srv.terminate()
asyncio.run(main())
