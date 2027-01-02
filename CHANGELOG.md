# Cambios

## 2.18.2 — 02-01-2027
- **Tocar un modo de Beat-Sync vale siempre para toda la canción**, suene o no. Antes, si sonaba, solo valía desde ese instante: el principio del vídeo seguía con el modo anterior sin que se notara. Para cambiar de modo a mitad de canción está «Grabar cambios de modo mientras suena (avanzado)», apagado al abrir la app.
- **Ahora sí: los proyectos con AUTO KICK pasan a AUTO RITMO.** La 2.18.1 dejaba fuera los que tenían otros modos grabados más adelante. Pasa una sola vez, con aviso; si luego eliges AUTO KICK, se respeta. Los proyectos con otros modos no cambian.
- **Se ve qué modo llevará el vídeo.** El Exportador dice el modo de las fotos y cuántos cambios habrá, y Beat-Sync avisa si hay cambios de modo grabados y dónde empiezan.

## 2.18.1 — 02-01-2027
- **Exporta y se ve más rápido.** La 2.18.0 bajó de 55 a 37 FPS al exportar en un iPhone. Con fotos, aro y escenario, cada fotograma cuesta ahora casi la mitad que en la 2.18.0 y menos que en la 2.17.0, con la misma imagen. Los haces y el humo se pintan en una pasada pequeña, las ondas del aro solo donde brillan y el color de las barras una vez por barra.
- **Las fotos cuestan mucho menos en cualquier proyecto.** Se dibujaban con 18 000 triángulos que solo usa el efecto «Profundidad», y cada punto recorría los 13 filtros aunque no hubiera ninguno puesto.
- **AUTO RITMO también en los proyectos de antes.** Los que seguían en AUTO KICK pasan solos, una vez, a AUTO RITMO, con un aviso. Si luego eliges AUTO KICK, se respeta.
- **Con la música parada, el modo de Beat-Sync vale para toda la canción.** Antes solo cambiaba desde el punto donde estaba el cursor y el principio seguía igual. Mientras suena, sigue quedando grabado desde ese instante.
- **Aro más suave cuando vuelven los graves:** ya no se enciende entero casi de golpe tras una pausa.

## 2.18.0 — 02-01-2027
- **Fotos siempre al ritmo: modo nuevo «AUTO RITMO».** Cambia justo en el pulso, más deprisa en lo fuerte y más despacio en lo tranquilo, y nunca se queda parado: como mucho un compás. «Cuántos cambios» lo hace más tranquilo o más rápido. Es el modo de los proyectos nuevos; en los ya creados, tócalo en Fotografías → Beat-Sync.
- **Tempo bien medido en dembow, reguetón, trap, funk y afro.** Estos ritmos confundían a la app: una canción a 125 salía como 100 y los pulsos caían a contratiempo. Ahora el tempo se comprueba con el compás entero y los pulsos van en una rejilla exacta.
- **Detector de bombos nuevo.** En ritmos de prueba encontraba 6 de cada 10 y ahora 98 de cada 100, sin confundirlos con la caja ni con el bajo. Mejora todo lo que late con el bombo.
- **Aro de barras rehecho.** 64 bandas en vez de 32, medidas cada una contra sí misma, con subida rápida y caída con gravedad. Las alturas se calculan una vez por canción, así que no tiemblan y el vídeo sale igual que la vista previa. Con cada bombo el aro late y lanza una onda. Tapa menos la foto.
- **Más aspectos del aro:** tubos, bloques LED, líneas finas o puntos; graves abajo, arriba, en cuatro lados o vuelta completa; de 60 a 240 barras; color alrededor, por altura, por zonas, que gira o que cambia con cada bombo; giro, caída y fuerza del golpe.
- **Los ecualizadores tienen sus propios colores** («Colores del ecualizador»): 17 juegos hechos y tres colores a tu gusto, aparte de la paleta del proyecto. El escenario también («Colores de las luces»).
- **Escenario con ocho juegos de luces:** barrido, abanico, cruce, ola, persecución, golpe de bombo, ecualizador de luz y todos al aro. Los focos cambian de postura en cada pulso. En automático cambian cada cuatro compases según la fuerza de la canción. Además, focos en el techo, humo en los haces, cinco repartos de color y suelo con aros, ondas del bombo o pista LED.

