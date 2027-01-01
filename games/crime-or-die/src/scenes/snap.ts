/**
 * Everything that something holds, as plain values: also what is private, and what somebody adds to it later. What is left out
 * has to be named, on the door. It only looks: no getter and no method of the game runs.
 *
 * What is no plain value gets a sign in front of it, so it is never the same as a text: `@town.police` is a thing that is written
 * out there, and `#NaN` is something that JSON does not know. A text that begins with one of those signs gets a `'` in front.
 */
export type Plain = string | number | boolean | null | Plain[] | { [name: string]: Plain };
export type Bag = { [name: string]: Plain };

/** What the door says about the things of the game. */
export interface Shape {
  /** The name of something that follows from the map, so it never changes. Null: nobody has to know that it is there. */
  named(o: object): string | null | undefined;
  /** What something is called that is written out where it is met first. Not given: it is called after that place. */
  titled(o: object): string | undefined;
  /** The fields of this one that are left out. */
  without(o: object): ReadonlySet<string> | undefined;
  /** The maps and sets in this one in which the game only looks things up, so their order says nothing. */
  unordered(o: object): ReadonlySet<string> | undefined;
  /** What has to be worked out, because how it is kept depends on when somebody looked. */
  also(o: object): Readonly<Record<string, unknown>> | undefined;
}

const isEmpty = (v: Plain) => typeof v === "object" && v !== null && Object.keys(v).length === 0;
/** A colour, a spot or a stretch: a few numbers together are a value, whoever else has the same ones. */
const isValue = (v: object): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.length <= 4 && v.every((n) => typeof n === "number");
/** Not a list, a map or something else that is made of entries. */
const hasFields = (v: object) => Object.prototype.toString.call(v) === "[object Object]";
type Weak = WeakMap<object, unknown> | WeakSet<object>;
type Holder = Record<string, unknown>;

/** Text as a short number, 53 bits of it (cyrb53). */
export function short(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** So many numbers in a row nobody reads, such as the way to an exit from every spot in a station: how many, and one for all. */
const LONG = 64;
const isNumber = (v: Plain) =>
  typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && v[0] === "#");
function brief<T extends Plain[] | Bag>(all: T): T | string {
  const list = Object.values(all) as Plain[];
  if (list.length <= LONG || !list.every(isNumber)) return all;
  return `#${list.length} numbers ${short(JSON.stringify(all))}`;
}

/** Every bit of a number. JSON makes `null` of the broken ones, and loses that a zero is below zero. */
const exact = (v: number): Plain =>
  !Number.isFinite(v) || Object.is(v, -0) ? `#${Object.is(v, -0) ? "-0" : v}` : v;
