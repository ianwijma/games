/**
 * Any plain data, such as a `City`, as JSON plus one long row of bytes. Every list of numbers in it
 * leaves a small note behind: what kind, how long, in rows of how many. The bytes lie in the order of
 * those notes. It knows nothing about cities, so a new field in one needs no change here.
 */
import { damaged } from "./error";
import { fromBytes, KINDS, type Kind, type Numbers, strideOf, toBytes } from "./numbers";

/** Marks such a note. No field in a city may be called this. */
const NOTE = "@";
interface Note {
  [NOTE]: Kind;
  long: number;
  by: number;
}

/** Numbers that JSON does not know. A 0 below zero counts: it gives another map code. */
const ODD: Record<string, number> = {
  "-0": -0,
  NaN: Number.NaN,
  Infinity: Number.POSITIVE_INFINITY,
  "-Infinity": Number.NEGATIVE_INFINITY,
};

/** Nothing of a class of its own. Wherever it was made: what a worker or another window hands over can have an `Object` of its own. */
const isPlain = (value: object): boolean => {
  const kind = Object.getPrototypeOf(value);
  if (kind === null || kind === Object.prototype) return true;
  return Object.getPrototypeOf(kind) === null && Object.hasOwn(kind, "isPrototypeOf");
};
/** What a list of numbers says it is itself, in any window: a field of that name on the list does not count. */
const nameOf = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype),
  Symbol.toStringTag,
)?.get;
const kindOf = (value: ArrayBufferView): Kind | undefined => {
  const name = nameOf?.call(value);
  return (Object.keys(KINDS) as Kind[]).find((k) => KINDS[k].name === name);
};

/** Fields that are `undefined` are left out, as if they were never there. */
export function flatten(value: unknown, columns: Uint8Array<ArrayBuffer>[]): unknown {
  if (typeof value === "string" || typeof value === "boolean" || value === null) return value;
  if (typeof value === "number") {
    if (Object.is(value, -0)) return { [NOTE]: "-0" };
    return Number.isFinite(value) ? value : { [NOTE]: String(value) };
  }
  if (Array.isArray(value)) return value.map((part) => flatten(part, columns));
  if (ArrayBuffer.isView(value)) {
    const kind = kindOf(value);
    if (!kind) throw new TypeError(`A level cannot hold a ${value.constructor.name}`);
    const list = value as Numbers;
    const by = strideOf(list);
    columns.push(toBytes(list, by));
    return { [NOTE]: kind, long: list.length, by } satisfies Note;
  }
  // Better to stop here than to save a map with something missing.
  if (typeof value !== "object" || !isPlain(value) || NOTE in value) {
    throw new TypeError(`A level cannot hold this: ${String(value)}`);
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, part]) => part !== undefined)
      .map(([name, part]) => [name, flatten(part, columns)]),
  );
}

const isCount = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;

/** Puts the lists back where the notes are. It believes nothing: anybody can have written the file. */
export class Restorer {
  private at = 0;
  constructor(private readonly bytes: Uint8Array) {}

  restore(value: unknown): unknown {
    if (typeof value !== "object" || value === null) return value;
    if (Array.isArray(value)) return value.map((part) => this.restore(part));
    if (Object.hasOwn(value, NOTE)) return this.read(value as Partial<Note>);
    return Object.fromEntries(
      Object.entries(value).map(([name, part]) => [name, this.restore(part)]),
    );
  }

  private read({ [NOTE]: kind, long, by }: Partial<Note>): number | Numbers {
    if (typeof kind !== "string") throw damaged();
    if (Object.hasOwn(ODD, kind)) return ODD[kind] as number;
    if (!Object.hasOwn(KINDS, kind) || !isCount(long) || !isCount(by)) throw damaged();
    const from = this.at;
    const to = from + long * KINDS[kind].BYTES_PER_ELEMENT;
    // Only what is really in the file gets memory.
    if (to > this.bytes.length || by === 0 || long % by !== 0) throw damaged();
    this.at = to;
    return fromBytes(kind, long, by, this.bytes.subarray(from, to));
  }

  /** Every byte has been used, and none is missing. */
  get done(): boolean {
    return this.at === this.bytes.length;
  }
}
