# Auditoría general y mejoras — NEONVERSE AI 2.9.0 (iPhone 15)

Fecha: 20-12-2026 · Base: 2.8.0 (commit 10b072e) · Uso principal: Safari / app de pantalla de inicio en iPhone 15.

## 1. Resumen

| Problema | Causa | Estado |
|---|---|---|
| Las fotos no se integraban con el Auto Director | Beat-Sync (que se activa solo al añadir las primeras fotos) sustituía la pista de fotos: tras «Generar vídeo» se veía su pase a pantalla completa, que tapaba el 3D durante toda la canción, y no las fotos del director | **Corregido** |
| Las fotos horizontales enmarcadas se salían del vídeo vertical | El marco tomaba la forma de la foto: un hexágono o un círculo con una foto 3:2 era más ancho que el cuadro 9:16 y además cambiaba de tamaño en cada foto | **Corregido** |
| Las fotos tapaban el 3D o quedaban lavadas | En drops y subidas el director podía poner fotos delante a pantalla completa y usaba mucho la mezcla aditiva (sobre el neón la foto se lava) | **Corregido** |
| Fotos horizontales recortadas a un tercio | A pantalla completa en 9:16 solo se ve el 37 % del ancho de una foto 3:2 | **Corregido**: van en una forma (círculo, hexágono o rombo) |
| Brillo desigual entre fotos | La igualación fuerte solo se aplicaba en los cambios al golpe | **Corregido**: todas las fotos del director |
| Memoria en iPhone | Cada foto se guardaba dos veces: un lienzo de 2048 px en la RAM (16 MB) y su textura en la GPU (21 MB). Safari limita la memoria total de lienzos: con muchas fotos se quedaban en negro o se cerraba la pestaña | **Corregido** |
| Tirones al cambiar de foto | Cada cambio de foto creaba una malla nueva (96×96) y subía la textura en ese mismo fotograma | **Corregido** |
| Coste de composición en iPhone | Cinco capas con `backdrop-filter` (desenfoque) encima de un lienzo WebGL que se redibuja 30 veces por segundo | **Corregido** |
| «Movimiento de cámara» no hacía nada en 5 túneles | Un comentario se tragaba la línea `u.uCam.value = p.camera` (Plasma, Fractal, Holográfico, Energía, Ondas) | **Corregido** |
| «Reacción musical» no hacía nada en las partículas | Igual: `u.uReact.value = p.react` estaba dentro de un comentario | **Corregido** |
| GitHub Pages | Revisado: activo, público, se publica desde `main` / raíz con HTTPS obligatorio. No hay que cambiar nada en Settings → Pages | Correcto |

## 2. Cambios de la 2.9.0

### Fotos en el Auto Director
- **«Generar vídeo» pausa Beat-Sync** si hay fotos, y lo avisa: «Beat-Sync en pausa: ahora mandan las fotos del Auto Director. Puedes volver a activarlo en Fotos.» (`main.js → runDirector`).
- **Marcos de tamaño fijo dentro del cuadro** (`photos.js`): círculo, hexágono y rombo son cuadrados; marco redondeado, bordes suaves y marco neón tienen la forma del vídeo. La foto llena el marco recortándose por el centro. Se acabaron los marcos que se salen o que cambian de tamaño en cada golpe.
- **Reparto de capas** (`AutoDirector.js`): sin marco, la foto va casi siempre de fondo (el 3D brilla encima). Delante a pantalla completa solo en intro, pausa y final. La mezcla aditiva baja de peso 2 a 0,4.
- **Fotos horizontales en vídeo vertical**: siempre en forma (círculo, hexágono o rombo; se usa la del perfil si la tiene).
- **Brillo igualado** (`matchLuma`) en todas las fotos del director.