## 2.17.0 — 02-01-2027
- **Nuevo ecualizador: aro de barras.** Barras hacia fuera y hacia dentro de un aro, iguales a los dos lados, con cuadritos que saltan con cada pico y caen despacio, y chispas alrededor. Los graves quedan abajo y siguen el bombo. Se ve también por encima de las fotos.
- **Nuevo fondo: escenario con focos** (Túneles 3D). Focos que barren, suelo que los refleja, aros de luz en el suelo y cuadros y confeti en el aire. «Densidad» cambia el número de focos y «Grosor», el ancho del haz. Con el aro delante, el suelo también refleja el aro.
- **Montaje en un toque** (Ecualizadores → Aro de barras): «Ponerlo en el escenario», «Fotos dentro del aro» y «Blanco, rosa y rojo». Se puede deshacer.
- **Paleta nueva «Blanco · Rosa · Rojo».** No entra en el cambio automático de paletas, así que los proyectos ya creados no cambian. El Auto Director todavía no usa el aro ni el escenario.

## 2.16.1 — 02-01-2027
- **Fotos al ritmo sin destello.** Al entrar una foto con zoom en cada golpe, una cara clara llenaba el cuadro y toda la imagen se aclaraba de un fotograma al siguiente (hasta 31 de 255 en un vídeo del iPhone). Ahora la luz se iguala con la parte de la foto que se ve: el zoom se nota igual, pero sin destello.
- **Sin franjas en los bordes.** Con el vaivén de la cámara o un giro, la foto a pantalla completa dejaba ver unos píxeles del fondo a un lado. Ahora crece lo justo para cubrir siempre el cuadro. El glitch tampoco deja huecos negros.

## 2.16.0 — 02-01-2027
- **Nueva visual: seda de neón** (Mallas → Partículas). Cintas de tela finísima que la corriente abre, ondula y pliega en cada golpe, con brillo por zonas como la seda. Es luz, como el fluido: deja ver las fotos. «Tamaño» cambia el grosor de los hilos, «Dispersión» el de las cintas y «Remolinos» cuánto ondulan.
- El Auto Director también la usa, sobre todo en trance, cosmic y electric dreams. Los proyectos ya creados no cambian.

## 2.15.1 — 01-01-2027
- **iPhone: música sin sonido.** iOS puede dejar mudo el motor de audio de una app de la pantalla de inicio aunque la canción avance y la imagen siga el ritmo. Ahora la app estrena motor de audio al darle al play tras cargar una canción y en el primer toque al volver de segundo plano, sin perder la posición.
- **Nuevo botón «¿No se oye? Reactivar sonido»** (Música → Reproductor). La primera vez reinicia el sonido; si se pulsa otra vez seguida, cambia a una salida alternativa, que se recuerda. Debajo se ve el estado del sonido.
- Si el volumen de la app está a cero, avisa al darle al play.

## 2.15.0 — 01-01-2027
- **iPhone: vista previa despejada.** Las etiquetas (sección, BPM y FPS) son ahora texto pequeño sin recuadros: en vertical ocupan el 9 % de la imagen en lugar del 46 %. «ESTUDIO» y la resolución ya no salen en el móvil.
- **Toca la imagen para quitar las etiquetas**, y otra vez para que vuelvan; también en el ordenador. Se recuerda al abrir de nuevo. Los avisos de trabajo («ANALIZANDO…», «LEYENDO TRAMO…») se ven siempre.
- **Corregido: el vídeo exportado brilla igual que la vista previa** en fluido, humo y metal. El resplandor sumaba más luz cuanto mayor era la resolución: a 1080p el humo salía unas 4 veces más claro que en pantalla, y el fluido el doble.

