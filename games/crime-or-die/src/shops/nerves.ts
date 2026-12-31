/**
 * What somebody in a shop does when they see or hear something bad: the same as on the street (decisions 560 to 563). Some
 * run, some keep still, some only look, and some fight back with what they have on them. Who guards the place does that for
 * their work. Who runs, and where to, is in `comings.ts`. What a blow does to whoever plays is in `play/scuffles.ts`. No
 * screen.
 */
import {
  BRAWLS,
  dares,
  reactionTo,
  type Tool,
  type Trouble,
  temperOf,
  toolOf,
} from "../people/temper";
import { type Comings, forget, type Haste } from "./comings";
import type { ShopFloor } from "./company";
import type { Person } from "./inside";
import type { Point } from "./layout";

/** Who did it: somebody who plays, on this page or on another one. */
export interface Foe {
  /** Where they are in this shop. Null: they are not in here any more, or lie on the ground. */
  spot(): Point | null;
  /** What they have in their hands: see `threatOf`. */
  readonly threat: number;
  /** They play on this page, so what they get counts here. */
  readonly mine: boolean;
}
export interface Nerve {
  /** - looks: at it, for a moment. freezes: they do not dare to move. comes: they walk there and see what it was. */
  does: "looks" | "freezes" | "comes" | "fights";
  /** Seconds they still do that. */
  left: number;
  at: Point | null;
  foe: Foe | null;
  /** Who fights: with what, seconds until the next blow and since the last one, and until they look for another way. */
  tool: Tool;
  rests: number;
  swung: number;
  again: number;
  /** The hand of the last blow. */
  side: 1 | -1;
}
/** Something bad in here. `foe`: who did it, when anybody knows. */
export interface Bad {
  what: Trouble;
  at: Point;
  foe: Foe | null;
  haste: Haste;
}

/**
 * Metres from which they notice it: when nothing stands in between, and also through a wall. And within how many metres it is
 * right beside them.
 */
const NOTICES: Record<Trouble, { sees: number; hears: number; near: number }> = {
  blow: { sees: 7, hears: 0, near: 5 },
  gun: { sees: 11, hears: 0, near: 6 },
  shot: { sees: 36, hears: 16, near: 9 },
  kill: { sees: 12, hears: 0, near: 8 },
  blast: { sees: 60, hears: 45, near: 45 },
};
/** Metres from which somebody who works there hears that something breaks or falls, and comes to look. */
const HEARS = 16;
/** Metres from which a guard sees what somebody does, and from which they hear a shot. */
const [WATCHES, ALERT] = [18, 70];
/** Seconds that a guard goes on after they saw somebody last, and that anybody else stays angry. */
const [KEEN, RAGE] = [12, 9];
/** Metres per second of who goes after somebody, and of who only comes to look. */
const [CHASES, HURRIES] = [3.9, 2.1];
/** Seconds between two looks for a way, and the first moment, before somebody has a gun out. */
const [AGAIN, DRAWS] = [0.4, 0.7];
/** Seconds between two blows, and between two shots, of all the guards together. */
const TURNS = { stick: 0.95, gun: 0.7 } as const;
/** Metres before the spot where somebody stops who comes to look. */
const BEFORE = 1.6;

const far = (p: Point, q: Point): number => Math.hypot(p.a - q.a, p.b - q.b);

export class Nerves {
  /** Who hit or shot since somebody asked last. */
  readonly blows: Person[] = [];
  constructor(private readonly shop: ShopFloor & { readonly comings: Comings }) {}

  // --- What happens ---

