import { KIND, POSE, type Table } from "./engine";

/** Numbers per piece for the drawer: x y z, the turn as x y z w, and its tag. */
export const PLACE = 8;

/** Pieces for the drawer: `count` of them, `PLACE` numbers each. */
export interface Pieces {
  data: Float32Array;
  count: number;
}

/** Where everything is at one moment. */
export interface Places {
  chips: Pieces;
  /** The chips of other sizes: the first list has those of size 1. */
  sized: readonly Pieces[];
  cards: Pieces;
  /** In the order of the kit, as far as one of them was ever there. */
  prizes: readonly Pieces[];
  shelfZ: number;
  /** How far the boards at the sides are out, from 0 to 1. */
  flaps: number;
}

export interface Motion {
  /** After every step of the table. */
  keep(table: Table): void;
  /** Where everything is, `part` (0 to 1) of the way from the step before to the last one. */
  between(part: number): Places;
}

export const grown = (old: Float32Array, size: number) => {
  if (old.length >= size) return old;
  const more = new Float32Array(Math.max(size, old.length * 2));
  more.set(old);
  return more;
};

/**
 * The last two moments of a table. A screen and the physics do not tick together, so the picture
 * shows a place in between. Without this, half of the chips seem to shake.
 */
export function createMotion(): Motion {
  let was: Float32Array = new Float32Array(0);
  let is: Float32Array = new Float32Array(0);
  let who = new Uint32Array(0);
  let places = 0;
  /** What moves by itself: the shelf, and the boards at the sides. */
  let machineWas: [shelf: number, flaps: number] | null = null;
  let machineIs: [shelf: number, flaps: number] = [0, 0];
  /** By kind: the chips, the cards, and then the prizes. */
  const kinds: Pieces[] = [];
  const known = (kind: number) => {
    while (kinds.length <= kind) {
      kinds.push({ data: new Float32Array((kinds.length === 0 ? 1024 : 16) * PLACE), count: 0 });
    }
    return kinds[kind] as Pieces;
  };

  return {
    keep(table) {
      const before = places;
      places = table.places;
      [was, is] = [grown(is, places * POSE), grown(was, places * POSE)];
      is.set(table.poses());
      const now = table.serials();
      if (who.length < places) {
        const more = new Uint32Array(places * 2);
        more.set(who);
        who = more;
      }
      for (let i = 0; i < places; i++) {
        // Another piece in the same place has no past.
        const fresh = i >= before || who[i] !== now[i];
        if (fresh) was.set(is.subarray(i * POSE, (i + 1) * POSE), i * POSE);
        who[i] = now[i] as number;
      }
      const here: typeof machineIs = [table.shelfZ, table.flapsOut];
      machineWas = machineWas === null ? here : machineIs;
      machineIs = here;
    },
    between(part) {
      for (const pieces of kinds) pieces.count = 0;
      const at = (from: Float32Array, i: number) => from[i] as number;
      for (let o = 0; o < places * POSE; o += POSE) {
        const kind = at(is, o + 7);
        if (kind === KIND.none) continue;
        const into = known(kind);
        const p = into.count++ * PLACE;
        into.data = grown(into.data, p + PLACE);
        const out = into.data;
        for (let k = 0; k < 3; k++) {
          const a = at(was, o + k);
          out[p + k] = a + (at(is, o + k) - a) * part;
        }
        // A turn has two names, q and -q. Go the short way.
        const [ax, ay, az] = [at(was, o + 3), at(was, o + 4), at(was, o + 5)];
        const [bx, by, bz] = [at(is, o + 3), at(is, o + 4), at(is, o + 5)];
        const aw = Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay - az * az));
        const bw = Math.sqrt(Math.max(0, 1 - bx * bx - by * by - bz * bz));
        const b = ax * bx + ay * by + az * bz + aw * bw < 0 ? -part : part;
        const a = 1 - part;
        const [x, y, z, w] = [ax * a + bx * b, ay * a + by * b, az * a + bz * b, aw * a + bw * b];
        const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
        out[p + 3] = x * l;
        out[p + 4] = y * l;
        out[p + 5] = z * l;
        out[p + 6] = w * l;
        out[p + 7] = at(is, o + 6);
      }
      const [shelfZ, flaps] = machineIs.map((now, k) => {
        const old = machineWas?.[k] ?? 0;
        return old + (now - old) * part;
      }) as typeof machineIs;
      return {
        chips: known(KIND.chip),
        sized: kinds.slice(KIND.sized + 1),
        cards: known(KIND.card),
        prizes: kinds.slice(KIND.prize, KIND.sized),
        shelfZ,
        flaps,
      };
    },
  };
}
