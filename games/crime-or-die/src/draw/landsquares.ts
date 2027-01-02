/**
 * The lands beside the city on a map of the phone, over the sea of `squares.ts`: coast, rivers and what kind of forest it is, out of the same
 * lines as the land itself. Its squares count from the middle of the land, so they are the squares of its pieces.
 */
import type { LandPart, Soil } from "../map/land";
import { SOILS } from "../map/land";
import { type KnownLand, makerOf } from "../map/lands";
import type { LandHelp } from "./landhelp";
import { type At, type Look, type Part, sheetOf, Tiles } from "./tiles";

/** What each soil looks like on a map. Rivers and sand are as in the city: see `INK` in `squares.ts`. */
const INKS: Readonly<Record<Soil, string>> = {
  ...{ shallow: "#25457a", sand: "#c9b88a", grass: "#3d6a48", rock: "#5d5a68" },
  ...{ jungle: "#25553a", dense: "#1b4330", river: "#2a4c86", mud: "#6b573f", flooded: "#27504e" },
};
/** What is less clear than this is not drawn: on a map shallow water has an edge. */
const CLEAR = 90;
/** Metres in a pixel for a land that has no levels: it is small, and looks the same from everywhere. */
const SMALL = 4;

/** Paints all that lies flat. What lies next to each other in one colour is one shape, or you would see a line between two triangles. */
function paints(c: CanvasRenderingContext2D, { ground, soil, clear }: LandPart) {
  let open = -1;
  for (let t = 0; t < soil.length; t++) {
    const at = (n: number) => ground[t * 6 + n] as number;
    if (Math.max(...clear.subarray(t * 3, t * 3 + 3)) < CLEAR) continue;
    const kind = soil[t] as number;
    if (kind !== open) {
      if (open >= 0) c.fill();
      open = kind;
      c.fillStyle = INKS[SOILS[kind] ?? "rock"];
      c.beginPath();
    }
    // All of them the same way round: two that lie over each other the other way round would be a hole.
    const turns = (at(2) - at(0)) * (at(5) - at(1)) - (at(4) - at(0)) * (at(3) - at(1)) > 0;
    const [b, d] = turns ? [2, 4] : [4, 2];
    c.moveTo(at(0), at(1));
    c.lineTo(at(b), at(b + 1));
    c.lineTo(at(d), at(d + 1));
    c.closePath();
  }
  if (open >= 0) c.fill();
}

/** One land on a map. */
export class LandSquares {
  private readonly tiles: Tiles;
  private isAsked = false;
  constructor(
    readonly known: KnownLand,
    /** Who makes its plan, now. Null: this page. */
    private readonly helps: () => LandHelp | null,
  ) {
    const { reach } = known.land;
    this.tiles = new Tiles(
      (part, at) => this.make(part, at),
      (side, i, j) => {
        const off = (k: number) => Math.max(0, k * side, -(k + 1) * side);
        return off(i) ** 2 + off(j) ** 2 < reach * reach;
      },
    );
  }

  /** As `Tiles.paint`, in places of the world. */
  paint(
    c: CanvasRenderingContext2D,
    look: Look,
    isBusy: boolean,
  ): { made: boolean; missing: boolean } {
    const { middle, reach } = this.known.land;
    const [left, top] = [look.left - middle.x, look.top - middle.y];
    if (left > reach || top > reach || left + look.wide / look.k < -reach)
      return { made: false, missing: false };
    if (top + look.high / look.k < -reach) return { made: false, missing: false };
    if (!this.isReady()) return { made: false, missing: true };
    return this.tiles.paint(c, { ...look, left, top }, isBusy);
  }

  /** The plan takes too long for a picture, so a worker makes it when there is one. */
  private isReady(): boolean {
    const { known } = this;
    const help = this.helps();
    if (known.isPlanned || !help || makerOf(known.land.key) === null) return true;
    if (this.isAsked) return false;
    this.isAsked = true;
    help.ask(
      { land: known.land, of: "plan" },
      (made) => {
        if ("plan" in made) known.takes(made.plan);
        help.rests();
      },
      // Then this page makes it after all.
      () => void known.plan,
    );
    return false;
  }

  private make(part: Part, at: At): HTMLCanvasElement {
    const { el, c } = sheetOf(part);
    const { known } = this;
    const made = known.levels === 0 ? known.far(SMALL) : known.flat(at);
    const { middle } = known.land;
    c?.translate(made.from.x - middle.x, made.from.y - middle.y);
    if (c) paints(c, made);
    return el;
  }
}
