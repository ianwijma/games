/**
 * The job "Compact Cars": the gang next door parked its best cars in a row, and the press in the harbour is open. Drive one of
 * them off the lot, press it, and come back for the next. With every car that is gone one more of the gang comes out. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, type Steering } from "../../drive/car";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { between, type Spot } from "../../play/between";
import { type Guard, goHome, guardAt, type Minds } from "../../play/guards";
import { carOf, type Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { isParked } from "../../play/parked";
import type { Town } from "../../play/town";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { beforeGate, warehousesOf } from "../../shops/warehouse";
import { NO_SIGHT, TICK } from "./rules-consts";
import type { JobCrew, JobDef, Running } from "./rules-def";
import { beforeDealer, leastOf, parks } from "./rules-stage";
import type { Does, JobSight, JobStep } from "./types";

/** Metres to the lot from the crew at least, and how many of the closest ones it can be. */
const [FAR_LOT, CHOICE] = [240, 4] as const;
/** Metres that a car has to be away from its place to be gone, and round the lot in which somebody counts as there. */
const [GONE, ROUND] = [11, 75] as const;
/** Seconds without anybody at the lot, once some are pressed, until that was it. */
const EMPTY = 25;
/** What the gang drives, and in which colour. None of them brings more in a chop shop than the job pays. */
const MODELS = ["thrumm", "skarn", "thrumm", "oxbow"] as const;
const PURPLE: Rgb = [122, 44, 168];

interface Prize {
  car: Loose;
  /** Where it stood. */
  from: Spot;
  away: boolean;
}