### Rendimiento y memoria en iPhone
- **Lienzos liberados**: la foto se sube a la GPU al cargarla (`renderer.initTexture`), no en el primer fotograma en que aparece, y su lienzo se libera. Solo se guardan las miniaturas de 256 px. Si se pierde el contexto gráfico, las fotos se vuelven a decodificar (probado).
- **Texturas de 1280 px en la vista previa del móvil** (antes 2048): unas 2,5 veces menos memoria por foto. La vista previa mide como mucho 960 px de alto.
- **Exportación en iPhone**: fotos de 2048 px como máximo (antes 4096 si el vídeo era grande: ~90 MB por foto en la GPU). Al terminar, las fotos vuelven al tamaño de la vista previa.
- **Capas de foto reutilizadas**: antes se creaba una malla por cada cambio de foto; ahora se reutilizan dos. Medido: 16 cambios en 8 s → 2 capas creadas (antes 16).
- **Resolución dinámica de la vista previa**: si durante ~1,5 s no llega a los FPS del modo, la resolución interna baja un 15 % (hasta el 60 %). Si sobra margen durante ~8 s, vuelve a subir. La exportación no cambia.
- **Sin `backdrop-filter` en móvil**: menú inferior, barra superior, panel, HUD y ventanas pasan a fondos opacos.
- Cambiar de calidad con fotos del mismo tamaño ya no las vuelve a decodificar todas.

### Visuales nuevas y corregidas
- **4 túneles nuevos**, todos de un solo pase de shader (sin trabajo de CPU por fotograma):
  - **Rejilla synthwave**: líneas neón retro. El perfil Synthwave por fin la usa, como prometía su descripción.
  - **Aurora boreal**: cortinas de luz fluidas.
  - **Panal neón**: celdas hexagonales que respiran con los medios.
  - **Circuito**: pistas y nodos con pulsos que viajan.
- **2 estilos de partículas nuevos**:
  - **Lluvia digital**: columnas que caen.
  - **Ondas al bombo**: anillos de luz que se abren en cada bombo real, con envolvente suave.
- Se añadieron a los perfiles del director que encajan: Cyberpunk, Synthwave, Psytrance, Trance, Electric Dreams, Cosmic, Apocalypse, Holographic World, Future Rave, Hard Techno, Neon Festival y Techno Underground.
- Totales: 22 túneles (antes 18) y 10 estilos de partículas (antes 8).
- Corregidos los dos controles que no hacían nada: «Movimiento de cámara» en los túneles de shader y «Reacción musical» en las partículas.

## 3. Qué se probó

En el navegador integrado (Chromium) emulando un móvil de 375×812:
- **42/42 pruebas unitarias**. La nueva (`2.9: fotos del director integradas…`) falla con el código de la 2.8.0 y pasa con el nuevo.
- **Fallo reproducido y corregido**: antes, a 5, 12, 20, 25 y 40 s se veía «BS front/none» (Beat-Sync). Ahora se ven las fotos del director, con Beat-Sync en pausa.
- **Reparto en 30 semillas** (1778 clips de foto):
  - Ninguna foto delante a pantalla completa en los drops.
  - Las fotos horizontales, siempre enmarcadas en forma.
  - La mezcla aditiva, en el 2,8 % (50 clips).
- **Capturas**: foto horizontal enmarcada en hexágono, antes cortada por los lados y ahora dentro del cuadro. Las 4 visuales nuevas se ven bien.
- **Memoria**: tras cargar las fotos, los lienzos quedan en 1×1. Texturas de 853–1280 px en el móvil. Tras perder y recuperar el contexto WebGL, las 6 fotos vuelven.
- **Exportación en el navegador** (WebCodecs, 540×960, 2 s, 60 fotogramas): correcta (527 KB). Durante y después de exportar ninguna foto desaparece (703 comprobaciones cada 5 ms) y todas vuelven a 853/1280 px.
- **Exportación de escritorio** (autoprueba de Electron + FFmpeg, aislada de los datos reales): 1080×1920 a 30 FPS, 4 s, 120 fotogramas por el camino NV12 en la GeForce 820M, 5,6 MB, correcta.
- **Resolución dinámica**: con fotogramas lentos baja a 85 % y luego a 60 % (464 → 394 → 278 px). Con margen vuelve al 100 %.
- **Coste por visual** (medido en la GPU de este PC con la emulación de móvil, no en un iPhone): de 0,4 a 1,7 ms de CPU por fotograma. Las más caras son los ecualizadores Reactor (1,65 ms) y Vórtice (1,38 ms). Ninguna visual es un cuello de botella; pesa más la resolución y el posprocesado, de lo que se ocupa la resolución dinámica.
- **Seguridad fotosensible**: salto máximo de luminancia media por fotograma en 6 s de música, frente al límite del proyecto de 12,5/255:

  | Visual | Salto máximo |
  |---|---|
  | Rejilla synthwave | 8,6 |
  | Panal neón | 5,9 |
  | Aurora boreal | 1,7 |
  | Circuito | 6,9 |
  | Lluvia digital | 1,1 |
  | Ondas al bombo | 5,3 |
  | Anillos (existente, como referencia) | 6,6 |