## 2.14.0 — 01-01-2027
- **Nueva visual «Metal líquido»** (Mallas → Partículas): la misma corriente que el fluido y el humo, pero como cromo que refleja los colores de la paleta. Es opaco, así que destaca también sobre fotos claras. «Dispersión» le da más o menos ondas.
- **Humo de neón más claro**, sobre todo en las partes flojas de la canción y en los azules y violetas.
- **El Auto Director también usa el metal líquido**, menos sobre fotos y ecualizadores, donde taparía lo que hay debajo.
- **iPhone: barra de arriba nítida.** iOS 26 difumina lo que queda justo bajo la barra de estado. Los botones bajan 18 puntos, hasta donde ya se leen bien. En instalaciones nuevas no hace falta: se ha quitado la etiqueta que lo provocaba y la página empieza debajo de la barra de estado (iOS la lee al añadir la app a la pantalla de inicio, así que las instalaciones que ya existen siguen igual).

## 2.13.0 — 01-01-2027
- **Nueva visual «Humo de neón»** (Mallas → Partículas): la misma corriente que el fluido, pero en tinta suave con volumen y bordes encendidos. Sirve sola o encima de las fotos. «Dispersión» decide cuánto se deshilacha.
- **El Auto Director usa el fluido y el humo**: al menos en una escena de cada vídeo, donde la música suena fuerte, y nunca en dos seguidas. El túnel y la malla quedan de fondo; sobre fotos y ecualizadores va más transparente. Con «Densidad de partículas» a cero no salen.
- **Estudios: lo que eliges se queda solo.** Al entrar en Mallas sigue habiendo un ejemplo, pero desaparece al elegir un estilo. La ✕ quita la capa de verdad (antes volvía a aparecer otra).
- **iPhone: menos hueco bajo el menú.** iOS deja la ventana 59 puntos más corta que la pantalla; la app reservaba además sitio para la raya de inicio, que ya cae fuera. Se recuperan unos 34 puntos y la franja toma el color del menú. En Ajustes → Estabilidad se ven las medidas.

## 2.12.0 — 01-01-2027
- **Nueva visual «Fluido de partículas»** (Mallas → Partículas): en los golpes de la canción estallan manchas de luz en espejo y miles de trazos se van con la corriente. Sirve sola o **encima de las fotos**, usa tu paleta (o «Arcoíris») y se exporta igual que se ve.
- Controles propios: golpes por ráfaga, espejos (cuatro, dos o ninguno), remolinos, duración de la luz y variación. Solo salen con este estilo.
- La luz entra de forma gradual y baja sola cuando se enciende media pantalla: el mayor salto de brillo medido es de 8,3 por fotograma (límite 20), y nunca hay más de tres ráfagas por segundo.
- El Auto Director todavía no la elige.

## 2.11.2 — 01-01-2027
- **La paleta elegida ya no queda teñida por los filtros del Auto Director.** Al elegir una paleta se quitan sus filtros que cambian el color (Cyberpunk, Synthwave, Electric Blue, Ultraviolet y Thermal Vision); con «Synthwave» solo quedaba un 33 % de los colores elegidos. Se mantienen los de brillo y contraste y los filtros que añades tú. Se puede deshacer, y al generar el vídeo de nuevo vuelven.
- Regenerar una sola escena conserva también los filtros de cada sección tal como estén.

## 2.11.1 — 01-01-2027
- **Corregido: la paleta elegida no se aplicaba al vídeo generado.** El Auto Director crea clips de luz con su propia paleta en cada sección, que cubren todo el vídeo y tapaban la del panel Paletas. Ahora, al tocar una paleta, editar un color o activar «Cambio automático», se aplica a todo el vídeo (se puede deshacer). Los clips de luz que añades tú conservan la suya, y cada clip de luz puede elegir «La del proyecto». Al generar el vídeo de nuevo vuelven las paletas por sección.
- **Corregido: las listas y los interruptores no guardaban lo elegido** en Paletas (Degradado, Dirección, Cambio automático) ni al editar clips, fotos y transiciones.
- **Los ecualizadores siguen tu paleta por defecto.** «Hielo y oro (original)» sigue disponible en Color. Los vídeos ya generados conservan el color que tuviera cada ecualizador.
- Regenerar una sola escena ya no restablece las paletas del resto del vídeo.
- **Corregido: la app instalada podía quedarse en la versión anterior** si se actualizaba en los 10 minutos siguientes a otra descarga.

