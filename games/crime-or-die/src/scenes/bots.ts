/**
 * Players who do whatever the game offers them, with a seed. They find what nobody wrote a scene for: every moment they press one of
 * the buttons that are there, and in between they walk, drive and hit. The same seed does the same again.
 */
import type { Place, Settings, Wish, World } from "./door";
import type { Door, Stage } from "./kit";
import type { Long } from "./long";
import { Round } from "./round";

/** Somewhere that the game can put them, or whoever has a job. */
type Goal = Place | "giver";
/** Dice of their own: the same seed gives the same numbers (mulberry32). None of the dice of the game move on because of them. */
export function diceOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Steps of the room in a second. */
const SECOND = 60;
/** Metres in which they see something that they could go to. */
const SEES = 16;

export class Bot {
  /** How often they did what: for who wants to know whether anything happened. */
  readonly did = new Map<string, number>();
  private readonly dice: () => number;
  /** Steps until they want something else, and until they press something again. */
  private turns = 0;
  private waits = 0;

  constructor(
    private readonly on: Stage,
    private readonly door: Door,
    readonly n: number,
    seed: number,
  ) {
    this.dice = diceOf(seed);
  }
  private one<T>(all: readonly T[]): T | undefined {
    return all[Math.floor(this.dice() * all.length)];
  }
  /** For so many seconds, and by chance up to `more` longer. */
  private steps(least: number, more: number) {
    return Math.round((least + this.dice() * more) * SECOND);
  }
  private note(what: string) {
    this.did.set(what, (this.did.get(what) ?? 0) + 1);
  }

  /** The game puts them somewhere else, and there they walk straight on: through the door, when it is a building. */
  goesTo(place: Goal) {
    const me = this.on.me(this.n);
    // Whoever lies there, or is in the hands of an officer, stays.
    if (me.helpless || me.held) return;
    if (place === "giver") return this.goesToGiver(me);
    this.on.sure(`there is a place to go for "${place}"`, this.door.SENDS[place](me));
    this.note(`Go to ${place}`);
    this.on.wish(this.n, { toward: Math.atan2(me.hero.dy, me.hero.dx), push: 0.9 });
    this.turns = this.waits = 1.4 * SECOND;
  }

  /** Beside the first one who has a job for them, and there they stand still for a moment. */
  private goesToGiver(me: World) {
    const [giver] = this.door.jobsOf(this.on.town).givers;
    if (!giver) return this.on.sure("somebody has a job", false);
    me.visitSpot(giver.x + 1, giver.y);
    this.note("Go to giver");
    this.on.wish(this.n);
    this.turns = 3 * SECOND;
    this.waits = 0.5 * SECOND;
  }
  /** What their page does when they talk to somebody with a job: they say yes, and the whole game hears of it. */
  saysYes(round: Round) {
    const { door, n, on } = this;
    on.me(n).talk = (at) => {
      if (at === "board") return;
      try {
        round.asks(n, { type: "job", id: at, what: "join" });
        this.note(`Join ${at}`);
      } catch (e) {
        // The game says no, for instance because they are in it already.
        if (!(e instanceof door.GameError)) throw e;
      }
    };
  }

  /** After every step of the room: `on.run(1, () => bot.step())`. */
  step() {
    const me = this.on.me(this.n);
    if (--this.waits <= 0) {
      this.waits = this.steps(0.3, 1);
      this.presses(me);
    }
    if (--this.turns <= 0) {
      this.turns = this.steps(0.4, 1.6);
      this.on.wish(this.n, me.hero.car ? this.drives(me) : this.walks(me));
    }
  }

  private presses(me: World) {
    // Whoever lies there waits a while for a friend.
    if (me.helpless) {
      if (this.dice() < 0.15 && me.giveUp()) this.note("Give up");
      return;
    }
    if (me.seat) return this.plays(me);
    const goods = me.offer()?.goods ?? [];
    if (goods.length > 0 && this.dice() < 0.4) {
      const k = Math.floor(this.dice() * goods.length);
      if (me.buy(k, 0)) this.note(`Buy ${goods[k]?.name}`);
      return;
    }
    const all = this.door
      .actionsOf(me)
      // What nobody does by accident they do less often too.
      .filter((a) => !a.off && !(a.rare && this.dice() < 0.7))
      .flatMap(({ label, act, more }) => more ?? [{ label, act }]);
    // Mostly what they did not do that often yet, or they would get in and out of the same car all the time.
    const times = (a: { label: string }) => this.did.get(a.label) ?? 0;
    const least = Math.min(...all.map(times));
    const own = this.one(this.dice() < 0.8 ? all.filter((a) => times(a) === least) : all);
    if (!own) return;
    own.act();
    this.note(own.label);
  }
  /** At a table every number is a button, and every game has others. The town refuses the ones that say nothing there. */
  private plays(me: World) {
    if (this.dice() < 0.08) {
      if (me.getUpFromTable()) this.note("Get up");
      return;
    }
    const much = this.one([0, 0, 5, 10, 25, 50]) ?? 0;
    if (me.bet(Math.floor(this.dice() * 13), much)) this.note("Bet");
  }

