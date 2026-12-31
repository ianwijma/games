/**
 * What there is to hear once: shots, blasts, crashes, somebody who shouts, and what happens to whoever plays. It only looks at
 * what the page shows already, so nothing of it goes over the wire and no rule knows of it. What goes on and on is in `hums.ts`.
 */
import { type ArmId, armOf } from "../people/arms";
import { STARS } from "../play/bang";
import type { DayNow } from "../play/daynow";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import type { Noise } from "../play/mess";
import type { Pool, Shell } from "../play/shells";
import { fellIn } from "../play/sinking";
import type { World } from "../play/world";
import type { Company } from "../shops/company";
import type { Person } from "../shops/inside";
import type { Walker } from "../traffic/people";
import { type Here, hearFrom, hereOf, type SkyNow } from "./around";
import type { SoundName } from "./bank";
import type { Speaker } from "./mixer";
import { EARS } from "./parts";
import { Tables } from "./tables";

/** What bullets sound like that come out of it. Everything else flies, and is heard when it leaves: see `LAUNCH`. */
const SHOTS: Partial<Record<ArmId, SoundName>> = {
  ...{ pistol: "pistol", smg: "smg", shotgun: "shotgun", minigun: "minigun" },
  ...{ revolver: "revolver", rifle: "rifle", sniper: "sniper" },
};
const LAUNCH: Readonly<Record<Shell["what"], SoundName>> = {
  ...{ rocket: "rocket", molotov: "swing", grenade: "swing", bomb: "launcher" },
  ...{ party: "whistle", shell: "cannon", teddy: "swing" },
};
/** Metres from where they can be heard. */
const REACH = {
  ...{ shot: 150, blast: 210, rumble: 520, crash: 75, breaks: 48, voice: 42, body: 28, money: 22 },
} as const;
/** From this far away a blast is only a rumble. */
const FAR = 80;
/** Seconds after which something is no news any more: they looked at another tab. */
const LATE = 0.5;
/** What breaks, by what it was made of. All the rest is of iron. */
const BREAKS: Readonly<Record<string, SoundName>> = {
  ...{ glass: "glass", wood: "wood", leaves: "leaves", wall: "stone", pole: "clatter" },
};
const SHOUTS: readonly SoundName[] = ["hey", "heyHigh", "oi", "what"];
const SCREAMS: readonly SoundName[] = [
  ...(["scream", "yell", "shriek", "screamLow", "help", "helpLow"] as const),
];
/** Damage of one blow from which a car rings, crunches, and is as good as gone. */
const [DENTS, CRUNCHES, WRECKS] = [7, 14, 38];
/** The same for how hard their own car hits something, in metres per second. */
const [BUMPS, CRASHES] = [3.2, 10];
/** Metres of one step, for who walks and who runs, of a stroke, and metres per second from which they run. */
const STRIDE = { walk: 0.82, run: 1.25, swim: 1.5, runs: 5.5 } as const;
/** Metres from where they hear the steps of a friend. */
const STEPS = 16;
/** Seconds between two times that it hurts, and between two beats of a heart. */
const [ACHES, BEATS] = [0.7, 1.05];
/** Which part of their health is left when they hear their heart. */
const FAINT = 28;
/** Dollars from which it is no coin any more. */
const COINS = 250;
/** Seconds left of the day when a bell rings. */
const BELLS = [120, 30, 10] as const;
/**
 * Seconds between two people who scream, and how likely one does. Whoever still runs does so `again` after so many seconds, at
 * least and at most.
 */
const SCREAM = { gap: 0.13, odds: 0.8, again: [1.3, 3.4], reach: 60 } as const;
/** Seconds between two times that an officer shouts, and metres from which one does. */
const [HALT_GAP, HALTS] = [9, 13];