## 2.11.0 — 28-12-2026
- **«Fin de Año 2027» sigue la canción.** Los láseres cambian en cada tiempo (y de dibujo cada 4 compases); ecualizador circular y pantallas con el espectro; ondas, chorros de chispas y golpe de cámara con el bombo; un fuego artificial estalla en el golpe (más seguidos en los tramos fuertes); el público, el título y el año saltan al ritmo; confeti en los estribillos. La secuencia ya no se repite cada 12 s.

## 2.10.0 — 27-12-2026
- **Nueva escena «Fin de Año 2027»** en Túneles 3D: anillo de fuego con corona, escenario con láseres, público que salta a compás, título dorado (tres mensajes), fuegos artificiales y «2027» en el cielo. En un clip, la secuencia empieza con el clip (8 s; después siguen los fuegos). «Velocidad» la acelera o frena. El Auto Director no la elige solo.

## 2.9.7 — 20-12-2026
- **Menos saltos de brillo en cada bombo.** Con el Reactor y la canción del vídeo del iPhone, a 60 FPS, el mayor salto entre fotogramas baja de 33,2 a 9,9 (el límite es 12,5). El pulso del bombo pasaba de 0 a 1 en un fotograma, y el ecualizador Reactor (y otros) encendía media pantalla de golpe. Ahora sube durante los 0,1 s anteriores al golpe y tiene el pico justo en el golpe, así que sigue cayendo a tiempo. Todo lo que se mueve con el bombo empieza a crecer un poco antes.
- **Transiciones entre escenas más largas.** El fundido de «corte suave» dura ahora 2 golpes (0,5–0,8 s); antes duraba 1 golpe (0,36 s a 165 BPM). Mínimos nuevos: 0,3 s para los glitch y 0,9 s para el resto, salvo que la escena sea más corta.

## 2.9.6 — 20-12-2026
- **La app muestra su número de versión**: en la pantalla de carga, en la barra superior (también en iPhone), en Ajustes → Sistema y en el título de la pestaña.
- **El MP4 lleva la versión en el nombre** (`neonverse-video-60s-v2.9.6.mp4`), para saber con qué versión se hizo cada vídeo.
- `scripts/build-web.mjs` genera `app/js/version.js` a partir de `package.json`; una prueba comprueba que coinciden.

## 2.9.5 — 20-12-2026
- **Túneles más tenues sobre una foto a pantalla completa de fondo** (opacidad ×0,7 y brillo ×0,85). Sus líneas, sumadas encima, cruzaban la cara; en un vídeo del iPhone, el final quedaba cargado y era donde más saltaba el brillo.

## 2.9.4 — 20-12-2026
- **Corregido: el vídeo perdía el ritmo en los redobles.** Al cambiar la foto «en cada golpe», el Auto Director tomaba los golpes con una separación mínima de ~0,42 s y se quedaba con el primero que llegaba. Cuando la canción hace un redoble (golpes cada 0,17 s), los cambios caían a destiempo, cada 0,25–0,3 s, y dejaban huecos. Ahora el cambio solo cae en un tiempo de la canción donde suena un golpe, y justo en ese golpe.

## 2.9.3 — 20-12-2026
Tras revisar el segundo MP4 del iPhone (60 s): sin tramos vacíos ni pantalla negra, fotos enmarcadas limpias. Quedaba una escena (31–37 s) con una foto a pantalla completa y un ecualizador encima: sus barras pasaban por la cara y subían el brillo de toda la imagen en cada bombo.
- **Con ecualizador, las fotos del Auto Director van siempre enmarcadas y delante**: la cara queda limpia y el ecualizador asoma alrededor del marco.

## 2.9.2 — 20-12-2026
Tras revisar el MP4 original exportado en el iPhone (1080×1920, 60 FPS, 45 s):
- **Corregido: el ecualizador tapaba la cara.** Las fotos «Delante del 3D» se dibujaban debajo del ecualizador y de las mallas. Ahora quedan encima, y el ecualizador asoma alrededor del marco. Las partículas siguen encima, como destellos.
- **Sin tramos vacíos:** con fotos en el proyecto, el Auto Director no deja más de 8 s seguidos sin ninguna (en el vídeo hubo 15 s solo con líneas de luz sobre negro). Si una escena se queda solo con un túnel disperso (líneas, láser, partículas), se le añade una capa de partículas.
- Con ecualizador, el director no pone fotos a pantalla completa delante (lo taparían entero).

