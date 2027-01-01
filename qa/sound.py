# Sonido en iPhone emulado: mide la señal que llega a los altavoces al cargar canciones, al volver de segundo plano
# y con el botón «¿No se oye?» (reinicio y salida alternativa). El silencio de iOS en sí solo se puede ver en un iPhone.
import asyncio, math, os, struct, subprocess, tempfile, time, wave
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ESPIA = """(() => { const c = AudioNode.prototype.connect; window.__an = []; window.__els = [];
  AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode) { const an = this.context.createAnalyser(); c.call(this, an); window.__an.push(an); } return c.call(this, d, ...a); };
  const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!window.__els.includes(this)) window.__els.push(this); return pl.call(this); }; })()"""
MIDE = """async () => { const n = window.neon, t0 = n.player.time; let m = 0; for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 60));
    for (const an of window.__an) { if (an.context.state !== 'running') continue; const b = new Float32Array(2048); an.getFloatTimeDomainData(b); for (const v of b) m = Math.max(m, Math.abs(v)); } }
  const el = window.__els.some((e) => !e.paused && e.currentTime > 0 && !e.muted);
  return { web: +m.toFixed(2), elemento: el, avanza: +(n.player.time - t0).toFixed(2), t: n.player.time, salida: n.player.route, info: n.soundInfo() }; }"""
def tono(path, f):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
        w.writeframes(b''.join(struct.pack('<h', int(20000 * math.sin(2 * math.pi * f * i / 22050) * (1 if i % 11025 < 4000 else .2))) for i in range(22050 * 20)))
async def main():
    srv = subprocess.Popen(['node', os.path.join(ROOT, 'scripts/serve.mjs'), '--port', '5202'], stdout=subprocess.DEVNULL); time.sleep(0.8)
    tmp = tempfile.mkdtemp(); files = [os.path.join(tmp, f'c{i}.wav') for i in range(3)]
    for i, f in enumerate(files): tono(f, 220 * (i + 1))
    ok = True
    def ver(c, t, r):
        nonlocal ok; ok &= bool(c); print('bien ' if c else 'FALLO', t, {k: v for k, v in r.items() if k != 't'})
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            ctx = await b.new_context(**{k: v for k, v in p.devices['iPhone 15'].items() if k != 'default_browser_type'}, bypass_csp=True)
            await ctx.add_init_script(ESPIA)
            page = await ctx.new_page(); errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            await page.goto('http://localhost:5202/index.html')
            await page.wait_for_function('window.neon && window.neon.engine', timeout=30000)
            for i, f in enumerate(files):
                old = await page.evaluate('window.neon.store.project.audio?.mediaId || ""')
                await page.set_input_files('input[type=file][accept*=audio]', f)
                await page.wait_for_function('(o) => window.neon.store.project.audio && window.neon.store.project.audio.mediaId !== o', arg=old, timeout=40000)
                await page.tap('#btn-play'); await page.wait_for_timeout(400)
                r = await page.evaluate(MIDE); ver(r['web'] > .1 and r['avanza'] > .4, f'canción {i + 1}', r)
                if i < 2: await page.tap('#btn-play')
            # segundo plano y vuelta: el siguiente toque estrena contexto sin perder la posición
            n = await page.evaluate("(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); return [window.__an.length, window.neon.player.time]; })()")
            await page.tap('.nav-btn[data-section="music"]'); await page.wait_for_timeout(500)
            r = await page.evaluate(MIDE); m = await page.evaluate('window.__an.length')
            ver(m > n[0] and r['web'] > .1 and 0 < r['t'] - n[1] < 4, 'tras volver de segundo plano y tocar', r)
            boton = page.get_by_text('¿No se oye?')
            await boton.click(); await page.wait_for_timeout(500); r = await page.evaluate(MIDE); ver(r['web'] > .1 and r['salida'] == 'web', 'botón, primera vez', r)
            await boton.click(); await page.wait_for_timeout(700); r = await page.evaluate(MIDE); ver(r['elemento'] and r['salida'] == 'element' and r['avanza'] > .4, 'botón, segunda vez (salida alternativa)', r)
            await page.tap('#btn-play'); await page.wait_for_timeout(200); r = await page.evaluate(MIDE); ver(not r['elemento'] and r['avanza'] == 0, 'pausa en la salida alternativa', r)
            await page.tap('#btn-play'); await boton.click(); await page.wait_for_timeout(500); r = await page.evaluate(MIDE); ver(r['web'] > .1 and not r['elemento'] and r['salida'] == 'web', 'botón, tercera vez (normal)', r)
            await page.evaluate("document.getElementById('toast').textContent"); 
            if os.environ.get('QA_OUT'): await boton.scroll_into_view_if_needed(); await page.screenshot(path=os.environ['QA_OUT'] + '/sonido.png')
            ver(not errs, 'sin errores', {'errores': errs}); print('TODO OK' if ok else 'FALLOS'); await b.close(); assert ok
    finally: srv.terminate()
asyncio.run(main())
