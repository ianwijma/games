// Runs in the page of `speed.mjs` before anything of the game does. The game gets a clock of its own, that goes on by a sixtieth of a
// second per frame, however long that frame took. So frame 200 is the same moment with the same work in it, every time. A frame ends
// when the browser itself asks for the next one, and what is timed is timed by the real clock.
//
// Plain JavaScript in one function, because it goes over as text.
(() => {
  const FRAME = 1000 / 60;
  /** Noon on a Thursday. It only has to be the same every time. */
  const START = Date.UTC(2026, 0, 1, 12);
  const RealDate = globalThis.Date;
  const realNow = performance.now.bind(performance);
  const realFrame = globalThis.requestAnimationFrame.bind(globalThis);

  let now = 0;
  let ids = 0;
  const timers = new Map();
  let frames = new Map();

  globalThis.Date = class extends RealDate {
    constructor(...given) {
      if (given.length === 0) super(START + now);
      else super(...given);
    }
    static now() {
      return Math.floor(START + now);
    }
  };
  Object.defineProperty(Performance.prototype, "now", { configurable: true, value: () => now });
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

  let seed = 0x2f6e2b1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };

  /** Milliseconds of script since the last frame, outside the frame itself. */
  let between = 0;
  // React does its work in messages to itself.
  const port = Object.getOwnPropertyDescriptor(MessagePort.prototype, "onmessage");
  Object.defineProperty(MessagePort.prototype, "onmessage", {
    ...port,
    set(what) {
      const timed = (event) => {
        const begun = realNow();
        what.call(this, event);
        between += realNow() - begun;
      };
      port.set.call(this, typeof what === "function" ? timed : what);
    },
  });

  function pass() {
    now += FRAME;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, t] = due;
      if (t.every) t.at += t.every;
      else timers.delete(id);
      t.what(...t.given);
    }
    const all = frames;
    frames = new Map();
    for (const what of all.values()) what(now);
  }

  globalThis.theClock = {
    /** Lets so many frames pass. Gives the milliseconds of script in each, and those until the browser asked for the next one. */
    run: (count) =>
      new Promise((done) => {
        const [script, whole] = [[], []];
        let [begun, busy] = [Number.NaN, 0];
        const next = () => {
          const at = realNow();
          if (!Number.isNaN(begun)) {
            script.push(busy + between);
            whole.push(at - begun);
          }
          if (script.length === count) return done({ script, whole });
          realFrame(next);
          [begun, between] = [at, 0];
          pass();
          // What the frame left for right after it, such as a promise, belongs to it.
          queueMicrotask(() => {
            busy = realNow() - at;
          });
        };
        realFrame(next);
      }),
    /** Some real time, in which none passes for the game. */
    rest: () => new Promise((done) => realFrame(() => realFrame(done))),
  };
})();