## 2.9.1 — 20-12-2026
Ajustes tras revisar un vídeo real exportado en el iPhone (60 s, 60 FPS):
- **Cambios de foto sin destellos.** Cuando la foto nueva no tapa toda la pantalla (con marco, mezcla aditiva u otra capa), la anterior se apaga en la misma ventana en que entra la nueva. Antes seguía al 100 % hasta su último fotograma y desaparecía de golpe, o las dos coincidían casi al 90 % y la imagen se aclaraba.
- **Cambios al golpe más suaves:** fundido de 0,15 s centrado en el golpe (antes 0,1 s), también en el pase al ritmo y en Beat-Sync; el destello de impacto sube en 3 fotogramas en lugar de en uno; brillo de las fotos igualado del todo.
- **Fotos con ecualizador:** la foto de fondo va más tenue y el ecualizador baja su núcleo luminoso y su brillo; su halo formaba una banda blanca sobre las caras.
- La distorsión del director es más suave (las caras se reconocen) y la primera foto de cada escena entra en 0,25 s como mínimo.
- Nuevo control por foto: «Luz de la foto en la escena».

## 2.9.0 — 20-12-2026
- **Corregido: las fotos del Auto Director no se veían.** Beat-Sync (activado al añadir las primeras fotos) sustituía la pista de fotos y tapaba el 3D toda la canción. «Generar vídeo» lo pone en pausa y lo avisa.
- **Fotos mejor integradas:** marcos de tamaño fijo dentro del cuadro (las horizontales ya no se salen del 9:16), fotos horizontales en forma, sin fotos delante a pantalla completa en drops, menos mezcla aditiva y brillo igualado en todas.
- **iPhone:** lienzos de fotos liberados tras subirlos a la GPU, texturas de 1280 px en la vista previa del móvil y 2048 como máximo al exportar, capas de foto reutilizadas (sin tirones en cada cambio), resolución dinámica de la vista previa y sin `backdrop-filter` en móvil.
- **Visuales nuevas:** túneles Rejilla synthwave, Aurora boreal, Panal neón y Circuito; partículas Lluvia digital y Ondas al bombo (22 túneles y 10 estilos de partículas).
- **Corregido:** «Movimiento de cámara» en los túneles de shader y «Reacción musical» en las partículas no hacían nada.
- Informe completo y lo que queda por probar en el iPhone real: `docs/AUDITORIA-2.9.md`.

## 2.8.0 — 08-12-2026
- **Corregido: faltaba la música al final del vídeo.** El comando de FFmpeg llevaba `-shortest`, que en el FFmpeg 6.0 empaquetado recorta el final del audio (en un clip de 60 s se perdían los últimos 7 s). El audio ya va limitado al tramo con `-t`.
- **Exportación mucho más rápida.** 60 s a 1080×1920 y 60 FPS en un i5-5200U: de ~12 min a 1 min 48 s (de 5,3 a 33,4 fps).
  - Codificador «Automático» por defecto: Intel QuickSync si una codificación de prueba real funciona en el equipo; si no, el procesador. El panel indica cuál usará y el resultado cuál usó.
  - Cada fotograma se convierte a NV12 en la GPU (BT.601 rango limitado, como hacía FFmpeg) y se lee de forma asíncrona: 3,1 MB por fotograma en vez de 8,3 MB y sin conversión de color en el procesador. Anchos que no son múltiplo de 4: camino anterior (RGBA).
  - Los fotogramas van a FFmpeg desde un Worker por un MessagePort directo al proceso principal, con confirmación por fotograma (como mucho 2 pendientes: se respeta la contrapresión). Si FFmpeg se cae, la exportación termina con un error en vez de quedarse esperando.
  - En portátiles con dos gráficas se dibuja con la dedicada y la Intel queda libre para QuickSync. Para forzar la integrada: `--gpu=intel` o `NEONVERSE_GPU=intel`.
