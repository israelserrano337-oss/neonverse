# Pruebas

| Nivel | Orden | Qué comprueba |
|---|---|---|
| Lógica | `npm test` | Análisis (BPM 100–174, tempo a la mitad, golpes alineados, secciones), Auto Director (determinismo por semilla, 15 perfiles válidos, sin huecos, variedad, reparto de fotos, congelar/regenerar), línea de tiempo (cortar, duplicar, carriles), deshacer/rehacer, tamaños de exportación |
| Interfaz | `python3 qa/smoke.py` | Chrome real: arranque, 14 secciones, carga de música y fotos, Auto Director, reproducción, historial, cero errores de consola |
| Etiquetas de la vista previa | `python3 qa/hud.py` | iPhone emulado: tapan poco, se quitan y vuelven al tocar la imagen, se recuerda al abrir de nuevo y los avisos de trabajo se ven siempre |
| Sonido | `python3 qa/sound.py` | iPhone emulado: llega señal a los altavoces al cargar tres canciones, al volver de segundo plano y con «¿No se oye?». El silencio propio de iOS solo se puede comprobar en un iPhone |
| Fotos en cada golpe | `python3 qa/beat_photos.py [transición…]` | Beat-Sync con retratos claros: sin destello al entrar cada foto y sin bordes descubiertos |
| Vista previa igual que el vídeo | `python3 qa/preview_match.py` | Fluido, humo, metal y seda: mismo brillo a 180 y a 1080 píxeles de ancho |
| Seguridad fotosensible | `python3 qa/safety.py [pista|tipo]` | Cada túnel (también a velocidad alta), malla, partícula, transición, efecto y efecto de foto por separado con música real: salto de brillo < 20/255 por fotograma y < 25 en 3 |
| Vídeo exportado | `python3 qa/brightness.py video.mp4` | Brillo por fotograma de un MP4 real |
| Exportación navegador | `python3 qa/browser_export.py` | WebCodecs + mp4-muxer, descarga y pistas |
| iPhone | `python3 qa/iphone.py` | Diseño en 393×852 táctil, sin desbordamientos |
| Beat-Sync | `python3 qa/beatsync.py` | Modos AUTO RITMO, 1/2, 1, 2 y AUTO KICK; cambios de modo, NEXT y PREVIOUS en reproducción; un solo AudioContext; MP4 = vista previa fotograma a fotograma; destellos por segundo; coste |
| Sincronía visual | `python3 qa/sync.py [visual]` | Para cada visual: movimiento tras cada bombo frente al resto (contraste), retraso en fotogramas y salto de brillo |
| Duraciones de exportación | `python3 qa/export_clips.py` | Botones 15/30/45/60 s, exporta 15 s y 30 s desde la interfaz: duración exacta, fotogramas, fundido final del audio, sincronía del movimiento en el MP4 |
| Escritorio | `electron . --selftest-export="salida.mp4|t0|t1|ancho|alto"` | Abre el ejemplo con música, exporta con FFmpeg y termina con código 0/1 |

Los scripts `qa/` usan Playwright con Google Chrome (`/usr/bin/google-chrome`); ajusta la ruta en tu equipo.