export class CompactCars implements Running {
  brought = 0;
  lost = 0;
  readonly locked = 0;
  private readonly hall: Unit;
  private readonly lot: Spot;
  private readonly press: Spot | null;
  private readonly prizes: Prize[] = [];
  private readonly guards: Guard[] = [];
  private readonly minds: Minds = { calm: true };
  private empty = 0;

  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
    private readonly total: number,
  ) {
    const { hall, kerbs } = this.picks();
    this.hall = hall;
    const [lx, ly] = beforeGate(hall, 9);
    this.lot = { x: lx, y: ly };
    this.press = beforeDealer(town, this.lot, "press", 0);
    for (const [k, kerb] of kerbs.entries()) {
      town.stands.take(kerb.key, kerb.x, kerb.y);
      const vehicle = vehicleOf(MODELS[k % MODELS.length] ?? "thrumm");
      const car = parks(town, kerb, [vehicle, PURPLE], jobs.dice());
      this.prizes.push({ car, from: { x: kerb.x, y: kerb.y }, away: false });
    }
    // Fewer places than cars: then the rest was never there.
    this.lost = total - this.prizes.length;
    const many = 1 + Math.ceil(jobs.members.length / 2);
    for (let k = 0; k < many; k++) this.stand(k, many);
  }

  /** A lot before a warehouse, not too far from a press, with a row of parked cars that is long enough. */
  private picks(): { hall: Unit; kerbs: Kerb[] } {
    const { town, jobs, total } = this;
    const { stands } = town;
    const least = leastOf(jobs);
    const at = (u: Unit): Spot => {
      const [x, y] = beforeGate(u, 9);
      return { x, y };
    };
    const rowOf = (u: Unit): Kerb[] => {
      const spot = at(u);
      const all = stands.kerbsNear(spot.x, spot.y).filter((o) => isParked(o, stands.taken));
      return all.sort((a, b) => between(a, spot) - between(b, spot)).slice(0, total);
    };
    const far = (u: Unit) => {
      const spot = at(u);
      const press = beforeDealer(town, spot, "press", 0);
      // The way to the press counts most: they drive it many times.
      return least(spot) * 0.5 + (press ? between(press, spot) : 9000);
    };
    const all = warehousesOf(town.flow.city)
      .filter((u) => least(at(u)) > FAR_LOT)
      .map((u) => ({ u, far: far(u) }))
      .sort((p, q) => p.far - q.far);
    const good: { hall: Unit; kerbs: Kerb[] }[] = [];
    let most: { hall: Unit; kerbs: Kerb[] } | null = null;
    for (const { u } of all) {
      const kerbs = rowOf(u);
      if (kerbs.length > (most?.kerbs.length ?? -1)) most = { hall: u, kerbs };
      if (kerbs.length === total) good.push({ hall: u, kerbs });
      if (good.length >= CHOICE) break;
    }
    const one = good[Math.floor(jobs.dice() * good.length)] ?? good[0] ?? most;
    if (!one) throw new Error("No lot in this city");
    return one;
  }
  /** One of the gang beside the row, with their back to a part of it. */
  private stand(k: number, many: number) {
    const { town, jobs, prizes, hall, minds } = this;
    const by = prizes[Math.floor(((k + 0.5) * prizes.length) / many)] ?? prizes[0];
    if (!by) return;
    const { car } = by;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const off = car.long / 2 + 1.6;
    // At the end that is not against the wall of the hall.
    const [out] = [1, -1]
      .map((way) => ({ x: car.x + c * off * way, y: car.y + s * off * way }))
      .sort((p, q) => between(q, hall) - between(p, hall)) as [Spot];
    const faces = Math.atan2(out.y - car.y, out.x - car.x);
    const seed = Math.floor(jobs.dice() * 1e6);
    const guard = guardAt(town, out, out, seed, { minds, faces });
    if (guard) this.guards.push(guard);
  }
  /** One more of them comes out of the hall, and this one is awake. */
  private wakes() {
    const { town, jobs, hall, minds } = this;
    const { door = 2 } = hall.mall?.warehouse?.site ?? {};
    const [x, y] = onMapOf(hall, door, -1);
    const [px, py] = onMapOf(hall, door + 2 + jobs.dice() * 6, -4 - jobs.dice() * 3);
    const seed = Math.floor(jobs.dice() * 1e6);
    minds.calm = false;
    const guard = guardAt(town, { x, y }, { x: px, y: py }, seed, { minds });
    if (guard) this.guards.push(guard);
  }

  readonly step: JobStep = "yard";
  /** They have it, but it is not a cube yet. */
  get got(): number {
    return this.prizes.filter((p) => p.away).length;
  }
  get done(): boolean {
    return this.brought + this.lost >= this.total || this.empty > EMPTY;
  }

  tick() {
    const { town, jobs, guards, minds } = this;
    for (const p of [...this.prizes]) {
      const { car } = p;
      const pressed = town.systems.dealers.deals.some(
        (d) => d.car === car && d.pad.what === "press",
      );
      const there = town.loose.includes(car) && car.damage < 100;
      if (pressed || !there) {
        this.prizes.splice(this.prizes.indexOf(p), 1);
        if (pressed) {
          this.brought++;
          jobs.pays();
        } else this.lost++;
        continue;
      }
      if (p.away || between(car, p.from) < GONE) continue;
      p.away = true;
      this.wakes();
    }
    const clear = (a: Spot, b: Spot) => town.police.clear(a, b);
    if (minds.calm && guards.some((g) => guards.some((o) => g.finds(o, clear)))) minds.calm = false;
    const busy = new Map<Guest, number>();
    for (const g of guards) g.tick(town, jobs.members, busy, TICK, jobs.dice);
    const away = jobs.members.every((g) => between(g.hero, this.lot) > ROUND);
    this.empty = this.brought > 0 && this.got === 0 && away ? this.empty + TICK : 0;
  }

  sight(who: Guest): JobSight {
    const { prizes, press, lot } = this;
    const own = carOf(who.hero);
    const drives = prizes.some((p) => p.car === own);
    const marks: JobSight["marks"] = [];
    const left = prizes.filter((p) => !p.away);
    if (left.length > 0) marks.push(["place", lot.x, lot.y]);
    if (between(who.hero, lot) < ROUND) {
      for (const { car } of left.slice(0, 9)) marks.push(["prize", car.x, car.y]);
    }
    for (const { car, away } of prizes) {
      if (away && car !== own) marks.push(["loot", car.x, car.y]);
    }
    if (press && (drives || this.got > 0)) marks.push(["drop", press.x, press.y]);
    return {
      ...NO_SIGHT,
      marks: marks.slice(0, 14),
      step: drives ? "press" : null,
    };
  }
  /** Nothing to hold on to, and nothing to carry. */
  does(_who: Guest, _what: Does, _on: boolean) {}
  has(_car: Loose): boolean {
    return false;
  }
  keeps(car: Loose): boolean {
    return this.prizes.some((p) => p.car === car);
  }
  drives(_car: Loose): Steering {
    return HANDS_OFF;
  }
  loses(_who: Guest) {}
  end() {
    goHome(this.guards);
  }
}

export const COMPACT_CARS = {
  id: "compact-cars" as const,
  card: {
    ...{ name: "Compact Cars", size: "quick", things: "cars", to: "to the press" },
    about: "The gang next door parked its best cars in a row. The press in the harbour is open.",
    minutes: [5, 7],
    loud: "The gang. They do not call the police",
    pays: 0.45,
    loot: (crew) => 4 + crew,
    says: {
      yard: "Steal a purple car of the gang",
      press: "Drive it into the press, and sell",
    },
  },
  giver: {
    ...{ name: "Rusty Nayle", at: "chop", where: "by a chop shop" },
    says: "Next door has lovely cars. I have a very hungry press.",
    ...{ top: [222, 122, 52], head: "cap", item: "none" },
  },
  start: (town, jobs, total) => new CompactCars(town, jobs, total),
} satisfies JobDef;