- La autoprueba (`--selftest-export`) usa su propia carpeta de datos: antes podía sobrescribir el autoguardado del proyecto real.
- Verificado: exportación de 60 s (vídeo y audio de 60,000 s, 3600 fotogramas, música hasta el final); fidelidad NV12 frente al camino anterior PSNR 38,8 dB (mínimo 37,75; la conversión de color sola: Y 71,6 dB frente a swscale); H.265, ancho 1078, cancelación y caída de FFmpeg a mitad.

## 2.7.0 — 15-11-2026
- **Sistema anticierres.** Antes de cada operación pesada (cargar música o fotos, abrir un proyecto, exportar) se autoguarda el proyecto y se deja una marca. Si la app se cierra a mitad (iOS sin memoria recarga la pestaña sin avisar), al volver aparece «Recuperación tras un cierre»: modo seguro (vista previa en «Rendimiento», sin guardarse en tus ajustes) y opciones «Abrir el proyecto», «Abrir sin la música» o «Empezar proyecto nuevo». Si se repite el cierre en el mismo paso, ya no se ofrece abrir con la música (evita bucles). Los errores de JavaScript se capturan y registran sin romper la interfaz; el contexto gráfico perdido se recupera y recarga las fotos. Registro en Ajustes → «Estabilidad».
- **Canciones largas (mezclas de 1 h o más) por tramos.** Por encima de 8 min o 60 MB en iPhone (20 min o 300 MB en el PC) ya no se decodifica la canción entera (≈1,3 GB por hora → cierre): se abre un selector para escuchar la mezcla en streaming y elegir el tramo (15 s a 5 min en iPhone, hasta 15 min en el PC). Solo se lee esa parte del archivo: MP3 por índice de tramas (con retardo LAME), M4A/AAC por la tabla de muestras (con lista de edición), WAV por rango de bytes y, para otros formatos, grabación en tiempo real del tramo. El proyecto guarda solo el tramo (WAV), no la mezcla.
- Proyectos antiguos que guardaban una mezcla larga entera: al abrirlos se pide el tramo en lugar de decodificarla.
- Verificado (`qa/long_song.py`, modo iPhone, mezcla de 70 min, tramo 50:05–51:05): MP3 CBR y VBR, M4A y WAV con 0 ms de error en el corte, ~2 s de carga y ~40-70 MB de memoria JS; Opus por grabación en tiempo real con 80 ms. `qa/crash_recovery.py`: cierre simulado → modo seguro y apertura sin música; proyecto antiguo → selector. 39 pruebas unitarias, humo sin errores, exportación sin fotos (navegador y escritorio).

## 2.6.0 — 15-11-2026
- **Corregido: el vídeo no llevaba túneles ni mallas** cuando la línea de tiempo no tenía clips 3D (la vista previa sí los mostraba, la exportación solo las fotos). Ahora las capas de los estudios combinadas (túneles + mallas + ecualizadores + partículas; un túnel por defecto si no hay ninguna) son el fondo de todo el vídeo. Vista previa = exportación en Windows e iOS. Las fotos ya no son necesarias para exportar.
- **Corregido: ya no se abre siempre el último proyecto y canción.** Al iniciar se pregunta «Continuar / Empezar proyecto nuevo»; en Ajustes → «Al iniciar la app»: Preguntar · Continuar el último · Empezar vacío.
- Fotos: interruptor «Mostrar las fotos en el vídeo» y botón «Quitar todas las fotos» (con Ctrl+Z se recuperan).
- Exportar: grupo «Contenido del vídeo» que indica qué saldrá en el vídeo, con accesos a cada estudio.
- Verificado: exportación sin fotos en navegador (WebCodecs) y escritorio (FFmpeg) con túnel + malla + ecualizador; 37 pruebas unitarias; barrido de seguridad 112/112; humo sin errores.

