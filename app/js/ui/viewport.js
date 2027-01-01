// iPhone, app de la pantalla de inicio: desde iOS 26 la ventana puede medir menos que la pantalla (justo lo que ocupa
// la barra de estado) y abajo queda una franja donde la página no puede dibujar, solo se ve su color de fondo.
// Ahí ya cae la raya de inicio del iPhone, así que el menú no necesita dejarle sitio otra vez: se recuperan ~34 puntos
// para los controles y la franja toma el color del menú. Si no hay franja, no cambia nada.
//
// Arriba, iOS 26 difumina lo que queda bajo la barra de estado y unos 40 puntos más. Solo pasa en las instalaciones hechas
// con «black-translucent» (la página empieza detrás de la barra) y la página no lo puede quitar: WebKit solo cambia el
// difuminado por un color liso cuando la página empieza debajo. iOS lee esa etiqueta al instalar; ya no está en index.html,
// así que las instalaciones nuevas no lo tienen y las antiguas bajan un poco los botones.

/** Alto de la franja en puntos (0 si no la hay). */
export function missingStrip({ standalone, portrait, screenH, innerH, safeTop }) {
  const d = screenH - innerH;
  return standalone && portrait && safeTop >= 20 && Math.abs(d - safeTop) <= 4 ? d : 0;
}

/** ¿Difumina iOS la barra de arriba? (instalación antigua, en vertical, iOS 26 o posterior) */
export function topHaze({ ios, glass, portrait, safeTop }) { return !!(ios && glass && portrait && safeTop >= 20); }

export function readViewport() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;width:0;height:env(safe-area-inset-top,0px)';
  document.body.append(probe);
  const safeTop = probe.offsetHeight;
  probe.remove();
  const portrait = innerHeight >= innerWidth;
  return {
    standalone: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, portrait, safeTop,
    screenW: Math.min(screen.width, screen.height), screenH: portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height),
    innerW: innerWidth, innerH: innerHeight,
    ios: navigator.standalone === true, glass: !!window.CSS?.supports?.('animation-timeline: scroll()'), // llegó a Safari con iOS 26
  };
}

/** Marca la página cuando hay franja o difuminado (la hoja de estilos hace el resto) y lo repasa al girar o volver a la app. */
export function watchViewport(read = readViewport) {
  const check = () => {
    const v = read(), c = document.documentElement.classList;
    c.toggle('strip', missingStrip(v) > 0); c.toggle('haze', topHaze(v));
  };
  check();
  addEventListener('resize', check);
  addEventListener('orientationchange', () => setTimeout(check, 400));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(check, 200); });
  return check;
}
