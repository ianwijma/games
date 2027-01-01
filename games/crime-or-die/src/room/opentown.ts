/** The town on the owner's device, that tells all pages what there is to see. */
import { STEP } from "../drive/car";
import type { Moor } from "../drive/drift";
import { parkedIn } from "../drive/parked";
import type { TrailerName } from "../drive/vehicles";
import type { Sits } from "../features/casino/types";
import { hashText } from "../map/num";
import { diceOf } from "../map/spotdice";
import { dressedAs } from "../people/dressed";
import { BOOM } from "../play/bang";
import type { Sight } from "../play/effects";
import type { Guest } from "../play/guest";
import type { Loose } from "../play/loose";
import type { Muzzle } from "../play/muzzle";
import type { Shove } from "../play/shove";
import { Town } from "../play/town";
import type { Caller } from "../shops/comings";
import { type Company, shopId } from "../shops/company";
import type { Body } from "../traffic/body";
import type { Flow } from "../traffic/flow";
import { cm, turned } from "./rounded";
import { Visitor } from "./visitor";
import type { TownEvent } from "./wire/events";

/** The most seconds that a car moves on by itself, because the news that somebody hit it took that long. */
const MOST_LATE = 0.6;

/** The town of the owner's device: what others would see goes out as events, instead of into a picture. */
export class OpenTown extends Town {
  readonly events: TownEvent[] = [];
  /** Whose report is handled now: they saw it already. */
  by: string | null = null;
  constructor(
    flow: Flow,
    private readonly handle: (o: object) => number,
  ) {
    super(flow, parkedIn, diceOf);
  }
  override refOf(b: Body): string {
    return `b:${this.handle(b)}`;
  }
  /** Lets one car move on by itself for the time that the news about it took to get here. */
  catchUp(car: Loose, seconds: number) {
    const steps = Math.round(Math.min(MOST_LATE, Math.max(0, seconds)) / STEP);
    for (let k = 0; k < steps && this.loose.includes(car); k++) this.roll(car);
  }
  /** Lorries with something else behind them than a moment ago, by their number. Every page has to hear how they look now. */
  readonly changed: number[] = [];
  override hangs(car: Loose, kind: TrailerName, dice?: number) {
    super.hangs(car, kind, dice);
    this.changed.push(car.id);
  }
  override fallsIn(car: Loose, hard: number) {
    super.fallsIn(car, hard);
    this.changed.push(car.id);
  }
  override moors(who: Guest, car: Loose, moor: Moor | null) {
    super.moors(who, car, moor);
    this.changed.push(car.id);
  }
  override slips(car: Loose) {
    super.slips(car);
    this.changed.push(car.id);
  }
  /** The shop they are in, or 0. */
  where = 0;
  override show(s: Sight, car?: Loose, of?: Guest) {
    const whose = of instanceof Visitor && { of: of.id };
    const own = { ...(this.by !== null && { by: this.by }), ...(car && { car: car.id }), ...whose };
    const { where: shop } = this;
    this.events.push({ k: "see", s: rounded(s), ...own, ...(shop !== 0 && { shop }) });
  }
  override crack({ x, y, h, dir }: Muzzle, arm: number, shop = 0) {
    const from = { x: cm(x), y: cm(y), h: cm(h), dir: turned(dir) };
    this.events.push({ k: "shot", ...from, arm, ...(shop !== 0 && { shop }) });
  }
  override bombards(at: Guest, arm: number, from: Muzzle, far: number, own: Loose | null = null) {
    super.bombards(at, arm, from, far, own);
    const way = { x: cm(from.x), y: cm(from.y), h: cm(from.h), dir: turned(from.dir) };
    this.events.push({ k: "shell", by: "", arm, far: cm(far), shop: 0, car: own?.id ?? 0, ...way });
  }
  override boom(x: number, y: number, h: number, shop: number, by: Guest | null, size = BOOM) {
    const id = by instanceof Visitor ? by.id : "";
    const other = size !== BOOM && { size };
    this.events.push({ k: "boom", by: id, shop, x: cm(x), y: cm(y), h: cm(h), ...other });
    this.tears(x, y, h, shop, size, by);
  }
  /** Somebody in a shop is hit by what nobody's page did itself: so every page still has to show it. */
  override brawled(place: Company, n: number, down: boolean, { vx, vy, hurts, burns }: Shove) {
    const shove = { vx: cm(vx), vy: cm(vy), hurts, burns };
    this.events.push({ k: "inside", by: "", shop: place.id, n, down, ...shove });
  }
  override welcomes(shop: number, { slot, trip, look }: Caller, door: number) {
    this.events.push({ k: "caller", shop, door, slot, trip, ...dressedAs(look) });
  }
  override runsDry(shop: number, x: number, y: number) {
    this.events.push({ k: "fled", shop, x: cm(x), y: cm(y) });
  }
  override wins(by: Guest, much: number, at: Sits & { x: number; y: number }) {
    // Only who is in there sees it.
    const { where } = this;
    this.where = shopId(hashText(at.unit.key));
    super.wins(by, much, at);
    this.where = where;
  }
  /** No sparks for nobody. */
  override grinds() {}
  /** Nobody looks here. Only who burns counts. */
  override dirty() {
    this.mess.now += STEP;
    for (const [who, until] of this.mess.fires) {
      if (until < this.mess.now) this.mess.fires.delete(who);
    }
  }
}
const rounded = (s: Sight): Sight =>
  Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 100) / 100 : v]),
  ) as Sight;