  private drives({ hero }: World): Partial<Wish> {
    const roll = this.dice();
    if (roll < 0.1) return { brake: 1, turn: this.dice() * 2 - 1 };
    if (roll < 0.15) return { hand: true, horn: true };
    if (roll < 0.25) return { gas: 1, fire: true, aim: this.dice() * Math.PI * 2 };
    if (roll < 0.6) return { gas: 1, turn: (this.dice() - 0.5) * 1.2, special: this.dice() < 0.3 };
    const way = Math.atan2(hero.dy, hero.dx) + (this.dice() - 0.5) * 1.6;
    return { toward: way, push: 0.5 + this.dice() / 2 };
  }
  private walks(me: World): Partial<Wish> {
    const { x, y } = me.hero;
    const near = this.door.aroundThem(me).filter((o) => Math.hypot(o.x - x, o.y - y) < SEES);
    const to = this.dice() < 0.65 ? this.one(near) : undefined;
    const toward = to ? Math.atan2(to.y - y, to.x - x) : this.dice() * Math.PI * 2;
    const roll = this.dice();
    if (roll < 0.15) return { fire: true, tap: true, aim: toward };
    // That helps a friend up, empties a till, and forces a door.
    if (roll < 0.25) return { help: true };
    return { toward, push: this.dice() < 0.5 ? 1 : 0.7 };
  }
}

/** Seconds that they stay somewhere, and where each seed goes: together that is nearly every kind of place there is. */
const STAYS = 20;
type Trip = readonly [Goal, Goal, Goal];
const SEEDS: readonly { name: string; world: Settings; trip: Trip; gun: "pistol" | "bat" }[] = [
  {
    name: "street",
    world: { "time-of-day": 14 },
    // First, before one of them is in a cell.
    trip: ["giver", "street", "police"],
    gun: "pistol",
  },
  {
    name: "boats",
    world: { "time-of-day": 10, weather: "storm" },
    trip: ["boats", "ship", "cart"],
    gun: "pistol",
  },
  {
    name: "metro",
    world: { "time-of-day": 8, weather: "rain" },
    trip: ["metro", "mall", "bus"],
    gun: "bat",
  },
  {
    name: "games",
    world: { "time-of-day": 22 },
    trip: ["backroom", "slots", "arcade"],
    gun: "pistol",
  },
  {
    name: "chop",
    world: { "time-of-day": 23, weather: "fog" },
    trip: ["chop", "guns", "hospital"],
    gun: "pistol",
  },
  {
    name: "bank",
    world: { "time-of-day": 12 },
    trip: ["bank", "warehouse", "street"],
    gun: "pistol",
  },
  {
    name: "tram",
    world: { "time-of-day": 17, weather: "snow" },
    trip: ["tram", "supermarket", "hotel"],
    gun: "bat",
  },
  {
    name: "airport",
    world: { "time-of-day": 5 },
    trip: ["casino", "airport", "tram"],
    gun: "pistol",
  },
];

/**
 * Two of them each time: one on the device that runs the city, and one who hears of everything over the wire. The whole game is round
 * them, as in a session: every step goes through `game.tick`, and a job through `game.action`.
 */
export const BOTS: readonly Long[] = SEEDS.map(({ name, world, trip, gun }, k) => ({
  name: `bots/${k + 1}-${name}`,
  players: 2,
  world,
  *play(on, door) {
    const round = new Round(on, door, "roam");
    const bots = [0, 1].map((n) => new Bot(on, door, n, (k + 1) * 100 + n));
    for (const bot of bots) {
      on.me(bot.n).fight.give(gun);
      bot.saysYes(round);
    }
    // The game says in its first tick who has a job today.
    on.run(1);
    yield;
    for (const place of trip) {
      for (const bot of bots) bot.goesTo(place);
      for (let s = 0; s < STAYS; s++) {
        on.run(1, () => {
          for (const bot of bots) bot.step();
        });
        yield;
      }
    }
    if (trip.includes("giver")) {
      const joined = bots.every(({ did }) =>
        [...did.keys()].some((what) => what.startsWith("Join")),
      );
      on.sure("both of them took a job", joined);
    }
    // Bots that stand in a corner are always the same.
    for (const { did, n } of bots) on.sure(`bot ${n} did something`, did.size > trip.length + 1);
  },
}));