interface Was {
  car: Loose | null;
  company: Company | null;
  ride: string | null;
  climbs: boolean;
  swims: boolean;
  score: number;
  team: number | null;
  found: number;
  clicks: number;
  armed: number;
  heat: number;
  health: number;
  up: boolean;
  cuffs: boolean;
  times: number;
  steps: number;
  down: boolean;
  caller: boolean;
  blows: number;
  /** What the guards of a hospital did last. */
  guards: World["security"]["news"];
}
const GUARDS = { after: "halt", calls: "dials", police: "static" } as const;
const lookAt = (w: World): Was => {
  const { hero, fight, vitals, law, travels } = w;
  return {
    ...{ car: carOf(hero), company: w.company, climbs: w.climbPart !== null, swims: hero.swims },
    ...{ ride: travels?.now?.kind === "ride" ? travels.now.title : null },
    ...{ score: w.score, team: w.team, found: w.found?.times ?? 0, clicks: fight.clicks },
    ...{ armed: fight.armed, blows: fight.blows, heat: law.heat, cuffs: law.cuffs },
    ...{ health: vitals.health + vitals.armour, up: vitals.condition === "up" },
    ...{ times: w.combo?.times ?? 1, steps: hero.steps, down: hero.down > 0 },
    caller: law.caller !== null,
    guards: w.security.news,
  };
};

export class Ears {
  private was: Was | null = null;
  /** What was heard already. */
  private readonly known = new WeakSet<object>();
  private readonly damage = new WeakMap<Loose, number>();
  /** Who runs for their life, and when they scream again. */
  private readonly fled = new WeakMap<Walker | Person, number>();
  /** Grenades and bears that came down. */
  private readonly landed = new WeakSet<Shell>();
  /** Which part of the next step they have done. */
  private stride = 0;
  private aches = 0;
  private beats = 0;
  private screams = 0;
  private halts = 0;
  private now = 0;
  private flashed = false;
  private readonly thunders: { at: number; loud: number }[] = [];
  private day: { made: boolean; left: number } | null = null;

  constructor(
    private readonly out: Speaker,
    /** Nobody plays by this, so it may throw real dice. */
    private readonly dice: () => number = Math.random,
  ) {
    this.tables = new Tables(out);
  }
  private readonly tables: Tables;
  private readonly parts = EARS.map((make) => make());

  /** One picture later. `dt`: seconds since the last one. */
  listen(world: World, sky: SkyNow, dt: number, day: DayNow | null = null) {
    this.now += dt;
    const here = hereOf(world);
    const first = this.was === null;
    const now = lookAt(world);
    this.shots(world, here, first);
    this.shells(world, here, first);
    this.noises(world, here, first);
    this.dents(world, here);
    this.slams(world, here);
    this.voices(world, here, first);
    this.mates(world, here, dt);
    if (this.was) this.own(world, this.was, now);
    this.was = now;
    this.tables.listen(world.seat ? world.table : null, this.now);
    this.storms(sky, here);
    this.clock(day);
    const { out, dice } = this;
    const at = { world, here, sky, dt, now: this.now, out, dice, first, day };
    for (const part of this.parts) part.listen(at);
  }
  /** From a few half notes lower to a few higher, or everything would sound like a machine. */
  private off(much = 0.05): number {
    return 1 + (this.dice() * 2 - 1) * much;
  }
  private one(list: readonly SoundName[]): SoundName {
    return list[Math.floor(this.dice() * list.length)] ?? (list[0] as SoundName);
  }
  private from(
    here: Here,
    name: SoundName,
    at: { x: number; y: number },
    reach: number,
    loud = 1,
    inside = false,
  ) {
    const how = hearFrom(here, at, reach, loud, inside);
    if (how) this.out.play(name, { ...how, rate: this.off() });
  }

  // --- What others can hear too ---

