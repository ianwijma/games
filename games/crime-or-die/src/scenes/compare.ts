/**
 * What is not the same between two films of the same scene: the first moment, and the first field in it. It imports nothing that
 * runs, so a script can load this file in Node as it is.
 */
import type { Film } from "./kit";
import type { Plain } from "./snap";

export interface Field {
  /** Where it is, such as `town.cars.3.x`. */
  field: string;
  /** Not given: it is not there on that side. */
  was?: Plain | undefined;
  is?: Plain | undefined;
}
export type Verdict = { scene: string } & (
  | { says: "same"; prints: number }
  /** `second`: how many seconds from the beginning. `more`: how many other fields differ in that fingerprint. */
  | { says: "differs"; second: number; first: Field; more: number }
  /** The base cannot play it: the scene asked for something that its door does not have yet. */
  | { says: "new"; lacks: string }
  /** It stops halfway, on the side that is checked or on the base. */
  | { says: "broken"; side: "base" | "head"; why: string }
  /** One of the two sides did not play it at all. */
  | { says: "missing"; side: "base" | "head" }
);
/** Whether a pull request may go in with this. A scene that is new was not compared with anything. */
export const isFine = ({ says }: Verdict): boolean => says === "same" || says === "new";

const isBag = (v: Plain | undefined): v is Plain[] | { [name: string]: Plain } =>
  typeof v === "object" && v !== null;

/** Every field that is not the same, the first one first. */
export function* fieldsOf(was?: Plain, is?: Plain, field = ""): Generator<Field> {
  if (was === is) return;
  if (!isBag(was) || !isBag(is) || Array.isArray(was) !== Array.isArray(is)) {
    yield { field, was, is };
    return;
  }
  const [a, b] = [was, is] as [Record<string, Plain>, Record<string, Plain>];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    yield* fieldsOf(a[k], b[k], field ? `${field}.${k}` : k);
  }
}

/** One scene, played twice. */
export function compare(was: Film, is: Film): Verdict {
  const { scene } = is;
  if (is.failed !== undefined) return { scene, says: "broken", side: "head", why: is.failed };
  if (was.lacks !== undefined) return { scene, says: "new", lacks: was.lacks };
  if (was.failed !== undefined) return { scene, says: "broken", side: "base", why: was.failed };
  const most = Math.max(was.prints.length, is.prints.length);
  for (let k = 0; k < most; k++) {
    const [a, b] = [was.prints[k], is.prints[k]];
    // As text: that says nearly always that all of it is the same, and quickly.
    if (a === b) continue;
    const [old, now] = [a, b].map((t) => (t === undefined ? undefined : (JSON.parse(t) as Plain)));
    const [first, ...more] = fieldsOf(old, now);
    // Only the order of the names is another one.
    if (!first) continue;
    const { step } = (now ?? old) as { step: number };
    return { scene, says: "differs", second: step / 60, first, more: more.length };
  }
  return { scene, says: "same", prints: most };
}

/** A film as a file: how it went on the first line, and then a line for every fingerprint. Many of them make a big file. */
export const toLines = ({ prints, ...film }: Film): string =>
  [JSON.stringify(film), ...prints].join("\n");
export function fromLines(file: string): Film {
  const [first = "", ...prints] = file.split("\n");
  return { ...(JSON.parse(first) as Omit<Film, "prints">), prints };
}
/**
 * The name of the file of every scene. Two scenes with the same one would write over each other, and then one of them is never
 * compared. So that stops before anything is played.
 */
export function filesOf(scenes: readonly string[]): Record<string, string> {
  const by = new Map<string, string>();
  for (const scene of scenes) {
    const file = `${scene.replaceAll("/", "-")}.jsonl`;
    const other = by.get(file);
    if (other !== undefined) {
      throw new Error(`Two scenes have the same file, ${file}: ${other} and ${scene}. Rename one.`);
    }
    by.set(file, scene);
  }
  return Object.fromEntries([...by].map(([file, scene]) => [scene, file]));
}

/** All scenes of the pull request against the same ones of its base. */
export function compareAll(base: readonly Film[], head: readonly Film[]): Verdict[] {
  const gone = base.filter((f) => !head.some((o) => o.scene === f.scene));
  return [
    ...head.map((film): Verdict => {
      const old = base.find((f) => f.scene === film.scene);
      return old ? compare(old, film) : { scene: film.scene, says: "missing", side: "base" };
    }),
    ...gone.map(({ scene }): Verdict => ({ scene, says: "missing", side: "head" })),
  ];
}

const text = (v: Plain | undefined) => {
  const all = v === undefined ? "nothing" : JSON.stringify(v);
  return all.length > 200 ? `${all.slice(0, 200)}…` : all;
};
/** For who reads the log. */
export function tell(v: Verdict): string {
  switch (v.says) {
    case "same":
      return `${v.scene}: the same, ${v.prints} fingerprints`;
    case "new":
      return `${v.scene}: new. The base cannot play it yet: its door has no ${v.lacks}`;
    case "broken":
      return `${v.scene}: BROKEN on the ${v.side}. ${v.why}`;
    case "missing":
      return `${v.scene}: MISSING on the ${v.side}`;
    case "differs": {
      const { field, was, is } = v.first;
      const more = v.more > 0 ? `\n  and ${v.more} more fields at that moment` : "";
      return `${v.scene}: DIFFERENT after ${+v.second.toFixed(2)} seconds, at ${field}\n  was ${text(was)}\n  is  ${text(is)}${more}`;
    }
  }
}
