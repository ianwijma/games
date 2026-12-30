// Runs in the page after `clock.js` and after the relay itself (`theRelay`, see `relay.mjs`). A room needs a relay, and a real one
// has a clock of its own and answers whenever it likes. So here the relay is in the page, behind what the site knows as a socket.
// The site does not notice: every message goes through JSON, as on a wire.
(() => {
  const hub = new theRelay.Hub();
  const [OPEN, CLOSED] = [1, 3];
  globalThis.WebSocket = class {
    static OPEN = OPEN;
    static CLOSED = CLOSED;
    readyState = 0;
    bufferedAmount = 0;
    onopen = null;
    onmessage = null;
    onerror = null;
    onclose = null;
    constructor(url) {
      this.url = String(url);
      this.session = hub.connect({
        send: (message) => {
          const data = JSON.stringify(message);
          queueMicrotask(() => {
            if (this.readyState === OPEN) this.onmessage?.({ data });
          });
        },
        close: () => queueMicrotask(() => this.ends()),
      });
      queueMicrotask(() => {
        if (this.readyState !== 0) return;
        this.readyState = OPEN;
        this.onopen?.({});
      });
    }
    send(text) {
      if (this.readyState !== OPEN) return;
      // What was sent before it closed still arrives.
      queueMicrotask(() => this.session.receive(JSON.parse(text)));
    }
    close() {
      if (this.readyState === CLOSED) return;
      queueMicrotask(() => this.session.disconnected());
      this.ends();
    }
    ends() {
      if (this.readyState === CLOSED) return;
      this.readyState = CLOSED;
      queueMicrotask(() => this.onclose?.({}));
    }
  };
})();