  private shots(world: World, here: Here, first: boolean) {
    for (const t of world.fight.traces) {
      if (this.known.has(t)) continue;
      this.known.add(t);
      if (first || world.now - t.since > LATE) continue;
      const name = SHOTS[armOf(t.arm).id];
      // Their page only shows the shots of the room they are in.
      if (t.first && name) this.from(here, name, t, REACH.shot, 1, true);
      if (!t.hard || this.dice() > 0.5) continue;
      const end = { x: t.x + Math.cos(t.dir) * t.far, y: t.y + Math.sin(t.dir) * t.far };
      this.from(here, "ping", end, REACH.breaks, 0.8, true);
    }
  }
  private readonly hits = new WeakMap<Loose, number>();
  /** Boats that come down on the water after a jump. A soft one nobody hears: there are a lot of those on a rough sea. */
  private slams({ loose }: World, here: Here) {
    for (const c of loose) {
      if (!c.float || c.float.hits === (this.hits.get(c) ?? 0)) continue;
      this.hits.set(c, c.float.hits);
      const { hard } = c.float;
      if (hard > 1.4) this.from(here, "splash", c, REACH.body, Math.min(1, hard / 5));
    }
  }
  private shells({ town, shop }: World, here: Here, first: boolean) {
    for (const s of town.shells.all) {
      if (s.shop !== shop) continue;
      if (!this.known.has(s)) {
        this.known.add(s);
        const loud = LAUNCH[s.what] === "swing" ? 0.8 : 1;
        if (!first) this.from(here, LAUNCH[s.what], s, REACH.shot, loud, true);
      }
      if (s.lies <= 0 || this.landed.has(s)) continue;
      this.landed.add(s);
      const name = s.what === "teddy" ? "thud" : "clink";
      if (!first) this.from(here, name, s, REACH.breaks, 1, true);
    }
    for (const p of town.shells.pools as readonly Pool[]) {
      if (this.known.has(p)) continue;
      this.known.add(p);
      const bottle = p.wide > 2 && p.shop === shop;
      if (bottle && !first) this.from(here, "molotov", p, REACH.crash, 1, true);
    }
  }
  private noises({ mess, now, shop }: World, here: Here, first: boolean) {
    for (const n of mess.noises) {
      if (this.known.has(n)) continue;
      this.known.add(n);
      // What lies right below the street is another place.
      if (first || now - n.since > LATE || n.place !== mess.place) continue;
      this.noise(n, here, shop !== 0);
    }
  }
  private noise(n: Noise, here: Here, inside: boolean) {
    const { what, hard } = n;
    const say = (name: SoundName, reach: number, loud = 1) =>
      this.from(here, name, n, reach, loud, inside);
    if (what === "blast") {
      const far = Math.hypot(n.x - here.x, n.y - here.y);
      if (far > FAR) this.from(here, "rumble", n, REACH.rumble, 1.3, true);
      else if (hard >= STARS) say(hard > 9 ? "blast" : "boom", REACH.blast);
      return;
    }
    if (what === "crash") {
      // Their own car: they sit in the middle of it.
      const name = hard < BUMPS ? "bump" : hard < CRASHES ? "crash" : "wreck";
      const loud = hard < BUMPS ? hard / BUMPS : hard < CRASHES ? 0.5 + hard / CRASHES / 2 : 1;
      this.out.play(name, { loud, rate: this.off(0.08) });
      return;
    }
    if (what === "money") {
      // Their own comes with what they have on them.
      const own = Math.hypot(n.x - here.x, n.y - here.y) < 2;
      if (!own) say(hard < COINS ? "coin" : "cash", REACH.money);
    } else if (what === "shout") say(this.one(SHOUTS), REACH.voice);
    else if (what === "party") say("party", REACH.blast);
    else if (what === "plunge") say("splash", REACH.body);
    else if (what === "hit") {
      say(hard > 3 ? "body" : "thud", REACH.body, Math.min(1.3, 0.6 + hard / 12));
    } else if (what === "nick") say("thud", REACH.body, 0.8);
    else if (what === "dogs") say("bark", REACH.voice);
    else if (what === "scrape") say("scrape", REACH.breaks);
    else if (what === "punch" || what === "whack" || what === "bump") say(what, REACH.body);
    else say(BREAKS[what] ?? "clatter", REACH.breaks, what === "wall" ? 1.4 : 1);
  }
  /** Every other car that gets a blow. */
  private dents({ loose, hero }: World, here: Here) {
    const own = carOf(hero);
    for (const c of loose) {
      const before = this.damage.get(c);
      if (before === c.damage) continue;
      this.damage.set(c, c.damage);
      const much = c.damage - (before ?? c.damage);
      if (much >= DENTS && fellIn(c)) {
        // Their own too: that is no crash.
        this.from(here, "splash", c, REACH.crash, 1.4);
        continue;
      }
      if (much < DENTS || c === own) continue;
      const name = much < CRUNCHES ? "bump" : much < WRECKS ? "crash" : "wreck";
      this.from(here, name, c, REACH.crash, 0.9);
    }
  }
  /** People who run for their life, and officers who see them. */
  private voices(world: World, here: Here, first: boolean) {
    const { flow, company, law, hero, shop } = world;
    for (const w of flow.people.walkers) {
      if (w.state !== "flee" && w.state !== "fly") this.fled.delete(w);
      else if (this.dares(w, first) && shop === 0) this.scream(here, w, w.look.dice);
    }
    for (const p of company?.people ?? []) {
      if (p.rush <= 0) this.fled.delete(p);
      else if (this.dares(p, first)) {
        const [x, y] = (company as Company).toMap(p.a, p.b);
        this.scream(here, { x, y }, p.look.dice, true);
      }
    }
    if (law.heat < 1 || law.cuffs || this.now < this.halts || shop !== 0) return;
    const near = flow.people.walkers.find(
      (w) => w.duty && !w.hired && Math.hypot(w.x - hero.x, w.y - hero.y) < HALTS,
    );
    if (!near) return;
    this.halts = this.now + HALT_GAP;
    this.from(here, "halt", near, REACH.voice);
  }
  /** Whether it is time for this one to scream: at once, and as long as they run every few seconds. One after the other. */
  private dares(who: Walker | Person, first: boolean): boolean {
    if (this.now < Math.max(this.screams, this.fled.get(who) ?? 0)) return false;
    const [least, most] = SCREAM.again;
    this.fled.set(who, this.now + least + this.dice() * (most - least));
    return !first && this.dice() < SCREAM.odds;
  }
  private scream(here: Here, at: { x: number; y: number }, dice: number, inside = false) {
    // Whoever is too far away to be heard does not keep the others waiting.
    if (hearFrom(here, at, SCREAM.reach, 1, inside)) this.screams = this.now + SCREAM.gap;
    // Everybody has a voice of their own.
    const name = SCREAMS[Math.floor(dice * SCREAMS.length)] ?? "scream";
    this.from(here, name, at, SCREAM.reach, 0.9, inside);
  }

