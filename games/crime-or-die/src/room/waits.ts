/** A worker makes its world at once, but the file of an old city takes a moment to open. */

/** What the runtime needs from the thread it runs in. */
export interface Scope {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

/**
 * The same thread, but some messages wait until something is there, and all that come after them too. So the
 * order never changes. `before` gives null for a message that can go on at once.
 */
export function waits(scope: Scope, before: (message: unknown) => Promise<void> | null): Scope {
  return {
    postMessage: (message) => scope.postMessage(message),
    addEventListener(type, listener) {
      let queue: { data: unknown }[] | null = null;
      const handle = (event: { data: unknown }) => {
        if (queue) {
          queue.push(event);
          return;
        }
        const wait = before(event.data);
        if (!wait) return listener(event);
        const own: { data: unknown }[] = [];
        queue = own;
        const goOn = () => {
          queue = null;
          listener(event);
          // One of these can have to wait as well. Then the rest lines up behind it again.
          for (const next of own) handle(next);
        };
        // Also when it went wrong: whoever needs it says so itself.
        wait.then(goOn, goOn);
      };
      scope.addEventListener(type, handle);
    },
  };
}