  /** Whether they notice it, and whether that is right beside them. */
  private notices(p: Person, what: Trouble, at: Point): "near" | "far" | null {
    const { sees, hears, near } = NOTICES[what];
    const off = far(p, at);
    if (off > sees || (off > hears && !this.shop.sees(p, at))) return null;
    return off <= near ? "near" : "far";
  }
  /**
   * What this one does about it. True: they get out of there, see `comings.ts`. `busy`: they run or hide already.
   */
  runsFrom(p: Person, { what, at, foe }: Bad, busy: boolean): boolean {
    if (p.guard) {
      this.guards(p, what, at, foe);
      return false;
    }
    const how = this.notices(p, what, at);
    if (!how) return false;
    if (busy) return true;
    // Too angry already for anything else.
    if (p.nerve?.does === "fights") return false;
    const does = reactionTo(p.look, what, how === "near", foe?.threat ?? null);
    if (does === "runs") return true;
    if (does === "fights") {
      // Out on the street nobody gets at them from in here.
      if (!foe?.spot()) return true;
      this.fights(p, foe, toolOf(p.look), 0.5);
    } else if (does === "freezes") this.stays(p, "freezes", at, 4 + p.look.dice * 5);
    else this.stays(p, "looks", at, 2.5 + p.look.dice * 2.5);
    return false;
  }
  /** Who works there and did not see it comes to have a look: a guard, or when there is none one of the others. */
  calls(at: Point) {
    const { people } = this.shop;
    // The guards have it in hand.
    if (people.some((p) => p.guard && p.nerve?.does === "fights")) return;
    const able = people.filter((p) => {
      if (!p.post || p.gone || p.down > 0 || p.up || p.nerve || p.hides !== undefined) return false;
      if (p.exit || p.rush > 0 || p.stays || p.guard === "bank") return false;
      return far(p, at) < HEARS;
    });
    const [best] = able.sort((p, q) => {
      return Number(Boolean(q.guard)) - Number(Boolean(p.guard)) || far(p, at) - far(q, at);
    });
    // Somebody is there already.
    if (!best || people.some((p) => p.nerve?.does === "comes")) return;
    this.stays(best, "comes", at, 14);
  }
  /**
   * A guard of a casino who sees that somebody breaks or hits something goes for them with a stick, and takes out a gun once it
   * bangs or somebody is dead (decision 562). One of a bank does nothing until somebody shoots (decision 563).
   */
  private guards(p: Person, what: Trouble, at: Point, foe: Foe | null) {
    if (p.down > 0 || p.gone) return;
    const guns = what === "shot" || what === "kill" || what === "blast";
    const bank = p.guard === "bank";
    if (bank && what !== "shot") return;
    const off = far(p, at);
    const knows = what === "shot" ? off < ALERT : off < WATCHES && this.shop.sees(p, at);
    if (!knows) return;
    if (!foe?.spot()) {
      if (!bank && p.nerve?.does !== "fights") this.stays(p, "looks", at, 3);
      return;
    }
    if (what === "gun") return;
    const tool = guns || p.nerve?.tool === "pistol" ? "pistol" : "bat";
    this.fights(p, foe, tool, p.nerve?.does === "fights" ? 0 : 0.3);
  }
  /** The police shoot at whoever plays in here: then the guards of a bank do too (decision 563). */
  joins(foe: Foe) {
    for (const p of this.shop.people) {
      if (p.guard === "bank" && p.down <= 0 && !p.gone) this.fights(p, foe, "pistol", 0.3);
    }
  }
  /** They were hit themselves, and still stand or are up again. True: they run. */
  hit(p: Person, foe: Foe | null): boolean {
    if (!foe?.spot()) return !p.guard;
    if (p.guard) {
      const gun = p.nerve?.does === "fights" && p.nerve.tool === "pistol";
      this.fights(p, foe, gun ? "pistol" : "bat", 0.4);
      return false;
    }
    const temper = temperOf(p.look);
    if (temper === "stares") {
      this.stays(p, "looks", foe.spot(), 3 + p.look.dice * 3);
      return false;
    }
    const tool = toolOf(p.look);
    // Round and round with a cane is only for the street.
    if (temper !== "fights" || tool === "cane" || !dares(p.look, foe.threat)) return true;
    this.fights(p, foe, tool, 0.5);
    return false;
  }

  private stays(p: Person, does: "looks" | "freezes" | "comes", at: Point | null, left: number) {
    const { path } = p;
    // Who only looks goes on with what they did, and who sits stays where they are.
    if (does !== "looks") {
      forget(p);
      p.path = [];
    }
    const calm = { foe: null, tool: "fists", rests: 0, swung: 9, again: 0, side: 1 } as const;
    p.nerve = { does, left, at: at && { a: at.a, b: at.b }, ...calm };
    if (does === "looks") p.path = path;
    p.v = 0;
  }
  private fights(p: Person, foe: Foe, tool: Tool, wait: number) {
    const long = p.guard ? KEEN : RAGE + p.look.dice * 6;
    const { nerve } = p;
    if (nerve?.does === "fights") {
      if (nerve.tool !== tool) nerve.rests = DRAWS;
      Object.assign(nerve, { foe, tool, left: Math.max(nerve.left, long) });
      return;
    }
    forget(p);
    Object.assign(p, { path: [], rush: 0, v: 0, wait: 1 });
    const gun = BRAWLS[tool].aims !== undefined;
    const rests = wait + (gun ? DRAWS : 0);
    const fresh = { at: null, swung: 9, again: 0, side: 1 } as const;
    p.nerve = { does: "fights", left: long, foe, tool, rests, ...fresh };
  }

  // --- Every step ---

