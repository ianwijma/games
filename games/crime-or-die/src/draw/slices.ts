/** Long work on a page, in slices of a few milliseconds: see `map/bites.ts`. The browser draws and hears who plays in between. */

/** Milliseconds of one slice. With one bite that takes longer than usual it is still no more than one picture or two. */
const SLICE = 8;

/** One piece of work after the other, in the order in which they came in. */
export class Slices {
  /** Each with its `then` at the end of it. */
  private waiting: Generator<void>[] = [];
  private turns: MessageChannel | null = null;

  /**
   * Does all of this work after what was there already, and then calls `then` with what came out. With nothing before it the first slice
   * comes right away, so what is short is done when this comes back.
   */
  add<T>(work: Generator<void, T>, then: (made: T) => void = () => {}) {
    const all = (function* () {
      then(yield* work);
    })();
    this.waiting.push(all);
    if (this.waiting.length === 1) this.slice();
  }

  /** Drops all that is left. No `then` of that comes any more. */
  stop() {
    this.waiting = [];
    this.turns?.port1.close();
    this.turns = null;
  }

  private slice() {
    const until = performance.now() + SLICE;
    const { waiting } = this;
    try {
      for (let now = waiting[0]; now; now = waiting[0]) {
        const { done } = now.next();
        // The work or its `then` can have stopped everything, and begun with something else.
        if (this.waiting !== waiting) return;
        // It leaves the list only after its `then`: what that adds comes behind all the others.
        if (done) waiting.shift();
        if (waiting.length > 0 && performance.now() >= until) return this.later();
      }
    } catch (error) {
      // What came after it counts on it. So nothing of that, and the next one begins with nothing before it.
      if (this.waiting === waiting) this.stop();
      throw error;
    }
  }

  /** Goes on once the browser had its turn. Not with a timer: a browser makes every one of those wait for 4 ms. */
  private later() {
    if (!this.turns) {
      const own = new MessageChannel();
      own.port1.onmessage = () => this.slice();
      this.turns = own;
    }
    this.turns.port2.postMessage(null);
  }
}
