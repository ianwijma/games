/**
 * The job "Swing Shift": one of hundreds of containers is full of fake designer shoes. Everybody in the crew knows something else
 * about it, so they have to talk. Knock on it to be sure, lift it with a Boxgrabber or a crane, put it on a lorry, and bring it to
 * a shoe shop. See docs/crime-or-die/jobs.md, and `boxyards.ts` for the puzzle. No screen.
 */
import { HANDS_OFF, hang, type Steering, speedOf } from "../../drive/car";
import { diceForLoad, EMPTY, HITCH, paintOf, type Rgb, vehicleOf } from "../../drive/vehicles";
import { between, type Spot } from "../../play/between";
import { type Guard, goHome, guardAt, type Minds } from "../../play/guards";
import { carOf, type Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { fellIn } from "../../play/sinking";
import type { Town } from "../../play/town";
import { isFree } from "./rules-cargo";
import { NO_SIGHT, TICK } from "./rules-consts";
import type { JobCrew, JobDef, Running } from "./rules-def";
import { beforeDealer, beforeShop, leastOf } from "./rules-stage";
import {
  besideBox,
  dealt,
  type Free,
  freeGround,
  riddles,
  sideFor,
  WIDE,
  type Yard,
  yardsOf,
} from "./rules-yards";
import type { Clue, Does, JobSight, JobStep } from "./types";

/** Metres to the yard from the crew at least, how many of the closest good ones it can be, and how many it looks at. */
const [FAR_YARD, CHOICE, LOOKS] = [240, 2, 14] as const;
/** A good yard has so many more that can be lifted than they have to find. */
const SPARE = 4;
/** Metres to the shoe shop at least, and round it that count as there. */
const [FAR_SHOP, SHOP] = [260, 10] as const;
/** Seconds to knock, metres from the wall of a container, and seconds that they know what it was. */
const [KNOCKS, BESIDE, HEARD] = [1.4, 1.5, 4] as const;
/** After so many wrong ones the guards come to look. */
const PATIENT = 3;
/** Metres from the middle of a trailer, along it and across, in which a container comes down on it. */
const [ALONG, ACROSS] = [3.6, 1.7] as const;
/** Metres per second in which it can be loaded and taken off, and metres a loaded one can be from where it was last seen. */
const [STILL, SEEN] = [2.5, 14] as const;
/** Metres from the middle of a lorry back to that of its trailer. */
const TAIL = HITCH.behind + HITCH.middle;
/** The dice of a low loader without anything on it. */
const BARE = 0.8;
/** Seconds that a container can be out of sight before it is lost. */
const LOSES = 2;
/** Metres round the yard in which somebody counts as there, and seconds without anybody until that was it. */
const [ROUND, WAITS] = [90, 60] as const;
/** How often a new one comes for what they wrecked, of each kind. */
const AGAIN = 2;
const [ORANGE, TEAL]: readonly Rgb[] = [
  [238, 120, 40],
  [44, 128, 138],
];
/** So many things can be in a container that is not the one. The words are in `room/containerclues.tsx`. */
export const DUDS = 8;

/** One of those they are after. */
interface Prize {
  readonly at: Kerb;
  readonly clues: readonly Clue[];
  /** Somebody knocked on it, or lifted it right away. */
  found: boolean;
  state: "stands" | "loose" | "loaded" | "in" | "lost";
  box: Loose | null;
  /** What pulls it. Null: nobody does, or not yet. */
  lorry: Loose | null;
  /** Where the trailer with it was a moment ago, and for how many seconds nobody sees it any more. */
  load: Spot;
  gone: number;
}
/** What waits for them there. */
interface Rig {
  car: Loose;
  what: "lorry" | "lifter";
  again: number;
}

export class SwingShift implements Running {
  brought = 0;
  lost = 0;
  readonly locked = 0;
  readonly yard: Yard;
  readonly prizes: Prize[] = [];
  readonly drop: Spot | null;
  readonly rigs: Rig[] = [];
  private readonly free: Free;
  /** Everything that stands there. */
  private readonly piles: readonly Kerb[];
  private readonly tried = new Set<string>();
  private readonly knocks = new Map<Guest, { key: string; part: number }>();
  private readonly hands = new Set<Guest>();
  private readonly heard = new Map<Guest, { what: number; until: number }>();
  private wrong = 0;
  private readonly guards: Guard[] = [];
  private readonly minds: Minds = { calm: true };
  private rang = false;
  private empty = 0;

  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
    private readonly total: number,
  ) {
    const free = freeGround(town.flow.city, town.flow.works);
    this.free = free;
    const { yard, piles } = this.picks();
    [this.yard, this.piles] = [yard, piles];
    const own = riddles(piles, yard, (k) => sideFor(k, free) !== 0, total, jobs.dice);
    for (const { at, clues } of own) {
      const own = { found: false, state: "stands", box: null, lorry: null, gone: 0 } as const;
      this.prizes.push({ ...own, at, clues, load: { x: at.x, y: at.y } });
    }
    // A small harbour has fewer. Then the rest was never there.
    this.lost = total - this.prizes.length;
    this.drop = this.shop();
    if (this.prizes.length === 0) return;
    const { length: crew } = jobs.members;
    for (let k = 0; k < (crew > 4 ? 2 : 1); k++) {
      for (const what of ["lifter", "lorry"] as const) {
        const car = this.parks(what);
        if (car) this.rigs.push({ car, what, again: AGAIN });
      }
    }
    for (let k = 0; k < Math.min(7, 2 + crew); k++) this.stand();
  }

  // --- Where it all is ---

  /** One of the closest yards with enough that can be lifted, or else the best one there is. */
  private picks(): { yard: Yard; piles: Kerb[] } {
    const { town, jobs, total, free } = this;
    const least = leastOf(jobs);
    const all = yardsOf(town.flow.city)
      .map((yard) => ({ yard, far: least(yard) }))
      .sort((a, b) => a.far - b.far);
    const far = all.filter((y) => y.far > FAR_YARD);
    const good: { yard: Yard; piles: Kerb[] }[] = [];
    let best = { yard: { x: 0, y: 0, many: 0 } as Yard, piles: [] as Kerb[], many: -1 };
    for (const { yard } of (far.length > 0 ? far : all).slice(0, LOOKS)) {
      const piles = town.stands.pilesNear(yard.x, yard.y, WIDE);
      // It takes a while to look at them all, so it stops as soon as there are enough.
      let many = 0;
      for (const k of piles) {
        if (many >= total + SPARE) break;
        if (sideFor(k, free) !== 0) many++;
      }
      if (many > best.many) best = { yard, piles, many };
      if (many >= total + SPARE) good.push({ yard, piles });
      if (good.length >= CHOICE) break;
    }
    return good[Math.floor(jobs.dice() * good.length)] ?? best;
  }
  /** The closest shoe shop that is a bit of a drive away. When there is none, somebody in the harbour takes it. */
  private shop(): Spot | null {
    const { town, yard } = this;
    const all = ["footlooter", "nickd"].flatMap((id) => beforeShop(town, yard, id, FAR_SHOP) ?? []);
    all.sort((a, b) => between(a, yard) - between(b, yard));
    return all[0] ?? beforeDealer(town, yard, "chop", FAR_SHOP);
  }
  /** Free ground beside the yard for a big one, with room to drive off. */
  private parks(what: Rig["what"]): Loose | null {
    const { town, yard, piles, jobs, rigs } = this;
    // Metres of ground behind the middle of it and before that: a trailer hangs far behind.
    const [behind, before] = what === "lorry" ? [15, 10] : [7, 15];
    const [first] = piles;
    const straight = first ? Math.atan2(first.dy, first.dx) : 0;
    const fits = (x: number, y: number, dir: number) => {
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      for (let a = -behind; a <= before; a += 2.2) {
        const spot = { x: x + c * a, y: y + s * a };
        if (!this.free(spot.x, spot.y, 2.4)) return false;
        if (rigs.some(({ car }) => between(car, spot) < 17)) return false;
      }
      if (what === "lifter") return true;
      // The lifter has to come at the side of the trailer, on the left or on the right of it.
      const [tx, ty] = [x - c * TAIL, y - s * TAIL];
      return [1, -1].some((side) =>
        [4, 7, 10, 13, 16].every((far) => this.free(tx - s * far * side, ty + c * far * side, 2.6)),
      );
    };
    const begin = jobs.dice() * Math.PI * 2;
    for (let far = 14; far < 120; far += 7) {
      for (let k = 0; k < 20; k++) {
        const way = begin + (k / 20) * Math.PI * 2;
        const [x, y] = [yard.x + Math.cos(way) * far, yard.y + Math.sin(way) * far];
        const ways = [0, 1, 2, 3].map((n) => straight + (n * Math.PI) / 2);
        const dir = ways.find((d) => fits(x, y, d));
        if (dir === undefined) continue;
        const lorry = what === "lorry";
        const vehicle = vehicleOf(lorry ? "goliard" : "boxgrabber");
        const colour = [...((lorry ? TEAL : ORANGE) as Rgb)] as Rgb;
        const car = town.free(vehicle, colour, BARE, x, y, dir);
        Object.assign(car, { driven: false, aboard: [] });
        if (lorry) hang(car, "low", dir);
        return car;
      }
    }
    return null;
  }
  /** Somebody who is paid to look at containers all night. */
  private stand() {
    const { town, yard, jobs, guards, minds } = this;
    const { works } = town.flow;
    for (let n = 0; n < 40; n++) {
      const [way, far] = [jobs.dice() * Math.PI * 2, 6 + jobs.dice() * WIDE];
      const spot = { x: yard.x + Math.cos(way) * far, y: yard.y + Math.sin(way) * far };
      if (!works.isClear(spot.x, spot.y, 1.2)) continue;
      if (guards.some(({ post }) => between(post, spot) < 13)) continue;
      const seed = Math.floor(jobs.dice() * 1e6);
      const faces = jobs.dice() * Math.PI * 2;
      const guard = guardAt(town, spot, spot, seed, { minds, faces });
      if (guard) guards.push(guard);
      return;
    }
  }

  // --- How it stands ---

  /** The one they look for now: one after the other, or nobody knows which clue belongs to which. */
  get wanted(): Prize | null {
    return this.prizes.find((p) => p.state === "stands" && !p.found) ?? null;
  }
  get step(): JobStep {
    const { prizes } = this;
    if (prizes.some((p) => p.state === "loose")) return "stack";
    if (prizes.some((p) => p.state === "stands" && p.found)) return "lift";
    return this.wanted ? "seek" : "haul";
  }
  /** On a lorry, and not there yet. */
  get got(): number {
    return this.prizes.filter((p) => p.state === "loaded").length;
  }
  get done(): boolean {
    return this.brought + this.lost >= this.total || this.empty > WAITS;
  }

  // --- Every look ---

  tick() {
    const { town, jobs, guards, minds } = this;
    this.replaces();
    for (const g of [...this.hands]) this.knocksOn(g);
    for (const p of this.prizes) this.follows(p);
    const clear = (a: Spot, b: Spot) => town.police.clear(a, b);
    if (minds.calm && guards.some((g) => guards.some((o) => g.finds(o, clear)))) minds.calm = false;
    const busy = new Map<Guest, number>();
    for (const g of guards) g.tick(town, jobs.members, busy, TICK, jobs.dice);
    const away = jobs.members.every((g) => between(g.hero, this.yard) > ROUND);
    const idle = this.brought > 0 && this.got === 0;
    this.empty = idle && away ? this.empty + TICK : 0;
  }
  /** A wreck, or it lies in the water: there is another one, a few times. */
  private replaces() {
    for (const rig of this.rigs) {
      const { car } = rig;
      if ((this.town.loose.includes(car) && car.damage < 100) || rig.again <= 0) continue;
      rig.again--;
      rig.car = this.parks(rig.what) ?? car;
    }
  }

  /** The pile somebody can knock on where they stand. */
  private pileBy(who: Guest): Kerb | null {
    const { x, y } = who.hero;
    if (!isFree(this.town, who) || carOf(who.hero)) return null;
    let [best, least] = [null as Kerb | null, BESIDE as number];
    for (const k of this.piles) {
      if (this.tried.has(k.key) || this.town.stands.taken.has(k.key)) continue;
      const far = besideBox(k, x, y);
      if (far < least) [best, least] = [k, far];
    }
    return best;
  }
  private knocksOn(who: Guest) {
    const { knocks, hands, town, heard } = this;
    const pile = this.pileBy(who);
    if (!pile) {
      knocks.delete(who);
      return;
    }
    const old = knocks.get(who);
    const part = (old?.key === pile.key ? old.part : 0) + TICK / KNOCKS;
    knocks.set(who, { key: pile.key, part });
    if (part < 1) return;
    knocks.delete(who);
    hands.delete(who);
    // Whichever of them it is: somebody can be lucky.
    const prize = this.prizes.find((p) => p.at === pile);
    this.tried.add(pile.key);
    const until = town.now + HEARD;
    if (prize) {
      prize.found = true;
      heard.set(who, { what: 0, until });
      return;
    }
    heard.set(who, { what: 1 + (Math.floor(pile.dice * 9973) % DUDS), until });
    this.wrong++;
    if (this.wrong % PATIENT === 0) this.minds.calm = false;
  }

  /** What became of one of them. */
  private follows(p: Prize) {
    const { town } = this;
    if (p.state === "stands" && town.stands.taken.has(p.at.key)) {
      // Up it goes, with a noise that nobody sleeps through.
      p.box = town.known.get(p.at.key) ?? null;
      [p.state, p.found] = ["loose", true];
      this.minds.calm = false;
    }
    if (p.state === "loose") this.falls(p);
    else if (p.state === "loaded") this.rolls(p);
  }
  /** It hangs somewhere, or lies there. Let go above an empty low loader it stands on that. */
  private falls(p: Prize) {
    const { town, drop } = this;
    const { box } = p;
    if (!box || !town.loose.includes(box) || fellIn(box)) {
      this.misses(p);
      return;
    }
    if (town.isHeld(box)) return;
    if (drop && between(box, drop) < SHOP && box.h < 1) {
      town.remove(box);
      this.arrives(p);
      return;
    }
    const lorry = town.loose.find((c) => {
      const t = c.trailer;
      if (t?.kind !== "low" || c.dice < EMPTY) return false;
      if (c.damage >= 100 || speedOf(c) > STILL) return false;
      const [ex, ey] = [box.x - t.x, box.y - t.y];
      const [cos, sin] = [Math.cos(t.dir), Math.sin(t.dir)];
      const [a, b] = [Math.abs(ex * cos + ey * sin), Math.abs(ey * cos - ex * sin)];
      return a < ALONG && b < ACROSS && box.h - c.h < 5;
    });
    const t = lorry?.trailer;
    if (!lorry || !t) return;
    town.remove(box);
    // In its own colour, so everybody knows it again.
    town.hangs(lorry, "container", diceForLoad(paintOf(p.at.dice, p.at.box ?? 1)));
    Object.assign(p, { state: "loaded", box: null, lorry, load: { x: t.x, y: t.y }, gone: 0 });
  }
  /** It is on its way. A trailer can also come off, and be picked up again. */
  private rolls(p: Prize) {
    const { town, drop, yard } = this;
    // With two of them on the way each trailer is the one that is closest to where it was.
    const others = this.prizes.filter((o) => o !== p && o.state === "loaded");
    const near = (s: Spot) => {
      const far = between(s, p.load);
      return far < SEEN && others.every((o) => between(s, o.load) >= far);
    };
    const pulls = (c: Loose) => c.trailer?.kind === "container" && c.damage < 100;
    // The same lorry as before, also when it jumped ahead because a connection was gone for a moment.
    const same = p.lorry && town.loose.includes(p.lorry) && pulls(p.lorry) ? p.lorry : null;
    const lorry = same ?? town.loose.find((c) => c.trailer && pulls(c) && near(c.trailer)) ?? null;
    p.lorry = lorry;
    const left = lorry ? null : town.trailers.find((t) => t.kind === "container" && near(t));
    const at = lorry?.trailer ?? left;
    if (!at) {
      p.gone += TICK;
      if (p.gone > LOSES) this.misses(p);
      return;
    }
    p.gone = 0;
    p.load = { x: at.x, y: at.y };
    if (!this.rang && between(p.load, yard) > WIDE + 20) {
      this.rang = true;
      town.police.reported(yard, true);
    }
    const there = drop && Math.min(between(lorry ?? at, drop), between(at, drop)) < SHOP;
    if (!there || (lorry && speedOf(lorry) > STILL)) return;
    // Empty again, and good for the next one.
    if (lorry) town.hangs(lorry, "low", BARE);
    else if (left) town.trailers.splice(town.trailers.indexOf(left), 1);
    this.arrives(p);
  }
  private arrives(p: Prize) {
    p.state = "in";
    this.brought++;
    this.jobs.pays();
  }
  private misses(p: Prize) {
    p.state = "lost";
    this.lost++;
  }

  // --- For the pages, and for the town ---

  /** What this one knows of the container they look for now. */
  private knows(who: Guest): Clue[] {
    const { members } = this.jobs;
    const { wanted } = this;
    return wanted ? dealt(wanted.clues, members.indexOf(who), members.length) : [];
  }
  /** One of theirs hangs behind this lorry. */
  private hasOn(car: Loose): boolean {
    return this.prizes.some((p) => p.state === "loaded" && p.lorry === car);
  }
  sight(who: Guest): JobSight {
    const { prizes, drop, yard, rigs, town } = this;
    const own = carOf(who.hero);
    const marks: JobSight["marks"] = [];
    for (const p of prizes) {
      if (p.state === "stands" && p.found) marks.push(["prize", p.at.x, p.at.y]);
      else if (p.state === "loose" && p.box) marks.push(["loot", p.box.x, p.box.y]);
      else if (p.state === "loaded" && !(own && this.hasOn(own))) {
        marks.push(["loot", p.load.x, p.load.y]);
      }
    }
    if (this.wanted) marks.push(["place", yard.x, yard.y]);
    for (const { car } of rigs) {
      if (!town.driverOf(car) && !this.hasOn(car)) marks.push(["goal", car.x, car.y]);
    }
    if (drop && (this.got > 0 || this.brought > 0)) marks.push(["drop", drop.x, drop.y]);
    const knock = this.wanted !== null && this.pileBy(who) !== null;
    const said = this.heard.get(who);
    const drives = own !== null && this.hasOn(own);
    return {
      ...NO_SIGHT,
      marks: marks.slice(0, 14),
      can: knock ? "work" : "none",
      work: knock ? "knock on this one" : null,
      part: this.knocks.get(who)?.part ?? 0,
      loaded: drives ? 1 : 0,
      step: drives ? "haul" : null,
      clues: this.knows(who),
      said: said && town.now < said.until ? said.what : null,
    };
  }
  does(who: Guest, what: Does, on: boolean) {
    if (what !== "work") return;
    if (on) this.hands.add(who);
    else {
      this.hands.delete(who);
      this.knocks.delete(who);
    }
  }
  has(_car: Loose): boolean {
    return false;
  }
  keeps(car: Loose): boolean {
    return (
      this.rigs.some((r) => r.car === car) ||
      this.prizes.some((p) => p.box === car) ||
      this.hasOn(car)
    );
  }
  drives(_car: Loose): Steering {
    return HANDS_OFF;
  }
  loses(who: Guest) {
    this.hands.delete(who);
    this.knocks.delete(who);
    this.heard.delete(who);
  }
  end() {
    goHome(this.guards);
  }
}

export const SWING_SHIFT = {
  id: "swing-shift" as const,
  card: {
    ...{ name: "Swing Shift", size: "medium", things: "containers", to: "to the shoe shop" },
    about:
      "One of hundreds of containers is full of fake designer shoes. Each of you knows something else about it. Find it, lift it on a lorry, and bring it to a shoe shop.",
    minutes: [7, 9],
    loud: "Guards, and then the police",
    pays: 0.7,
    loot: (crew) => 2 + Math.ceil(crew / 2),
    says: {
      seek: "Find the container, and knock on it",
      lift: "Lift it with the orange Boxgrabber",
      stack: "Put it down on the empty lorry",
      haul: "Drive it to the shoe shop",
    },
  },
  giver: {
    ...{ name: "Bill O'Lading", at: "gate", where: "by a warehouse" },
    says: "Shoes. One box out of four hundred. I lost the list.",
    ...{ top: [62, 132, 120], head: "cap", item: "none" },
  },
  start: (town, jobs, total) => new SwingShift(town, jobs, total),
} satisfies JobDef;
