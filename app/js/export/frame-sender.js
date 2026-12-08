// Worker de exportación: copia cada fotograma NV12 al MessagePort del proceso principal fuera del hilo de la
// interfaz y devuelve el búfer a la página para reutilizarlo. Reenvía a la página las confirmaciones y errores.
let port = null;
self.onmessage = ({ data }) => {
  if (data.port) {
    port = data.port;
    port.onmessage = (m) => self.postMessage(m.data); // { ack } | { error }
    port.start?.();
    return;
  }
  if (data.buf) {
    const buf = data.buf;
    if (!port) { self.postMessage({ error: 'Canal de exportación no disponible' }); return; }
    port.postMessage(buf); // copia estructurada: ocurre en este hilo
    self.postMessage({ ret: buf }, [buf.buffer]);
  }
};
