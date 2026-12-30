/**
 * What is not the same between two films of the same scene: the first second, and the first field in it. It imports nothing that
 * runs, so a script can load this file in Node as it is.
 */
import type { Film } from "./kit";
import type { Plain } from "./print";

export interface Field {
  /** Where it is, such as `town.cars.3.x`. */
  field: string;
  /** Not given: it is not there on that side. */
  was?: Plain | undefined;
  is?: Plain | undefined;
}
/** The films of one side, and the names on its door. */
export interface Reel {
  door: readonly string[];
  films: readonly Film[];
}
export type Verdict = { scene: string } & (
  | { says: "same"; seconds: number }
  | { says: "differs"; second: number; first: Field; more: number }
  /** The base cannot play it, because its door does not have everything yet. */
  | { says: "new"; lacks: readonly string[] }
  /** It stops halfway on the side that is checked. */
  | { says: "broken"; why: string }
);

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
  if (is.failed !== undefined) return { scene, says: "broken", why: is.failed };
  const most = Math.max(was.seconds.length, is.seconds.length);
  for (let k = 0; k < most; k++) {
    const [first, ...more] = fieldsOf(was.seconds[k], is.seconds[k]);
    if (first) return { scene, says: "differs", second: k + 1, first, more: more.length };
  }
  if (was.failed === undefined) return { scene, says: "same", seconds: most };
  const first = { field: "failed", was: was.failed };
  return { scene, says: "differs", second: most + 1, first, more: 0 };
}

/** All scenes of `is` against the same ones of `was`. */
export function compareAll(was: Reel, is: Reel): Verdict[] {
  const lacks = is.door.filter((name) => !was.door.includes(name));
  return is.films.map((film): Verdict => {
    const { scene, failed } = film;
    if (failed !== undefined) return { scene, says: "broken", why: failed };
    const old = was.films.find((f) => f.scene === scene);
    const isNew = !old || (old.failed !== undefined && lacks.length > 0);
    return isNew ? { scene, says: "new", lacks } : compare(old, film);
  });
}

const text = (v: Plain | undefined) => {
  const all = v === undefined ? "nothing" : JSON.stringify(v);
  return all.length > 200 ? `${all.slice(0, 200)}…` : all;
};
/** For who reads the log. */
export function tell(v: Verdict): string {
  switch (v.says) {
    case "same":
      return `${v.scene}: the same, ${v.seconds} seconds`;
    case "new":
      return `${v.scene}: new. The base cannot play it yet${v.lacks.length > 0 ? `: its door lacks ${v.lacks.join(", ")}` : ""}`;
    case "broken":
      return `${v.scene}: BROKEN. ${v.why}`;
    case "differs": {
      const { field, was, is } = v.first;
      const more = v.more > 0 ? `\n  and ${v.more} more fields in that second` : "";
      return `${v.scene}: DIFFERENT in second ${v.second}, at ${field}\n  was ${text(was)}\n  is  ${text(is)}${more}`;
    }
  }
}