- **Consola sin errores.**

## 4. Qué NO se pudo probar
- **iPhone 15 real (Safari/WebKit)**: el límite de memoria real, los FPS, la temperatura y la exportación AAC. La emulación de Chromium no reproduce los límites de WebKit. Prueba recomendada:
  1. Abrir la web en el iPhone y cargar 30–40 fotos y una canción.
  2. Generar vídeo y reproducir 1 minuto.
  3. Exportar 1080×1920 a 30 FPS.
- El EXE de Windows instalado sigue siendo la 2.8.0: para tener estos cambios en el PC hay que generar el instalador 2.9.0 (`npm run dist`).
- Los scripts `qa/*.py` usan la ruta de Chrome de Linux y no se ejecutaron en Windows.

## 5. Mejoras propuestas (siguiente versión)
1. **Beat-Sync que siga el estilo de cada escena del director** (enmarcado en drops, de fondo en pausas…), en vez de pausarse.
2. **Punto de interés por foto**: tocar la cara u objeto en Fotos para que el recorte automático la centre (ahora se recorta por el centro).
3. **Fondo desenfocado** para fotos horizontales a pantalla completa en vídeo vertical, como opción del pase.
4. **Fundido entre escenas**: cuando dos escenas seguidas tienen fotos, la última foto se desvanece antes de que entre la siguiente y asoma el túnel un instante. Mejor un fundido cruzado.
5. **Decodificación de fotos en un Worker** (`createImageBitmap` con `resizeWidth`) para importar lotes grandes sin bloquear la interfaz en el iPhone.
6. **60 FPS en iPhone 15**: el selector de calidad está oculto en móvil y se fuerza «Equilibrado» (30 FPS). Con la resolución dinámica, «Calidad» a 60 FPS sería viable en el A16: conviene medirlo en el aparato. Antes hay que tener en cuenta el modo de bajo consumo de iOS, que limita `requestAnimationFrame` a 30 Hz: la resolución dinámica lo tomaría por lentitud y bajaría la vista previa al 60 %. Hoy no pasa porque el móvil va a 30 FPS.
7. Portar `qa/*.py` a Windows.

## 6. Publicación
Los cambios están en `D:\Videos\neonverse-ai-2.0`, sin commit. `app/sw.js` se regeneró (caché `neonverse-<hash>`), así que la app de la pantalla de inicio del iPhone descargará la versión nueva al abrirse con conexión. Para publicarla hay que hacer commit y push a `main`: GitHub Pages la sirve en https://israelserrano337-oss.github.io/neonverse/ en 1–2 minutos.

## Anexo 2.9.1: revisión del vídeo real exportado en el iPhone

Vídeo recibido por WhatsApp: 464×832, H.264 Baseline a 1,6 Mbit/s, 60 FPS, 60 s, AAC 44,1 kHz. WhatsApp lo recomprime: la resolución y la nitidez no son las de la exportación original (1080×1920). Sí se pueden juzgar el montaje, los brillos y la sincronía.

**Lo que se midió en el vídeo (luma media por fotograma, 3600 fotogramas):**
- Sin fotogramas negros ni congelados. Duración, FPS y sonido completos (media −11,1 dB, pico 0,0 dB).
- 4 saltos de brillo entre fotogramas por encima de 12,5/255; el mayor, 16,7 a los 6,1 s. En los fotogramas extraídos, una foto sustituye a otra con un escalón de 17 en un solo fotograma. La causa probable es la que se encontró después (la foto saliente seguía al 100 % y desaparecía de golpe). No se puede confirmar sin el proyecto original.
- En 1,9 s, la primera foto entraba de negro a pleno brillo en 0,1 s.
- De 35 a 45 s (luma ≈ 126), la foto de fondo bajo un ecualizador quedaba quemada: el halo del núcleo del ecualizador formaba una banda blanca sobre la cara.
- Con «Distorsión» fuerte la cara no se reconocía.

**Cambios (2.9.1):** ver `CHANGELOG.md`. La causa principal de los destellos al cambiar de foto era doble:
1. Con mezcla aditiva, la foto saliente acababa 0,1 s después de que la entrante terminara de aparecer, y a mitad del cambio las dos estaban casi al 90 %.
2. Con marco, la entrante no tapaba a la saliente, que seguía al 100 % hasta su último fotograma y desaparecía de golpe.

