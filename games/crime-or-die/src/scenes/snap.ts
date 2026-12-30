/**
 * Everything that something holds, as plain values: also what is private, and what somebody adds to it later. What is left out
 * has to be named, on the door. It only looks: no getter and no method of the game runs.
 */
export type Plain = string | number | boolean | null | Plain[] | { [name: string]: Plain };

export interface Known {
  /** Things that are written out in one place, and that have only their name everywhere else. */
  names: ReadonlyMap<object, string>;
  /** The name of something that follows from the map, so it never changes. Null: nobody has to know that it is there. */
  named: (o: object) => string | null | undefined;
  /** The fields of this one that are left out. */
  without: (o: object) => ReadonlySet<string> | undefined;
}

/** Every bit of a number. JSON would make `null` of the broken ones, and would lose that a zero is below zero. */
export const exact = (v: number): Plain =>
  !Number.isFinite(v) ? String(v) : Object.is(v, -0) ? "-0" : v;

/** Makes the plain values of one moment. Each thing is written out once: where it is met again it says `(seen)`. */
export class Snap {
  private readonly seen = new Set<object>();
  constructor(private readonly known: Known) {}

  /** One thing, also when it has a name. */
  whole(o: object, without?: ReadonlySet<string>): Plain {
    this.seen.add(o);
    return this.fields(o, without ?? this.known.without(o));
  }
  all(list: readonly object[]): Plain[] {
    return list.map((o) => this.whole(o));
  }
  /** Undefined: it says nothing about the game, such as a function or something that is only a cache of the map. */
  of(v: unknown): Plain | undefined {
    if (typeof v === "number") return exact(v);
    if (typeof v === "string" || typeof v === "boolean" || v === null) return v;
    if (typeof v !== "object") return undefined;
    const name = this.known.names.get(v) ?? this.known.named(v);
    if (name !== undefined) return name ?? undefined;
    if (this.seen.has(v)) return "(seen)";
    this.seen.add(v);
    return this.fields(v, this.known.without(v));
  }

  private fields(o: object, without?: ReadonlySet<string>): Plain {
    // The order counts: what comes first in a list or a map also goes first.
    if (Array.isArray(o)) return o.map((v) => this.of(v) ?? null);
    if (ArrayBuffer.isView(o)) return Array.from(o as Uint8Array, exact);
    if (o instanceof Set) return Array.from(o, (v) => this.of(v) ?? null);
    if (o instanceof Map) return Array.from(o, (p) => p.map((v) => this.of(v) ?? null));
    if (o instanceof WeakMap || o instanceof WeakSet) return this.behind(o);
    const out: { [name: string]: Plain } = {};
    // By name, so it is the same when only the order in the source changes.
    for (const k of Object.keys(o).sort()) {
      if (without?.has(k)) continue;
      const v = this.of((o as Record<string, unknown>)[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  /** Nobody can list what a weak map holds. But it can be asked about everything that has a name. */
  private behind(o: WeakMap<object, unknown> | WeakSet<object>): Plain {
    const out: { [name: string]: Plain } = {};
    for (const [thing, name] of this.known.names) {
      if (!o.has(thing)) continue;
      out[name] = (o instanceof WeakMap ? this.of(o.get(thing)) : true) ?? null;
    }
    return out;
  }
}