  // --- What happens to whoever plays ---

  private own(world: World, was: Was, now: Was) {
    const { out } = this;
    this.feet(world, was, now);
    if (now.car !== was.car) this.seat(was.car, now);
    if (now.company !== was.company) this.door(world, was.company);
    if (now.ride !== was.ride && now.ride) out.play("gong");
    if (now.climbs && !was.climbs) out.play("climb", { rate: this.off() });
    if (now.swims && !was.swims) out.play("splash");
    if (now.down && !was.down && now.up) out.play("body");

    this.money(world, was, now);
    if (now.found > was.found) out.play("pickup");
    if (now.clicks > was.clicks) out.play("empty");
    if (now.armed !== was.armed && !now.car) out.play("arms", { rate: this.off() });
    const swings = now.blows !== was.blows && !armOf(now.armed).gun;
    if (swings) out.play("swing", { rate: this.off(0.1) });

    if (now.heat > was.heat) out.play("heat", { rate: 0.94 + now.heat * 0.03 });
    if (now.heat === 0 && was.heat > 0 && now.up && !now.cuffs) out.play("lost");
    if (now.caller && !was.caller && world.law.caller) {
      this.from(hereOf(world), "dials", world.law.caller, REACH.voice);
    }
    if (now.guards && now.guards !== was.guards) out.play(GUARDS[now.guards.what]);
    if (now.cuffs && !was.cuffs) out.play("static");
    if (now.times > was.times) out.play("combo", { rate: 0.9 + now.times * 0.08 });

    this.pain(world, was, now);
  }
  private feet({ hero, inside }: World, was: Was, now: Was) {
    const walks = !now.car && now.up && hero.down <= 0 && hero.z <= 0 && hero.v > 0.4;
    if (!walks) return;
    const runs = hero.v > STRIDE.runs;
    const long = hero.swims ? STRIDE.swim : runs ? STRIDE.run : STRIDE.walk;
    this.stride += Math.min(1, Math.abs(now.steps - was.steps) / long);
    if (this.stride < 1) return;
    this.stride -= 1;
    if (hero.swims) {
      this.out.play("stroke", { rate: this.off(0.12) });
      return;
    }
    const foot = this.dice() < 0.5 ? "stepA" : "stepB";
    const loud = (runs ? 1 : 0.6) * (inside ? 0.8 : 1);
    this.out.play(foot, { loud, rate: this.off(0.12) });
  }
  /** Which part of the next step every friend has done. */
  private readonly strides = new Map<string, number>();
  /** The steps of friends close by, in the same shop or both on the street. */
  private mates({ friends, shop }: World, here: Here, dt: number) {
    for (const f of friends) {
      const { v = 0, state } = f;
      const walks = (state === "walk" || state === "run") && f.shop === shop && v > 0.6;
      if (!walks) {
        this.strides.delete(f.id);
        continue;
      }
      const runs = v > STRIDE.runs;
      const part = (this.strides.get(f.id) ?? 0) + (v * dt) / (runs ? STRIDE.run : STRIDE.walk);
      this.strides.set(f.id, part % 1);
      if (part < 1) continue;
      const foot = this.dice() < 0.5 ? "stepA" : "stepB";
      this.from(here, foot, f, STEPS, runs ? 0.8 : 0.5, true);
    }
  }
  private seat(was: Loose | null, now: Was) {
    const { out } = this;
    const doors = (c: Loose) => c.vehicle.family !== "bike" && c.vehicle.family !== "boat";
    if (now.car) {
      if (doors(now.car)) out.play("door", { rate: this.off() });
      // Somebody drove it a moment ago, so it runs already.
      if (Math.hypot(now.car.vx, now.car.vy) < 0.5) out.play("start", { rate: this.off(0.08) });
    } else if (was && now.up && doors(was)) out.play("door", { rate: this.off() });
  }
  private door({ company, inside }: World, was: Company | null) {
    // From one floor to the next there is no door.
    if (company && was) return;
    const mall = inside?.unit.mall;
    if (company) this.out.play(inside && !mall ? "bell" : "slide", { rate: this.off(0.02) });
    else this.out.play("slide", { loud: 0.7 });
  }
  private money({ inside, holdup }: World, was: Was, now: Was) {
    const { out } = this;
    const more = now.score - was.score;
    if (more > 0) {
      const small = more < COINS;
      // The more, the higher: a big one sounds like a big one.
      const rate = small ? 1 + Math.min(0.3, more / 900) : 1;
      out.play(small ? "coin" : "cash", { rate, loud: small ? 0.8 : 1 });
    }
    if (!now.up || now.cuffs) return;
    const pays = now.team !== null && was.team !== null && now.team < was.team;
    if (pays || (more < 0 && inside && !holdup && !inside.unit.mall?.bank)) out.play("buy");
    else if (more < 0) out.play("cash");
  }
  private pain({ vitals, law }: World, was: Was, now: Was) {
    const { out } = this;
    if (!now.up && was.up && !law.cuffs) out.play("down");
    const much = was.health - now.health;
    if (now.up && much >= 3 && this.now >= this.aches) {
      this.aches = this.now + ACHES;
      out.play(this.dice() < 0.5 ? "ow" : "uh", {
        loud: Math.min(1, 0.5 + much / 40),
        rate: this.off(0.08),
      });
    }
    if (!now.up || vitals.health >= FAINT || this.now < this.beats) return;
    const faint = 1 - vitals.health / FAINT;
    this.beats = this.now + BEATS - faint * 0.4;
    out.play("heart", { loud: 0.4 + 0.6 * faint });
  }

  // --- The sky and the clock ---

  /** Thunder comes a moment after the light. */
  private storms({ flash, weather }: SkyNow, here: Here) {
    if (flash > 0 && !this.flashed) {
      const loud = weather.thunder * (0.5 + 0.5 * this.dice());
      this.thunders.push({ at: this.now + 0.4 + (1 - loud) * 2.4, loud });
    }
    this.flashed = flash > 0;
    const [next] = this.thunders;
    if (!next || next.at > this.now) return;
    this.thunders.shift();
    const dull = here.indoors ? 500 : 900 + 5000 * next.loud;
    const loud = next.loud * (here.indoors ? 0.5 : 1);
    this.out.play("thunder", { loud, dull, rate: this.off(0.1), side: this.dice() - 0.5 });
  }
  private clock(day: DayNow | null) {
    if (!day || day.left === null) {
      this.day = null;
      return;
    }
    const now = { made: day.banked >= day.quota, left: day.left };
    const { day: was } = this;
    this.day = now;
    if (!was) return;
    if (now.made && !was.made) this.out.play("quota");
    if (BELLS.some((b) => was.left > b && now.left <= b)) this.out.play("bong");
  }
}