Ahora las dos se cruzan en la misma ventana. Las dos curvas son smoothstep, así que las opacidades suman 1.

**Medido en el navegador (Chromium, misma canción de demostración, 6 retratos sintéticos que alternan muy claro y muy oscuro, el peor caso, 30 FPS, semilla 11):**

| | 2.9.0 | 2.9.1 |
|---|---|---|
| Salto máximo entre fotogramas | 47,4 | 23,0 |
| Fotogramas por encima de 12,5 | 100 | 41 |
| Luma media con foto bajo ecualizador | 115 | 88 |

Con las semillas 23 y 57: 22 y 32 fotogramas por encima del límite. El 3D solo, sin fotos, da 2. Lo que queda se reparte entre:
- cambios al golpe entre fotos de brillo opuesto en 0,15 s;
- **fotos en los cambios de escena (pendiente de investigar):** 8 a 14 por semilla.

Con fotos reales, de brillo menos extremo, se espera que haya menos, pero no se ha medido.

**No probado:**
- La igualación de brillo, ahora completa (factor 0,4–2,5), solo se ha comprobado con retratos sintéticos, no con fotos reales. Una foto clara bajo un ecualizador puede quedar en torno a 0,25 de su brillo original.
- Una exportación nueva en el iPhone 15. Para juzgar la nitidez, conviene pasar el MP4 original por AirDrop, Archivos o un cable, no por WhatsApp.

## Anexo 2.9.2: revisión del MP4 original del iPhone

Archivo original: 1080×1920, H.264 High, 17,4 Mbit/s, 60 FPS, 45 s, AAC 48 kHz, creado a las 13:19, 4 minutos después de subir la 2.9.1. Probablemente se hizo ya con la 2.9.1; no es seguro, por la caché del iPhone.

**Lo que se midió:**
- **Brillo:** 2 saltos entre fotogramas por encima de 12,5 en 45 s, con un máximo de 16,6. En el vídeo de 60 s por WhatsApp había 4. No hay fotogramas congelados.
- **Sonido:** pico a 0,0 dB y RMS de −10,7 dB. El pico está en el límite: puede venir de la canción.
- **Fotos enmarcadas:** nítidas y bien integradas, sin caras quemadas.
- **De 9 a 17 s:** las barras blancas del ecualizador cruzaban la cara. La causa no era el halo, sino el orden de dibujado: las fotos con «front» tenían orden 10 y el ecualizador 15.
- **De 18 a 33 s:** 15 s solo con el túnel «Líneas luminosas» sobre negro, con una luma media de 17 y tramos de negro de hasta 1,95 s.

**Medido en el navegador** (perfiles cyberpunk, synthwave y trance; semillas 3, 7 y 19; 60 s muestreados a 10 FPS):

| | 2.9.1 | 2.9.2 |
|---|---|---|
| Tramo más largo sin fotos | 15,2 s | 7,5 s |
| Fotogramas casi negros (luma < 25), peor caso | 37 % | 13 % |
| Tiempo sin fotos, peor caso | 63 % | 25 % |

La prueba `2.9.2` del director comprueba 125 combinaciones: huecos de 8 s como máximo, ninguna escena solo con un túnel disperso y ninguna foto a pantalla completa delante de un ecualizador. Falla con la 2.9.1.

**Sigue pendiente:**
- saltos con fotos en los cambios de escena;
- validar el brillo con fotos reales;
- una exportación nueva en el iPhone.

## Anexo 2.9.3: segundo MP4 del iPhone (60 s)

Archivo: 1080×1920, 60 FPS, 18,6 Mbit/s, creado a las 13:55, 7 minutos después de subir la 2.9.2. Sonido: pico −0,7 dB, RMS −17,5 dB (ya no llega a 0 dB).

**Lo que se midió:**
- 0 % de fotogramas casi negros (luma < 25). En el vídeo de 45 s eran 15 s.
- Ningún fotograma negro ni congelado.
- 11 saltos de brillo por encima de 12,5, todos entre los 31,7 y los 36,6 s, con un máximo de 29,3. En ese tramo, una foto a pantalla completa va de fondo y un ecualizador grande pinta encima sus barras rosas. El brillo sube en un fotograma con cada bombo y cae en unos 0,3 s. También hay algún cambio de foto en un solo fotograma: no sé si venía de una versión anterior en caché, porque con la 2.9.2 el fundido al golpe dura 0,15 s.