## 2.5.0 — 15-11-2026
- **Exportador: duración del vídeo 15 / 30 / 45 / 60 s** (o completo), empezando en el primer drop (un compás antes), en el principio o en el cursor; el tramo se encaja en el compás y se adelanta si no cabe. Fundido final del audio de 0,8 s (escritorio y navegador), nombre de archivo con la duración, botón «Previsualizar el tramo».
- **Sincronía con la batería en todas las visuales:** nuevas señales del análisis ligadas a los golpes reales (pulso de bombo, pulso de batería y «empujón» acumulado). Túneles que avanzan a empujones y laten en cada bombo, láseres que se abren y estiran, ecualizadores (núcleo, barras, órbitas y ondas de choque en cada bombo real), mallas que se levantan y laten, partículas que se expanden, chispas en cada bombo, fotos con zoom de impacto y leve empuje de cámara. Antes reaccionaban a la rejilla de tempo con una campana que empezaba antes del golpe.
- Medido (`qa/sync.py`): el movimiento llega 0-2 fotogramas tras el bombo en las 23 visuales medidas; en el vídeo exportado, el movimiento en los bombos pasa de 1,24 a 1,6 veces el del resto.
- Seguridad: brillo compensado al crecer las barras, sin acelerón en túneles que llenan la pantalla, transiciones que reparten el cambio de brillo en toda su duración; barrido 112/112 dentro de los límites.

## 2.4.0 — 15-11-2026
- **BEAT-SYNC PHOTO ENGINE PRO** (`app/js/beatsync/BeatSync.js`, módulo independiente): cambio de foto en cada bombo real (AUTO KICK, con opción de incluir la caja), o cada 1/2, 1 o 2 pulsos; el modo se cambia mientras suena y queda grabado en su instante. Botones NEXT / PREVIOUS (teclas N / B), cambio automático sí/no, sensibilidad, velocidad de transición, orden secuencial o aleatorio, 5 transiciones (corte, fundido cruzado, zoom dinámico, flash, RGB glitch).
- Reutiliza el análisis y el reloj de audio existentes (un solo AudioContext, sin analizadores nuevos); anti-rebote de 1/6 s; solo dos capas de foto reutilizadas (sin crear geometría en cada cambio); 2 µs de cálculo por fotograma.
- Se integra con un único gancho en la línea de tiempo (`setPhotoProvider`): motor 3D y exportador sin cambios. Es función pura del tiempo: el MP4 repite los cambios vistos.
- Detección de bombo mejorada: dominio grave frente a medios (distingue bombo de caja/palmada), «clic» en medios (descarta bajos) y umbral relativo a los golpes de cada canción.
- Al cargar el primer lote de fotos se activa Beat-Sync en AUTO KICK (el pase fijo sigue creándose como alternativa).

## 2.3.0 — 15-11-2026
- **Fotos en cada golpe de batería:** detección de golpes reales (bombo + caja, sin platillos; el bombo exige el «clic» de banda ancha para no confundirlo con un bajo). El pase de fotos cambia en cada golpe (modos: bombo y caja, solo bombo, solo golpes fuertes) y es el modo por defecto al cargar fotos.
- **Efecto de impacto** en cada cambio: zoom de impacto, glitch, RGB, sacudida, destello suave o variado; la foto nueva está completa justo en el golpe (fundido de 3 fotogramas adelantado).
- Igualación de brillo entre fotos en este modo y máximo de 4 cambios por segundo (≤ 2 destellos/s; WCAG 2.3.1 permite 3).
- Auto Director: en drops y subidas (con «cantidad de fotografías» ≥ 0,45) las fotos cambian en cada golpe con impacto.

## 2.2.0 — 14-11-2026
- **Ecualizadores 3D** (portados de «Reactor atómico · Ecualizador 3D»): **Reactor** (núcleo atómico, barras radiales en 13 niveles, órbitas y ondas de choque), **Púlsar** (esfera de 480 rayos), **Vórtice** (túnel de 24 anillos donde el espectro viaja al fondo) y **Matriz** (anillos de columnas).
- Nueva pista «Ecualizadores» en la línea de tiempo, sección de menú con estudio de capas, inspector, módulo de sincronía propio.
- Controles: tamaño, altura de barras, estela, velocidad, órbita de cámara, inclinación, núcleo, brillo, opacidad, color (paleta del proyecto, arcoíris o «Hielo y oro» original) y reacción.
- Versión determinista: el historial del espectro sale del análisis (la exportación coincide con la vista previa); limitador de brillo y envolventes suaves (barrido de seguridad 8/8).
- Auto Director: nuevo control «Ecualizadores 3D», preferencias por perfil y túnel atenuado cuando el ecualizador protagoniza la escena.

