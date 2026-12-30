/** What a machine says about what just happened, and what somebody feels in their hand. Pure. */
import type { Told } from "./round";

export interface Says {
  text: string;
  how: "small" | "big" | "bad";
  /** Above which hole, and how many centimetres above it. Null: it is about all of them. */
  at: readonly [hole: number, high: number] | null;
  /** Seconds after the tap. */
  after?: number;
}

/** Null: nothing to say. A picture or a sound tells that already. */
export function saysOf(t: Told): Says | null {
  switch (t.what) {
    case "bonk":
      if (t.grade === 3)
        return { text: `Just in time! +${t.points}`, how: "big", at: [t.hole, 14] };
      return { text: `+${t.points}`, how: t.grade === 2 ? "big" : "small", at: [t.hole, 12] };
    case "helmet":
      return { text: "Once more!", how: "small", at: [t.hole, 14] };
    case "ouch":
      return {
        text: t.points < 0 ? `Not her! ${t.points}` : "Not her!",
        ...{ how: "bad", at: [t.hole, 14] },
      };
    case "out":
      return { text: "He got out!", how: "bad", at: [t.hole, 24] };
    case "cured":
      return {
        text: t.heart ? "Thank you! A heart" : `Thank you! +${t.points}`,
        ...{ how: "big", at: [t.hole, 24] },
      };
    case "slam": {
      const { hits, points } = t;
      const many = hits.length === 1 ? "One" : `${hits.length} at once`;
      // Not before it lands.
      return { text: `${many}! +${points}`, how: "big", at: null, after: 0.3 };
    }
    case "wave":
      return { text: "Faster!", how: "small", at: null };
    case "begins":
      return { text: "Now for real!", how: "big", at: null };
    default:
      return null;
  }
}

/** Milliseconds that it buzzes, rests, buzzes. Null: not at all. */
export function feltOf(t: Told): number[] | null {
  switch (t.what) {
    case "bonk":
      return [t.grade > 1 ? 22 : 12];
    case "helmet":
      return [18];
    case "ouch":
      return [30, 40, 30];
    case "out":
      return [60, 30, 60];
    case "slam":
      return [0, 280, 90];
    default:
      return null;
  }
}
