// Runs in the page and in each of its workers before anything of the site does. From then on no time passes by itself: `shoot.mjs`
// lets it pass, frame by frame, and after every frame it waits until the page and its workers have nothing left to do. So the same
// steps give the same picture, however slow the machine is. Dice are the same every time too.
//
// Plain JavaScript in one function, because it goes over as text.
(() => {
  /** Noon on a Thursday. It only has to be the same every time. */
  const START = Date.UTC(2026, 0, 1, 12);
  const isPage = typeof document !== "undefined";
  const real = {
    Date: globalThis.Date,
    Worker: globalThis.Worker,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    requestAnimationFrame: globalThis.requestAnimationFrame?.bind(globalThis),
    postMessage: isPage ? undefined : globalThis.postMessage.bind(globalThis),
  };

  // --- Time ---

  /** Milliseconds since the page opened. */
  let now = 0;
  let ids = 0;
  const timers = new Map();
  let frames = new Map();

  class OwnDate extends real.Date {
    constructor(...given) {
      if (given.length === 0) super(START + now);
      else super(...given);
    }
    static now() {
      return Math.floor(START + now);
    }
  }
  globalThis.Date = OwnDate;
  Object.defineProperty(Performance.prototype, "now", { configurable: true, value: () => now });
  Object.defineProperty(Performance.prototype, "timeOrigin", {
    configurable: true,
    get: () => START,
  });
  // How fast a finger went follows from this.
  Object.defineProperty(Event.prototype, "timeStamp", { configurable: true, get: () => now });

  const wait =
    (again) =>
    (what, ms, ...given) => {
      const long = Math.max(again ? 1 : 0, Number(ms) || 0);
      timers.set(++ids, { at: now + long, every: again ? long : 0, what, given });
      return ids;
    };
  globalThis.setTimeout = wait(false);
  globalThis.setInterval = wait(true);
  globalThis.clearTimeout = globalThis.clearInterval = (id) => void timers.delete(id);
  globalThis.requestAnimationFrame = (what) => {
    frames.set(++ids, what);
    return ids;
  };
  globalThis.cancelAnimationFrame = (id) => void frames.delete(id);
  // It gets no time left, so whoever waits for a quiet moment goes on after the longest they wanted to wait.
  if (isPage) {
    globalThis.requestIdleCallback = (what, { timeout = 50 } = {}) =>
      globalThis.setTimeout(() => what({ didTimeout: true, timeRemaining: () => 0 }), timeout);
    globalThis.cancelIdleCallback = globalThis.clearTimeout;
  }

  /** One that goes wrong does not stop the others, as in a browser. */
  const safely = (what, ...given) => {
    try {
      what(...given);
    } catch (error) {
      reportError(error);
    }
  };
  function pass(until) {
    for (;;) {
      let next;
      for (const [id, t] of timers) {
        // Of two at the same moment the one that was asked for first.
        if (t.at <= until && (!next || t.at < next.t.at)) next = { id, t };
      }
      if (!next) break;
      const { id, t } = next;
      now = Math.max(now, t.at);
      if (t.every) t.at += t.every;
      else timers.delete(id);
      if (typeof t.what === "function") safely(t.what, ...t.given);
    }
    now = until;
    const all = frames;
    frames = new Map();
    for (const what of all.values()) safely(what, now);
  }

  // --- Dice ---

  let seed = 0x2f6e2b1;
  const throwDice = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  Math.random = throwDice;
  Crypto.prototype.getRandomValues = (list) => {
    const bytes = new Uint8Array(list.buffer, list.byteOffset, list.byteLength);
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(throwDice() * 256);
    return list;
  };
  Crypto.prototype.randomUUID = () => {
    const hex = () => Math.floor(throwDice() * 16).toString(16);
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replaceAll("x", hex);
  };

  // --- What is still on its way ---

  /** Everything the browser does beside the page, by what it is called. */
  const open = new Map();
  /** Goes up with everything that happens, so whoever waits sees whether it was quiet. */
  let news = 0;
  function begins(what) {
    const id = ++ids;
    open.set(id, what);
    return () => {
      if (open.delete(id)) news++;
    };
  }
  const follow = (what, promise) => {
    const done = begins(what);
    promise.then(done, done);
    return promise;
  };
  /** Each time that one of these is called it counts until its promise is done. */
  const followAll = (on, names) => {
    for (const name of names) {
      const own = on[name];
      on[name] = function (...given) {
        return follow(name, own.apply(this, given));
      };
    }
  };
  const { fetch } = globalThis;
  globalThis.fetch = (...given) =>
    follow(
      `fetch ${given[0]?.url ?? given[0]}`,
      fetch(...given).then(async (answer) => {
        // Until all of it is here, and not only its first line.
        await answer.clone().arrayBuffer();
        return answer;
      }),
    );
  followAll(WebAssembly, ["compile", "compileStreaming", "instantiate", "instantiateStreaming"]);
  followAll(Response.prototype, ["arrayBuffer", "blob", "json", "text"]);
  followAll(Blob.prototype, ["arrayBuffer", "text"]);
  // Packing goes through streams. Only those count: Next.js has one that stays open for as long as the page is there.
  const packs = new WeakSet();
  for (const name of ["CompressionStream", "DecompressionStream"]) {
    globalThis[name] = new Proxy(globalThis[name], {
      construct(Own, given) {
        const pack = new Own(...given);
        packs.add(pack.readable);
        return pack;
      },
    });
  }
  const { getReader } = ReadableStream.prototype;
  ReadableStream.prototype.getReader = function (...given) {
    const reader = getReader.apply(this, given);
    if (packs.has(this)) followAll(reader, ["read"]);
    return reader;
  };
  if (globalThis.SubtleCrypto) followAll(SubtleCrypto.prototype, ["digest"]);
  if (globalThis.indexedDB) {
    const ends = (one, what, names) => {
      const done = begins(what);
      for (const name of names) one.addEventListener(name, done);
      return one;
    };
    const { open: opens, deleteDatabase } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (...given) {
      return ends(opens.apply(this, given), "open a database", ["success", "error", "blocked"]);
    };
    IDBFactory.prototype.deleteDatabase = function (...given) {
      const request = deleteDatabase.apply(this, given);
      return ends(request, "delete a database", ["success", "error", "blocked"]);
    };
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (...given) {
      return ends(transaction.apply(this, given), "a transaction", ["complete", "abort", "error"]);
    };
  }
  /** A few turns of the browser itself, for what goes from one task to the next, such as React. */
  const turns = async (n) => {
    for (let i = 0; i < n; i++) {
      await new Promise((done) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
          port1.close();
          done();
        };
        port2.postMessage(0);
      });
    }
  };

  if (!isPage) {
    // Before the worker of the game listens, so it never hears of this.
    globalThis.addEventListener("message", async (event) => {
      const { clock } = event.data ?? {};
      if (!clock) return;
      event.stopImmediatePropagation();
      if (clock.now > now) pass(clock.now);
      do await turns(2);
      while (open.size > 0);
      real.postMessage({ clock: { id: clock.id } });
    });
    return;
  }

  // --- Only in the page ---

  const workers = new Set();
  let asked = 0;
  globalThis.Worker = class extends real.Worker {
    waits = new Map();
    constructor(...given) {
      super(...given);
      workers.add(this);
      this.addEventListener("message", (event) => {
        const { clock } = event.data ?? {};
        if (!clock) {
          news++;
          return;
        }
        event.stopImmediatePropagation();
        this.waits.get(clock.id)?.();
        this.waits.delete(clock.id);
      });
      this.addEventListener("error", () => this.gone());
    }
    postMessage(...given) {
      news++;
      super.postMessage(...given);
    }
    /** Lets the time in there pass up to now. Done when it has nothing left to do. */
    catchUp() {
      return new Promise((done) => {
        this.waits.set(++asked, done);
        super.postMessage({ clock: { id: asked, now } });
      });
    }
    gone() {
      workers.delete(this);
      for (const done of this.waits.values()) done();
      this.waits.clear();
    }
    terminate() {
      super.terminate();
      this.gone();
    }
  };

  // Files that the page asks for by an element. This hears of it before the file can be there.
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes) {
      for (const el of addedNodes) {
        const file =
          (el instanceof HTMLScriptElement && el.src) ||
          (el instanceof HTMLLinkElement && el.rel === "stylesheet" && el.href);
        if (!file || document.readyState === "loading") continue;
        const done = begins(file);
        for (const how of ["load", "error"]) el.addEventListener(how, done);
      }
    }
  }).observe(document, { childList: true, subtree: true });

  // There is nothing to hear, and a clock of its own is in there.
  globalThis.AudioContext = undefined;

  // --- Only the frame of a picture is painted ---

  /**
   * A processor needs up to half a second to paint a frame that a graphics card does in a millisecond. So of all frames before a
   * picture the game does everything but the painting itself: what was painted last stays. Each frame begins on an empty screen, so
   * nobody can see that. What goes into a texture first is always painted: that can be needed later.
   *
   * "all", or "rest": everything but the city, for a picture that is about what lies over it.
   */
  let paints = null;
  const targets = new WeakMap();
  const card = WebGL2RenderingContext.prototype;
  const { bindFramebuffer } = card;
  card.bindFramebuffer = function (target, buffer) {
    targets.set(this, buffer);
    bindFramebuffer.call(this, target, buffer);
  };
  const cityOf = () => document.querySelector(".cod-map > canvas");
  const isPainted = (gl) =>
    paints === "all" || targets.get(gl) || (paints === "rest" && gl.canvas !== cityOf());
  /** How big the city was when it was painted last. */
  let painted = "";
  const sizeOfCity = () => {
    const { width = 0, height = 0 } = cityOf() ?? {};
    return `${width} x ${height}`;
  };
  for (const name of [
    ...["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"],
    ...["drawRangeElements", "clear"],
  ]) {
    const own = card[name];
    card[name] = function (...given) {
      if (isPainted(this)) own.apply(this, given);
    };
  }

  /** Since when everything that moves by CSS does so. The browser would move it by its own clock. */
  const moves = new WeakMap();
  function pose() {
    for (const move of document.getAnimations()) {
      if (!moves.has(move)) moves.set(move, now);
      const at = now - moves.get(move);
      const { endTime } = move.effect?.getComputedTiming() ?? {};
      // Null: it never ends. One that is over can stay in this list, for as long as it holds its last frame.
      if (at >= Number(endTime ?? Number.POSITIVE_INFINITY)) {
        if (move.playState !== "finished") move.finish();
      } else {
        move.pause();
        move.currentTime = at;
      }
    }
  }

  /**
   * Whether something is halfway a fade now. The browser puts such a thing over the rest as a whole, and one time in many a few of its
   * pixels come out one step of a colour off. What goes on forever does not count, or there would never be a picture.
   */
  const fades = () =>
    document.getAnimations().some(({ playState, effect }) => {
      if (playState === "finished" || !effect?.target) return false;
      if (!Number.isFinite(effect.getComputedTiming().endTime)) return false;
      const { opacity } = getComputedStyle(effect.target, effect.pseudoElement);
      return Number(opacity) > 0 && Number(opacity) < 1;
    });

  /** Real milliseconds that something may take. Longer means that it never ends, and then nobody knows what the picture will be. */
  const LONGEST = 30_000;
  // In the same task that starts one, so the browser never shows even one frame of it by its own clock.
  new MutationObserver(pose).observe(document, {
    ...{ childList: true, subtree: true, attributes: true, characterData: true },
  });

  async function quiet() {
    const begun = real.Date.now();
    for (;;) {
      const was = news;
      await Promise.all([...workers].map((w) => w.catchUp()));
      await turns(3);
      if (open.size === 0 && news === was) return;
      if (open.size > 0) await new Promise((done) => real.setTimeout(done, 2));
      if (real.Date.now() - begun > LONGEST) {
        throw new Error(`This did not end: ${[...open.values()].join(", ") || "messages"}`);
      }
    }
  }

  /**
   * The browser itself shows the page whenever it has time, and keeps what it painted for the next time. Which moments those were can
   * be seen in a picture: a letter that was painted halfway its move is one step of a colour off. So between two pictures the page is
   * there, but nothing of it shows, and then the browser paints nothing.
   */
  const shows = (on) => {
    const { style } = document.documentElement;
    if (style.opacity !== (on ? "" : "0")) style.opacity = on ? "" : "0";
  };

  /** So many frames in a row nothing may change about the pointer. */
  const CALM = 6;

  globalThis.theClock = {
    get now() {
      return now;
    },
    /** Waits until nothing happens any more, without time passing. */
    async rest() {
      shows(false);
      await quiet();
      pose();
    },
    /**
     * One more frame, and this one is painted. It shows until time passes again. When something fades at that moment, time goes on until
     * that is over.
     */
    async paint(ms, what = "all") {
      await quiet();
      for (let k = 0, done = false; !done; k++) {
        if (k === 100)
          throw new Error("Something keeps fading, so there is no moment for a picture");
        done = !fades();
        if (done) {
          paints = what;
          pass(now + ms);
          // It got another size since it was painted, and then it is empty.
          if (what === "rest" && sizeOfCity() !== painted) {
            paints = "all";
            pass(now + ms);
          }
          if (paints === "all") painted = sizeOfCity();
          paints = null;
        } else pass(now + 100);
        await quiet();
        pose();
        // It can begin in this very frame.
        done &&= !fades();
      }
      shows(true);
      // What lies under the mouse the browser works out in the frames after this. It has to be done with that before the picture: the
      // same a few frames in a row.
      let was;
      for (let calm = 0, k = 0; calm < CALM && k < 200; k++) {
        await new Promise((done) => real.requestAnimationFrame(done));
        const lit = [...document.querySelectorAll(":hover, :active")].at(-1);
        calm = lit === was ? calm + 1 : 0;
        was = lit;
      }
    },
    /** Lets so many frames pass, of so many milliseconds each. `until`: stops as soon as this is so. */
    async run(count, ms, until) {
      shows(false);
      for (let i = 0; i < count; i++) {
        await quiet();
        if (until?.()) return true;
        pass(now + ms);
        pose();
      }
      await quiet();
      pose();
      return until ? Boolean(until()) : true;
    },
  };
})();