## 2.1.0 — 14-11-2026
- **iPhone sin PC:** versión web lista para GitHub Pages (`npm run build:web` → `dist-web/`, flujo `.github/workflows/pages.yml`), funciona sin conexión (service worker) y se instala en la pantalla de inicio.
- **Exportación en el iPhone:** MP4 H.264 + AAC con WebCodecs, escrito por trozos (sin duplicar memoria), cabecera AAC propia (evita el fallo de Safari 26, WebKit 302253), pantalla encendida durante la exportación, aviso si se sale de la app.
- **Guardar en Fotos:** botón que abre la hoja de compartir de iOS («Guardar vídeo»), más «Guardar en Archivos».
- **Interfaz iOS:** diseño de app a pantalla completa (vista previa fija, panel desplazable, menú inferior), sin zoom al tocar campos, zonas seguras, reproducción en una fila, línea de tiempo solo en su sección, audio que no silencia el interruptor lateral, almacenamiento persistente, fotos HEIC.

## 2.0.1 — 14-11-2026
- **Corregido:** al cargar fotos no se añadían al vídeo (solo se veía la foto seleccionada en la vista previa del estudio).
- Nuevo **pase de fotos al ritmo**: se crea automáticamente al cargar fotos; cambio cada golpe, 2 golpes, compás, 2 o 4 compases, exactamente sobre los golpes detectados; aspecto pantalla completa, enmarcado en el túnel o de fondo; efecto variado o fijo.
- Fundido cruzado entre fotos (la nueva entra encima; en mezcla aditiva, fundido simétrico): sin pasar por negro ni parpadeos. Con cambios rápidos solo se usan efectos de movimiento.
- Panel Fotos: vista previa «Pase en el vídeo» / «Foto seleccionada».
- Auto Director: fotos encajadas en la rejilla de golpes, aspecto común por escena y fundidos cruzados.

## 2.0.0 — 14-11-2026 (primera versión, desde cero)
- Arquitectura modular Electron + web (ES modules sin empaquetador), render determinista `renderFrame(t)`.
- Identidad: portal de anillos hexagonales con núcleo de energía; icono, simplificado, monocromo, instalador, logotipo horizontal/vertical, favicons, ICO multirresolución.
- Motor: 18 túneles superponibles, 12 mallas con reacción por bandas, 8 partículas, capa de fotos con 17 efectos, máscaras, recorte, parallax y relieve; 13 filtros combinables; 17 transiciones; 14 efectos; resplandor HDR y tonemapping.
- Análisis musical en Worker: bandas, golpes, BPM con corrección de tempo a la mitad, seguimiento de pulso por programación dinámica, secciones (intro, estrofa, subida, drop, pausa, final), envolventes lentas para el brillo.
- Auto Director AI: 15 perfiles, 10 controles creativos, semilla reproducible, otra versión, aleatorio inteligente, congelar/regenerar escena, guardar composición, cortes suaves.
- Línea de tiempo multipista (8 pistas) con mover, recortar, cortar, duplicar, eliminar, carriles, marcadores, imán al ritmo, zoom, deshacer/rehacer.
- Exportador MP4 720p–4K, 9:16/16:9/1:1/personalizado, 24/30/60 FPS, H.264/H.265, calidad o bitrate, audio AAC, carpeta y nombre.
- Modos Rendimiento/Equilibrado/Calidad, límite de FPS, reducción de partículas, tamaño de texturas, liberación de memoria.
- Versión web adaptable a iPhone, PWA, proyecto `.neonverse` con medios incrustados.
- Biblioteca (proyectos, composiciones, paletas), autoguardado, 3 proyectos de ejemplo con medios propios.
- Seguridad fotosensible: barrido automático y correcciones (onda de túnel sin corte, fundidos cercanos, flash limitado, transiciones sin cambios bruscos).
