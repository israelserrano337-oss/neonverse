# Etiquetas de la vista previa en iPhone: pequeñas, se quitan y vuelven al tocar la imagen, se recuerda al abrir de nuevo
# y los avisos de trabajo (analizando, leyendo tramo) se ven aunque estén quitadas.
import asyncio, os, subprocess, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('QA_OUT', '/tmp/qa')
VISIBLES = "[...document.querySelectorAll('#hud span')].filter((s) => s.textContent && s.offsetParent).map((s) => s.textContent)"
TAPA = """(() => { const f = document.getElementById('stage-frame').getBoundingClientRect(); let a = 0;
  for (const s of document.querySelectorAll('#hud span')) { if (!s.textContent || !s.offsetParent) continue; const r = s.getBoundingClientRect(); a += r.width * r.height; }
  return +(100 * a / (f.width * f.height)).toFixed(1); })()"""
async def main():
    os.makedirs(OUT, exist_ok=True)
    srv = subprocess.Popen(['node', os.path.join(ROOT, 'scripts/serve.mjs'), '--port', '5197'], stdout=subprocess.DEVNULL); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            ctx = await b.new_context(**{k: v for k, v in p.devices['iPhone 15'].items() if k != 'default_browser_type'}, bypass_csp=True)
            page = await ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            async def abre():
                await page.goto('http://localhost:5197/index.html')
                await page.wait_for_function('window.neon && window.neon.engine', timeout=30000)
            await abre()
            await page.evaluate("async () => { const p = await (await fetch('examples/demo-neon-techno.neonverse')).json(); await window.neon.importProjectData(p); }")
            await page.wait_for_function('!window.neon.analysis.synthetic', timeout=60000)
            await page.tap('.nav-btn[data-section="timeline"]')
            await page.evaluate('window.neon.player.seek(9); window.neon.player.play()') # en marcha, con la imagen de verdad
            await page.wait_for_function("document.getElementById('hud-bpm').textContent && document.getElementById('hud-fps').textContent", timeout=30000)
            await page.wait_for_timeout(2500); antes = await page.evaluate(VISIBLES); tapa = await page.evaluate(TAPA)
            await page.screenshot(path=f'{OUT}/hud-con.png')
            await page.tap('#view'); await page.wait_for_timeout(300)
            sin = await page.evaluate(VISIBLES); aviso = await page.evaluate("document.getElementById('toast').textContent")
            await page.evaluate("window.neon.hudNotice('ANALIZANDO 40%')"); await page.wait_for_timeout(600)
            trabajo = await page.evaluate(VISIBLES)
            await page.evaluate("window.neon.hudNotice('')")
            await page.wait_for_timeout(3200); await page.screenshot(path=f'{OUT}/hud-sin.png')
            await page.evaluate("window.neon.prefs.startup = 'new'; window.neon.savePrefs()") # que no pregunte por el último proyecto
            await abre(); recuerda = await page.evaluate("document.getElementById('hud').classList.contains('off')")
            await page.tap('#view'); vuelve = not await page.evaluate("document.getElementById('hud').classList.contains('off')")
            print('con etiquetas:', antes, f'tapan {tapa} % de la imagen'); print('tras tocar:', sin, '· aviso:', aviso)
            print('trabajando:', trabajo, '· al abrir de nuevo sigue oculto:', recuerda, '· otro toque las devuelve:', vuelve, '· errores:', errs)
            assert len(antes) >= 3 and tapa < 12 and sin == [] and trabajo == ['ANALIZANDO 40%'] and recuerda and vuelve and not errs
            print('OK'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