**Cambio:** en una escena con ecualizador, todas las fotos del director van enmarcadas y delante.

**Medido en el navegador** (escenas con ecualizador y fotos; perfiles cyberpunk, hard-techno y trance; semillas 3, 7, 19 y 29; 11 806 fotogramas a 30 FPS; retratos sintéticos extremos):

| | 2.9.2 | 2.9.3 |
|---|---|---|
| Fotogramas por encima de 12,5 | 172 | 152 |
| Luma media (cuánto se quema) | 77,3 | 53,6 |
| Salto máximo | 32,3 | 32,3 |

En una muestra de 4 combinaciones, 43 de los 44 saltos que quedan coinciden con un cambio de foto al golpe (fotos de brillo opuesto) y ninguno con el ecualizador. Con el ecualizador solo, sin fotos, son 8.

**Pendiente:**
- cambios al golpe entre fotos de brillo muy distinto;
- fotos en los cambios de escena;
- validación con fotos reales;
- otra exportación en el iPhone.

## Anexo 2.9.4: el ritmo en los últimos 10 s (MP4 de 45 s)

El usuario notó que el vídeo de 45 s (creado a las 13:19, de la época de la 2.9.1) perdía el ritmo en los últimos 10 s, y que no era un fallo de exportación. Se comparó cada golpe del audio (flujo de energía por bandas) con los cambios de imagen (diferencia entre fotogramas):

| | 5–15 s | 35–45 s |
|---|---|---|
| Periodo dominante del audio | 0,483 s (124 BPM) | 0,467 s (128,6 BPM) |
| Periodo dominante de la imagen | 0,467 s (128,6 BPM) | 0,250 s (240 BPM) |

Al principio, la imagen sigue el pulso. Al final, la canción hace un redoble: los golpes graves llegan cada 0,17–0,2 s, de 41,1 a 44,6 s. Los cambios de foto quedan cada 0,25–0,3 s (de 39,4 a 41,7 s), sin encajar ni en el pulso ni en el redoble, y después no hay ninguno hasta los 43,1 s.

**Causa:** el modo «en cada golpe» tomaba golpes con una separación mínima de max(0,3 s, 0,9 tiempos) y se quedaba con el primero que llegaba. En un redoble acababa eligiendo golpes a destiempo.

**Cambio:** el cambio de foto se ancla a la rejilla de tiempos. Solo cae en un tiempo donde haya un golpe a ±0,08 s, y en el instante exacto de ese golpe.

**Prueba `2.9.4`:** pista sintética a 128 BPM con 30 s de bombo normal y 20 s de redoble cada 0,375 tiempos. Comprueba 12 semillas: todos los cambios «al golpe» caen a menos de 0,085 s de un tiempo. Con la 2.9.3 falla: un cambio cae en 30,69 s, con el tiempo en 30,47 s.

**No cambiado:** el «Pase al ritmo» de Fotos y Beat-Sync siguen eligiendo los golpes como antes; en un redoble pueden ir igual a destiempo.

## Anexo 2.9.5: tercer MP4 del iPhone (60 s, creado con la 2.9.4)

Creado a las 15:39, una hora después de publicar la 2.9.4. Es un montaje regenerado y el mejor hasta ahora:
- caras limpias a pantalla completa, sin túneles pintando encima;
- fotos enmarcadas en hexágono, círculo y panal;
- 12 % de fotogramas casi negros (intro y una escena solo con anillos);
- 9 saltos de brillo por encima de 12,5.

**Ritmo.** La app detecta 165 BPM en esta canción (unos 164 reales), con la rejilla estable los 60 s. Esto se comprobó pasando el audio del vídeo por `analysis-core.js`. Los cortes fuertes que caen en tiempo aparecen unos 35 ms antes del golpe, por el fundido que empieza 0,1 s antes, como está previsto. Entre 30 y 45 s, muchos «cortes» son el túnel de anillos pasando (no hay fotos en ese tramo): van a la velocidad del túnel, no al golpe.

**Corrección de un dato anterior.** El «periodo de imagen de 0,25 s» que salía en las medidas de los vídeos de 45 y 60 s era un error de medida: la búsqueda del periodo empezaba justo en 0,25 s y devolvía ese límite cuando no había ningún periodo claro. Con la canción de demostración (128 BPM), la imagen está correlacionada con el pulso (0,63) y no a 4 Hz (−0,03), con o sin mallas.