const text = (v: string) => (/^['@#]/.test(v) ? `'${v}` : v);

/** Makes the plain values of one moment. */
export class Snap {
  /** In what everything was met first, and as which field. */
  private readonly met = new Map<object, readonly [within: object | null, as: string]>();
  private readonly titles = new Map<string, object>();
  private readonly weak: { of: Weak; into: Bag; asked: number }[] = [];
  /** What moved away from a thing, and what is shown in it instead: see `before`. */
  private readonly hidden = new Map<object, Set<string>>();
  private readonly shown = new Map<object, Holder>();

  constructor(
    private readonly shape: Shape,
    /** What has a place of its own in the fingerprint, and only its name everywhere else. */
    private readonly names: ReadonlyMap<object, string> = new Map(),
  ) {}

  /** One thing with all that is in it, at this place in the fingerprint. */
  whole(o: object, as: string): Bag {
    this.meets(o, null, as);
    return this.fields(o) as Bag;
  }
  all(list: readonly object[], as: string): Plain[] {
    return list.map((o, k) => this.whole(o, `${as}.${k}`));
  }

  /**
   * Shows a thing as it was before the code moved, so everything in it is met in the old order and has its old name. Gives the rules
   * that found something. Call it before `whole`.
   *
   * A `!` behind a name, as in `spills!.oil`: that thing is still there, and the state goes back into it. Without the sign every step of the
   * way has to be free.
   */
  before(root: object, moved: Readonly<Record<string, string>>): string[] {
    const rules = Object.entries(moved);
    const twice = rules.find(([, to], k) => rules.some(([, other], n) => n < k && other === to));
    if (twice) throw new Error(`MOVED names ${twice[1]} twice`);
    const found = rules.flatMap(([from, to]) => {
      const way = from.split(".");
      const last = way.pop() as string;
      let at: unknown = root;
      for (const step of way) at = this.held(at, step)?.value;
      const own = this.held(at, last);
      return own ? [{ from, to, last, at: at as object, value: own.value }] : [];
    });
    // First all of them away, and then to their places: two can change places.
    for (const { at, last } of found) {
      this.hidden.set(at, (this.hidden.get(at) ?? new Set<string>()).add(last));
    }
    for (const { from, to, value } of found) {
      const way = to.split(".");
      let at = root;
      way.forEach((name, k) => {
        if (name.endsWith("!")) {
          const own = name.slice(0, -1);
          const thing = this.standing(at, own);
          const says = `MOVED puts ${from} at ${to}, but`;
          if (k === way.length - 1) throw new Error(`${says} it has no name in there`);
          if (!thing) throw new Error(`${says} ${own} is no thing that is written out there`);
          at = thing;
          return;
        }
        if (!this.isFree(at, name)) {
          throw new Error(`MOVED puts ${from} at ${to}, but ${name} is taken by something else`);
        }
        const own = k === way.length - 1 ? value : {};
        this.shown.set(at, { ...this.shown.get(at), [name]: own });
        at = own as object;
      });
    }
    return found.map((f) => f.from);
  }
  /**
   * Whether there is nothing at all at this place: no field, also not an empty one, nothing that the door works out, nothing that
   * moved there, and nothing that is left out. A field that moved away itself leaves its place free.
   */
  private isFree(at: object, name: string): boolean {
    const isField = Object.hasOwn(at, name) && !this.hidden.get(at)?.has(name);
    const [also, shown] = [this.shape.also(at), this.shown.get(at)];
    const isThere = [also, shown].some((more) => more !== undefined && name in more);
    return !isField && !isThere && !this.shape.without(at)?.has(name);
  }
  /**
   * The thing with fields that is written out at this place: its own, or one that another rule put there. Null when there is none, and also
   * when the fingerprint does not write it out here. Then what goes into it would be seen by nobody.
   */
  private standing(at: object, name: string): object | null {
    const put = this.shown.get(at)?.[name];
    const isGone = this.hidden.get(at)?.has(name) || this.shape.without(at)?.has(name);
    const also = this.shape.also(at);
    if (put === undefined && (isGone || (also && name in also))) return null;
    // Not `??`: a rule can put a null there, and what stood there before is hidden then.
    const thing = put === undefined ? this.held(at, name)?.value : put;
    if (typeof thing !== "object" || thing === null || !hasFields(thing)) return null;
    const isElsewhere = this.names.has(thing) || this.met.has(thing);
    return isElsewhere || this.shape.named(thing) !== undefined ? null : thing;
  }
  /** What a thing has under a name, without running a getter. */
  private held(at: unknown, name: string): { value: unknown } | null {
    if (typeof at !== "object" || at === null) return null;
    if (at instanceof Map) return at.has(name) ? { value: at.get(name) } : null;
    const value = Object.getOwnPropertyDescriptor(at, name)?.value;
    return value === undefined ? null : { value };
  }

  /**
   * Fills in what weak maps and sets hold. Nobody can list that, but they can be asked about everything that was met. Call it last.
   */
  ends() {
    for (let more = true; more; ) {
      more = false;
      const all = [...this.names.keys(), ...this.met.keys()];
      for (const one of this.weak) {
        for (const o of all.slice(one.asked)) {
          if (!one.of.has(o)) continue;
          const name = this.nameOf(o);
          one.into[name] = "get" in one.of ? this.of(one.of.get(o), one.of, name) : true;
        }
        one.asked = all.length;
      }
      // What was in there can be a key itself.
      more = this.names.size + this.met.size > all.length;
    }
  }

  private meets(o: object, within: object | null, as: string) {
    this.met.set(o, [within, as]);
    const title = this.shape.titled(o);
    if (title !== undefined && !this.titles.has(title)) this.titles.set(title, o);
  }
  private nameOf(o: object): string {
    const own = this.names.get(o);
    if (own !== undefined) return own;
    const title = this.shape.titled(o);
    if (title !== undefined && this.titles.get(title) === o) return title;
    const [within, as] = this.met.get(o) as readonly [object | null, string];
    return within ? `${this.nameOf(within)}.${as}` : as;
  }

  /** A value in a list, where something has to be. */
  private of(v: unknown, within: object, as: string, loose = false): Plain {
    return (
      this.plain(v, within, as, loose) ?? (typeof v === "object" ? "#left out" : `#${typeof v}`)
    );
  }
  /** Undefined: it says nothing about the game, such as a function or something that is only a cache of the map. */
  plain(v: unknown, within: object | null, as: string, loose = false): Plain | undefined {
    if (typeof v === "number") return exact(v);
    if (typeof v === "string") return text(v);
    if (typeof v === "boolean" || v === null) return v;
    if (typeof v !== "object") return undefined;
    if (isValue(v)) return v.map(exact);
    if (this.names.has(v)) return `@${this.nameOf(v)}`;
    const name = this.shape.named(v);
    if (name !== undefined) return name === null ? undefined : `@${name}`;
    if (this.met.has(v)) return `@${this.nameOf(v)}`;
    this.meets(v, within, as);
    const own = this.fields(v, loose);
    // What only held something that moved was not there before.
    return this.hidden.has(v) && isEmpty(own) ? undefined : own;
  }

  /** `loose`: the order of this map or set says nothing. */
  private fields(o: object, loose = false): Plain {
    const gone = this.hidden.get(o);
    if (Array.isArray(o)) {
      return brief(o.flatMap((v, k) => (gone?.has(String(k)) ? [] : [this.of(v, o, String(k))])));
    }
    if (ArrayBuffer.isView(o)) {
      const list = o instanceof DataView ? new Uint8Array(o.buffer, o.byteOffset, o.byteLength) : o;
      return brief(Array.from(list as Uint8Array, exact));
    }
    if (o instanceof ArrayBuffer) return brief(Array.from(new Uint8Array(o)));
    if (o instanceof WeakMap || o instanceof WeakSet) {
      const into: Bag = {};
      this.weak.push({ of: o, into, asked: 0 });
      return into;
    }
    if (o instanceof Map || o instanceof Set) return this.entries(o, loose, gone);
    if (!hasFields(o)) {
      const tag = Object.prototype.toString.call(o);
      throw new Error(
        `A fingerprint cannot look into ${tag}. Handle it in snap.ts, or name it on the door`,
      );
    }
    const [without, unordered] = [this.shape.without(o), this.shape.unordered(o)];
    const also = this.shape.also(o);
    // Two with one name: the field would not be in there, and nobody would hear that. When it is left out by name that is meant.
    for (const k in also) {
      if (!Object.hasOwn(o, k) || without?.has(k) || gone?.has(k)) continue;
      const kind = o.constructor?.name ?? "Something";
      throw new Error(
        `${kind} has a field ${k}, and the door works out something of that name for it. Give the field another name, or name it under WITHOUT`,
      );
    }
    const more = { ...also, ...this.shown.get(o) };
    const out: Bag = {};
    // By name, so it is the same when only the order in the source changes.
    for (const k of new Set([...Object.keys(o), ...Object.keys(more)].sort())) {
      if (!(k in more) && (without?.has(k) || gone?.has(k))) continue;
      const v = this.plain((k in more ? more : (o as Holder))[k], o, k, unordered?.has(k));
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  private entries(
    o: Map<unknown, unknown> | Set<unknown>,
    loose: boolean,
    gone?: Set<string>,
  ): Plain {
    if (!loose) {
      if (o instanceof Set) return Array.from(o, (v, k) => this.of(v, o, String(k)));
      const pairs = [...o].filter(([k]) => typeof k !== "string" || !gone?.has(k));
      return pairs.map(([k, v], n) => [this.of(k, o, `${n}.0`), this.of(v, o, `${n}.1`)]);
    }
    const list = Array.from(o.keys(), (k) => {
      const key = this.of(k, o, "key");
      return { k, name: typeof key === "string" ? key : JSON.stringify(key) };
    });
    const out: Bag = {};
    for (const { k, name } of list.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (typeof k === "string" && gone?.has(k)) continue;
      out[name] = o instanceof Map ? this.of(o.get(k), o, name) : true;
    }
    return o instanceof Map ? brief(out) : out;
  }
}

const nothing = () => undefined;
const BARE: Shape = {
  named: nothing,
  titled: nothing,
  without: nothing,
  unordered: nothing,
  also: nothing,
};
/** Values of which nothing has a name. */
export function plain(v: unknown): Plain {
  const snap = new Snap(BARE);
  const own = snap.plain(v, null, "it") ?? null;
  snap.ends();
  return own;
}
/** One number for all that is in something. In which order its fields were written says nothing, and that of a list does. */
export const digest = (v: unknown): string => short(JSON.stringify(plain(v)));
