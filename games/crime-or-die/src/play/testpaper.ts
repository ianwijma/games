/** A town of paper, for the tests of the lists: `systems.test.ts` for the town, and `room/pagesystems.test.ts` for a page. */
import { STEP } from "../drive/car";
import type { Town } from "./town";

/** A town that does nothing, and says what is called on it and where in it something is. A page is one too. */
export function paper<T extends Town = Town>() {
  const [calls, reads]: [string[], string[]] = [[], []];
  const ways = new WeakMap<object, string>();
  const say = (v: unknown) => {
    if (v === STEP) return "STEP";
    if (Array.isArray(v)) return `[${v}]`;
    return (typeof v === "function" && ways.get(v)) || String(v);
  };
  const at = (way: string): object => {
    const own = way.replace(/^systems\./, "");
    const one = new Proxy(() => {}, {
      get(_, name) {
        if (way !== "") return at(`${way}.${String(name)}`);
        reads.push(String(name));
        return at(String(name));
      },
      apply(_, __, given: unknown[]) {
        const all = given.map(say).join(", ");
        calls.push(all === "" ? own : `${own}(${all})`);
      },
    });
    ways.set(one, own);
    return one;
  };
  return { town: at("") as T, calls, reads, nameOf: (o: object) => ways.get(o) };
}
/** What each line calls. One that forgets the `()` calls nothing. */
export function called<T extends Town>(list: readonly ((town: T) => void)[]): string[] {
  return list.map((go) => {
    const { town, calls } = paper<T>();
    go(town);
    return calls.join(" and ") || "nothing";
  });
}