**Cambio.** En una escena con foto a pantalla completa de fondo, los túneles van con opacidad ×0,7 y brillo ×0,85.

**Medido en el navegador** (cyberpunk, synthwave y trance; semillas 3, 7, 19 y 29; 1731 fotogramas con foto de fondo a pantalla completa):

| | 2.9.4 | 2.9.5 |
|---|---|---|
| Luz que suma el 3D sobre la zona de la cara | 38,1 | 32,0 |
| Luma media | 107,2 | 102,8 |

La diferencia a la vista es sutil: las líneas siguen ahí, algo más suaves.

## Anexo 2.9.6: cuarto MP4 del iPhone y número de versión

El vídeo se creó a las 16:06, unos minutos después de publicar la 2.9.5 (15:59). No se puede saber si el iPhone ya tenía la 2.9.5 o seguía con la 2.9.4 en caché. Por eso, desde la 2.9.6 la app muestra su versión y el MP4 la lleva en el nombre.

**Medidas:**
- luma media 80,4 y ningún fotograma casi negro (antes 58,3 y 12 %);
- tempo de 165 BPM, igual que en el anterior;
- 12 saltos de brillo por encima de 12,5, con un máximo de 34,4 a los 38,63 s;
- los saltos de 32–42 s suben de golpe en un fotograma y luego bajan en unos 10 fotogramas, al entrar una foto nueva muy clara.

**Lo que se probó en el navegador:** un cambio entre dos fotos de fondo a pantalla completa (cyberpunk, semilla 7) sube de forma suave, como mucho 0,5 de luma por fotograma. Ese caso no reproduce los saltos. Queda pendiente reproducirlos con fotos reales.

## Anexo 2.9.7: causa de los saltos de brillo

Se cargó en la app el audio del vídeo del iPhone y se renderizaron los 60 s, fotograma a fotograma a 30 FPS, con 3 perfiles (cyberpunk, synthwave, trance), 3 semillas (3, 7, 19) y las 6 fotos de la demo. Después se fue quitando cada capa en los instantes con salto.

**Causa principal.** Con el ecualizador Reactor y sin fotos (trance, semilla 19, 32,6–33,6 s), la luma pasaba de 129 a 154 en un fotograma en cada bombo y bajaba en unos 10 fotogramas. Sin el ecualizador se quedaba en unos 20. Es la misma forma que en el vídeo (subida en un fotograma y bajada lenta, entre 32 y 42 s). Venía de `kickPulse`, que saltaba de 0 a la fuerza del golpe en un fotograma.

**Arreglos:**
- `kickPulse` y `hitPulse` suben con una curva suave en los 0,1 s previos al golpe (todo se calcula sin tiempo real, así que se conoce el golpe siguiente).
- Las transiciones tienen duraciones mínimas.

**Medido** (saltos de más de 12,5 entre fotogramas a 30 FPS; a 60 FPS, como el vídeo del iPhone, cada salto es más o menos la mitad):

| | 2.9.6 | solo el pulso | 2.9.7 |
|---|---|---|---|
| Saltos en total (9 montajes de 60 s) | 158 | 129 | 107 |
| Reactor sin fotos, en cada bombo | 25–30 | 13–16 | 13–16 |
| En transiciones | — | 63 | 48 |

A 60 FPS (trance, semilla 19, 32,6–36,4 s, solo el Reactor), el mayor salto baja de 33,2 a 9,9 y los saltos de más de 12,5 pasan de 4 a 0. El 33,2 es del mismo orden que los del vídeo (28–34).

**En el vídeo, no todos los saltos son del pulso.** De los 7 de 32–42 s, 4 caen entre 30 y 50 ms antes de un bombo: encajan con el pulso o con un cambio de foto, que empieza 0,1 s antes. Los otros 3 no coinciden con ningún bombo. A los 38,63 s se ve un cambio de foto. El arreglo está probado con el Reactor; para el vídeo es probable, pero no está demostrado.

**Lo que queda:**
- el primer fotograma del vídeo (de negro a la escena en unos 0,07 s): la primera foto entra en 0,072 s cuando su tramo es corto, por el tope `pd*0.6` de su fundido;
- las ondas de choque del Reactor, que aparecen de golpe en cada bombo, y sus barras, que siguen el nivel de cada banda sin suavizar;
- algunos cambios de foto enmarcada sobre los golpes, con ecualizador;
- parte de las transiciones (barridos, cortinas y portales entre escenas muy distintas).

