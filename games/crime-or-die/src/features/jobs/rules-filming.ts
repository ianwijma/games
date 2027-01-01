/**
 * The job "Reality Check": a TV station has no money for special effects. One of the crew is the star and makes trouble, the
 * others keep them in the picture with a camera van. Every moment of it counts, and more with more police. When the tape is
 * full it goes to a video shop. See docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, type Steering, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { between, type Spot } from "../../play/between";
import { carOf, type Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { NO_SIGHT, TICK, TWO_STARS } from "./rules-consts";
import type { JobCrew, JobDef, Running } from "./rules-def";
import { beforeDealer, beforeShop, parks, parksNear } from "./rules-stage";
import type { Does, JobSight, JobStep } from "./types";

/** Metres the camera sees, and how far to each side, in radians. It is bolted to the front of the van. */
export const CAMERA = { far: 42, wide: 0.52 } as const;
/** How much a second in the picture counts at every heat, from 0 to 5. */
const COUNTS = [0.2, 0.45, 0.7, 1, 1.25, 1.5] as const;
/** From this many metres per second it looks like something, and then it counts so much more. */
const [FAST, EXCITING] = [16, 1.25] as const;
/** Good seconds for one piece of the show, and seconds on the tape. */
const [PIECE, TAPE] = [7.5, 210] as const;
/** Metres to the shop at least, metres round it that count as there, and seconds for one piece. */
const [FAR_SHOP, ROUND, HANDS_IN] = [300, 8, 0.4] as const;