  /** Seconds until the next one of the guards hits or shoots: one after the other, or two of them would be the end of anybody. */
  private turn = 0;
  /** Before the people in here do their step. */
  tick(dt: number) {
    this.turn = Math.max(0, this.turn - dt);
  }
  /** One step of who has something on their mind. False: they go on with their day. */
  step(p: Person, dt: number): boolean {
    const { nerve } = p;
    if (!nerve) return false;
    nerve.left -= dt;
    nerve.swung += dt;
    if (nerve.left <= 0) {
      this.ends(p);
      return false;
    }
    switch (nerve.does) {
      case "looks":
        this.faces(p, nerve.at, dt);
        return true;
      case "freezes":
        p.pose = "cower";
        this.faces(p, nerve.at, dt);
        return true;
      case "comes":
        this.comes(p, nerve, dt);
        return true;
      default:
        this.chases(p, nerve, dt);
        return true;
    }
  }
  /** That was it. Who works there goes back to their place. A customer who did not dare to move has seen enough. */
  private ends(p: Person) {
    const { nerve, place } = p;
    if (!nerve) return;
    const looked = nerve.does === "looks";
    p.nerve = undefined;
    if (p.pose === "cower") p.pose = undefined;
    if (looked) return;
    Object.assign(p, { path: [], wait: 0, rush: 0 });
    if (p.post) p.goal = p.post;
    else if (place && nerve.does !== "comes") place.over = place.trip;
  }
  private faces(p: Person, at: Point | null, dt: number): number {
    p.v = 0;
    if (!at) return 0;
    const off = far(p, at);
    if (off > 0.05) {
      this.shop.turns(p, { a: 0, b: 0, da: (at.a - p.a) / off, db: (at.b - p.b) / off }, dt);
    }
    return off;
  }
  private comes(p: Person, nerve: Nerve, dt: number) {
    const { at } = nerve;
    if (!at) return;
    const there = far(p, at) < BEFORE && this.shop.sees(p, at);
    if (there || nerve.again < 0) {
      // They look round for a moment, and that is that.
      if (nerve.again >= 0) [nerve.again, nerve.left] = [-1, 4 + p.look.dice * 2];
      p.path = [];
      this.faces(p, at, dt);
      return;
    }
    if (p.path.length === 0) {
      const way = this.shop.way(p, at);
      if (!way || way.length === 0) {
        nerve.again = -1;
        return;
      }
      p.path = way;
    }
    this.walks(p, HURRIES, dt);
  }
  /** After whoever did it, until they are close enough, and then blow after blow. */
  private chases(p: Person, nerve: Nerve, dt: number) {
    const { foe, tool } = nerve;
    const { shop } = this;
    const at = foe?.spot() ?? null;
    if (!foe || !at) {
      nerve.left = 0;
      return;
    }
    if (!p.guard && !dares(p.look, foe.threat)) {
      // They took something better in their hands.
      p.nerve = undefined;
      shop.comings.hurries(p, at);
      return;
    }
    const { reach, every, aims } = BRAWLS[tool];
    const off = far(p, at);
    const sees = shop.sees(p, at);
    if (p.guard && sees) nerve.left = Math.max(nerve.left, KEEN / 2);
    nerve.rests = Math.max(0, nerve.rests - dt);
    // Who has a gun keeps some room, but not so much that somebody can hide behind a shelf.
    const close = aims === undefined ? reach * 0.85 : Math.min(reach, 6);
    if (off <= close && sees) {
      p.path = [];
      this.faces(p, at, dt);
      if (nerve.rests > 0 || (p.guard && this.turn > 0)) return;
      if (p.guard) this.turn = aims === undefined ? TURNS.stick : TURNS.gun;
      nerve.rests = every * (0.85 + 0.3 * shop.rng.next());
      Object.assign(nerve, { swung: 0, side: -nerve.side });
      this.blows.push(p);
      return;
    }
    nerve.again -= dt;
    if (nerve.again <= 0 || p.path.length === 0) {
      nerve.again = AGAIN;
      const way = shop.way(p, at);
      if (!way) {
        // Nobody gets there: that is over soon.
        nerve.left -= AGAIN * 2;
        this.faces(p, at, dt);
        return;
      }
      p.path = [...way, ...(shop.sees(way[way.length - 1] ?? p, at) ? [at] : [])];
    }
    this.walks(p, CHASES, dt);
  }
  private walks(p: Person, fast: number, dt: number) {
    while (p.path[0] && far(p, p.path[0]) < 0.12) p.path.shift();
    const [next] = p.path;
    if (!next) {
      p.v = 0;
      return;
    }
    const off = far(p, next);
    const [da, db] = [(next.a - p.a) / off, (next.b - p.b) / off];
    p.v = Math.min(fast, p.v + 14 * dt);
    const move = Math.min(off, p.v * dt);
    [p.a, p.b, p.steps] = [p.a + da * move, p.b + db * move, p.steps + move];
    this.shop.turns(p, { a: 0, b: 0, da, db }, dt);
  }
}
