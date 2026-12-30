/**
 * What stays in the browser between two visits. Storage can be full, closed or broken, and then a game goes on: it is only not kept.
 * Nothing in here ever throws.
 */
type Area = Pick<Storage, "getItem" | "setItem">;
const area = (): Area | null => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

/** A number that can have been counted. For whoever reads what was kept: it can be anything. */
export const isCount = (n: unknown): n is number => Number.isFinite(n) && (n as number) >= 0;

export interface Kept {
  /** What was written last, or null: never, broken, or of another version. The game looks at every field itself. */
  read(): Record<string, unknown> | null;
  write(game: object): void;
  /** A choice of this device apart from the game, such as less shaking. Null: they never chose. */
  flag(name: string): { read(): boolean | null; write(on: boolean): void };
  /** The same for something with more than two answers. It can be any text that was there: look at it yourself. */
  word(name: string): { read(): string | null; write(text: string): void };
}

/** `key`: as `games:<id>`. Another `version`, and older games start over. */
export function createKept(key: string, version: number, from: () => Area | null = area): Kept {
  const get = (name: string) => {
    try {
      return from()?.getItem(name) ?? null;
    } catch {
      return null;
    }
  };
  const set = (name: string, text: string) => {
    try {
      from()?.setItem(name, text);
    } catch {
      // Not kept.
    }
  };
  const word = (name: string) => {
    const own = `${key}:${name}`;
    return { read: () => get(own), write: (text: string) => set(own, text) };
  };
  return {
    word,
    read() {
      try {
        const data = JSON.parse(get(key) ?? "null");
        const good = data?.version === version && typeof data.game === "object";
        return good ? data.game : null;
      } catch {
        return null;
      }
    },
    write: (game) => set(key, JSON.stringify({ version, game })),
    flag(name) {
      const { read, write } = word(name);
      return {
        read() {
          const kept = read();
          return kept === "1" ? true : kept === "0" ? false : null;
        },
        write: (on) => write(on ? "1" : "0"),
      };
    },
  };
}
/** Whether this device asks for less movement. */
export const wantsCalm = (): boolean => {
  try {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
};