export class Filming implements Running {
  brought = 0;
  lost = 0;
  readonly locked = 0;
  private van: Loose;
  private readonly shop: Spot | null;
  /** What is on the tape, in good seconds. */
  private film = 0;
  /** Seconds that are left on it. */
  private tape: number = TAPE;
  private fetched = false;
  /** Somebody is in the picture now. */
  private shoots = false;
  private full = false;
  private next = 0;

  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
    private readonly total: number,
    private readonly enough: number,
  ) {
    const what = [vehicleOf("packhorse"), [52, 120, 214]] as const;
    const { x = 0, y = 0 } = jobs.members[0]?.hero ?? {};
    const van =
      parksNear(town, jobs, what) ?? parks(town, { x: x + 5, y, dx: 1, dy: 0 }, what, jobs.dice());
    this.van = van;
    this.shop =
      beforeShop(town, van, "video", FAR_SHOP) ?? beforeDealer(town, van, "chop", FAR_SHOP);
  }

  /** The first one or two who said yes. Who leaves makes room for the next one. */
  private get stars(): readonly Guest[] {
    const { members } = this.jobs;
    return members.slice(0, members.length >= TWO_STARS ? 2 : 1);
  }
  private get filmed(): number {
    return Math.min(this.total, Math.floor(this.film / PIECE));
  }
  /** On the tape, and not in the shop yet. */
  get got(): number {
    return Math.max(0, this.filmed - this.brought);
  }
  get step(): JobStep {
    if (this.full) return "studio";
    return this.fetched ? "film" : "camera";
  }
  get done(): boolean {
    return this.full && this.got === 0;
  }

  tick() {
    const { town, jobs, van } = this;
    if (!town.loose.includes(van) || van.damage >= 100) {
      // The tape burns with it.
      this.lost = this.total - this.brought;
      this.full = true;
      this.film = this.brought * PIECE;
      return;
    }
    if (jobs.members.some((g) => carOf(g.hero) === van)) this.fetched = true;
    if (this.full) this.hands();
    else this.rolls();
  }
  /** The camera runs as long as somebody drives the van. */
  private rolls() {
    const { town, jobs, van, stars, shop } = this;
    this.shoots = false;
    // Whoever has enough brings it whenever they like.
    if (shop && this.filmed >= this.enough && between(van, shop) < ROUND) {
      this.full = true;
      return;
    }
    const driver = jobs.members.find((g) => g.hero.car === van);
    // Alone, as a test, the camera looks in the mirror.
    const alone = jobs.members.length === 1;
    if (!driver || (stars.includes(driver) && !alone)) return;
    let counts = 0;
    for (const star of stars) {
      if (star.gone || star.helpless || !town.isOut(star)) continue;
      if (!alone && !this.sees(star)) continue;
      const car = carOf(star.hero);
      const fast = car !== null && speedOf(car) > FAST;
      const { heat } = town.police.fileOf(star);
      counts += (COUNTS[Math.min(5, heat)] ?? 0) * (fast ? EXCITING : 1);
    }
    this.shoots = counts > 0;
    // The tape only runs while there is something on it.
    if (counts === 0) return;
    this.film += counts * TICK;
    this.tape -= TICK;
    if (this.tape <= 0 || this.filmed >= this.total) this.full = this.filmed > 0;
  }
  private sees(star: Guest): boolean {
    const { van, town } = this;
    const at = carOf(star.hero) ?? star.hero;
    const [ex, ey] = [at.x - van.x, at.y - van.y];
    const far = Math.hypot(ex, ey);
    if (far > CAMERA.far || Math.abs(star.hero.h - van.h) > 5) return false;
    const off = Math.atan2(ey, ex) - van.dir;
    const turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
    return turn < CAMERA.wide && town.police.clear(van, at);
  }
  /** Over the counter of the video shop, one piece after the other. */
  private hands() {
    const { town, jobs, van, shop } = this;
    if (!shop || this.got === 0 || town.now < this.next) return;
    if (between(van, shop) > ROUND || speedOf(van) > 2.5) return;
    if (!jobs.members.some((g) => between(g.hero, van) < 25)) return;
    this.next = town.now + HANDS_IN;
    this.brought++;
    jobs.pays();
  }

  sight(who: Guest): JobSight {
    const { van, shop, full, fetched, stars, shoots } = this;
    const marks: JobSight["marks"] = [];
    const inVan = carOf(who.hero) === van;
    if (!inVan) marks.push(["goal", van.x, van.y]);
    if (shop && (full || this.filmed >= this.enough)) marks.push(["drop", shop.x, shop.y]);
    // Without the van nothing of it is on the tape. So first they all look for that, the star too (feedback 269).
    const acts = fetched && !full && stars.includes(who);
    // Alone, as a test, they drive it themselves, and out of it nothing counts.
    const alone = this.jobs.members.length === 1;
    const step = !acts ? null : !alone ? "act" : inVan ? "solo" : "camera";
    return {
      ...NO_SIGHT,
      marks,
      step,
      cone: fetched && !full ? [van.x, van.y, van.dir, shoots] : null,
    };
  }
  does(_who: Guest, _what: Does, _on: boolean) {}
  has(_car: Loose): boolean {
    return false;
  }
  keeps(car: Loose): boolean {
    return car === this.van;
  }
  drives(_car: Loose): Steering {
    return HANDS_OFF;
  }
  loses(_who: Guest) {}
  end() {}
}

export const REALITY_CHECK = {
  id: "reality-check" as const,
  card: {
    ...{ name: "Reality Check", size: "quick", things: "scenes", to: "to the video shop" },
    needs: "police",
    about:
      "A TV station has no money for special effects. It has you. One is the star and makes trouble, the others film it.",
    minutes: [5, 6],
    loud: "All of the police. That is the show",
    pays: 0.45,
    loot: () => 12,
    says: {
      camera: "Get the blue camera van",
      film: "Keep {star} in the picture",
      act: "You are the star. Make trouble",
      solo: "Make trouble with this van",
      studio: "Bring the tape to the video shop",
    },
  },
  aside: { act: "film", solo: "film" },
  // Alone, as a test, nobody else films them.
  alone: { film: "solo" },
  giver: {
    ...{ name: "Kit Bashley", at: "hospital", where: "by a hospital" },
    says: "I need a star. Somebody who falls well.",
    ...{ top: [190, 62, 60], head: "sunhat", item: "camera" },
  },
  start: (town, jobs, total, enough) => new Filming(town, jobs, total, enough),
} satisfies JobDef;
