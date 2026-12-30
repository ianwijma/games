/**
 * The long evening: three players for five minutes, in a city with everything on. It gets dark, the weather turns, the police look for
 * them, and halfway the owner's page loads again. Everybody has a list of errands, and does all three at once whatever comes up:
 * one is in a race while another holds up a shop. In between errands they do as a bot does.
 *
 * A short scene is about one thing. This one is for what happens when all of those meet, and after minutes of it.
 */
import { Bot } from "./bots";
import type { blackjack, JobId, Place, Wish, World } from "./door";
import type { Door, Stage } from "./kit";
import type { Long } from "./long";
import { Round } from "./round";

/** Goes on by one step of the room at every `yield`, so the others go on too. */
type Errand = Generator<void, void>;
/** One of the three, with all that an errand needs. */
interface Who {
  on: Stage;
  door: Door;
  round: Round;
  n: number;
  bot: Bot;
  /** What went well, for the end: an evening in which nothing happens is always the same. */
  did: Set<string>;
}
const SECOND = 60;

const meOf = ({ on, n }: Who): World => on.me(n);
const wish = ({ on, n }: Who, own?: Partial<Wish>) => on.wish(n, own);
function* waits(seconds: number): Errand {
  for (let k = 0; k < seconds * SECOND; k++) yield;
}
/** Waits until something is true, but no longer than this. Whether it came true. */
function* until(seconds: number, done: () => boolean): Generator<void, boolean> {
  for (let k = 0; k < seconds * SECOND; k++) {
    if (done()) return true;
    yield;
  }
  return done();
}
/** Until they can go somewhere: nobody has them, and they do not lie there. */
const free = (who: Who) => until(8, () => !meOf(who).helpless && !meOf(who).held);
/** Presses the first button that begins with this. */
function press(who: Who, words: string): boolean {
  const own = who.door.actionsOf(meOf(who)).find((a) => a.label.startsWith(words) && !a.off);
  own?.act();
  return own !== undefined;
}
/** Puts them at a spot on the street, also out of a shop, a station or a tram. */
function put({ on, n }: Who, x: number, y: number) {
  on.me(n).visitSpot(x, y);
  on.put(n, x, y);
}
/** Goes to a building and in, through its door. */
function* enters(who: Who, place: Place): Generator<void, boolean> {
  who.bot.goesTo(place);
  return yield* until(4, () => meOf(who).inside !== null);
}
/** Stands before the first till in there. */
function* toTill(who: Who): Generator<void, boolean> {
  const { inside } = meOf(who);
  const till = inside && who.door.roomOf(inside.unit).tills[0];
  if (!till) return false;
  who.on.put(who.n, ...inside.toMap(till.pay.a, till.pay.b));
  wish(who);
  yield* waits(0.4);
  return true;
}
/** Beside a car, and at its wheel a moment later. */
function* takes(who: Who, car: ReturnType<Stage["car"]>): Generator<void, boolean> {
  const off = car.wide / 2 + 0.6;
  put(who, car.x - Math.sin(car.dir) * off, car.y + Math.cos(car.dir) * off);
  wish(who);
  yield* waits(0.4);
  press(who, "Steal");
  return yield* until(1, () => who.on.guest(who.n).hero.car === car);
}

// --- The errands ---

const goes = (place: Place) =>
  function* (who: Who): Errand {
    who.bot.goesTo(place);
    yield;
  };
const buys = (place: Place) =>
  function* (who: Who): Errand {
    if (!(yield* enters(who, place)) || !(yield* toTill(who))) return;
    const goods = meOf(who).offer()?.goods ?? [];
    for (const k of goods.keys()) {
      const { score } = meOf(who);
      if (meOf(who).buy(k, 0) && meOf(who).score < score) who.did.add(`bought at ${place}`);
      yield* waits(0.4);
      if (k >= 2) return;
    }
  };
const robs = (place: Place) =>
  function* (who: Who): Errand {
    meOf(who).fight.give("pistol");
    if (!(yield* enters(who, place)) || !(yield* toTill(who))) return;
    const { money } = who.on.guest(who.n);
    wish(who, { help: true });
    if (yield* until(8, () => who.on.guest(who.n).money > money)) who.did.add("held up a shop");
    who.bot.goesTo("street");
  };
/** Onto the mat of a chop shop with a car that is not theirs. */
function* sells(who: Who): Errand {
  const { on, n } = who;
  who.bot.goesTo("chop");
  yield* waits(0.5);
  const pad = meOf(who).closestDealer("chop");
  if (!pad) return;
  if (!(yield* takes(who, on.car("merrow", pad.x, pad.y, Math.atan2(pad.dy, pad.dx))))) return;
  const { money } = on.guest(n);
  meOf(who).sell();
  if (yield* until(1, () => on.guest(n).money > money)) who.did.add("sold a car");
}
/** Shoots around before a police station. */
function* shoots(who: Who): Errand {
  who.bot.goesTo("police");
  meOf(who).fight.give("smg");
  for (let k = 0; k < 24; k++) {
    wish(who, { fire: true, tap: true, aim: k * 1.1 });
    yield* waits(0.5);
  }
}
/** Down an open road in something fast. */
function* flees(who: Who): Errand {
  const { x, y } = who.on.spot;
  yield* free(who);
  if (!(yield* takes(who, who.on.car("skarn", x, y)))) return;
  who.did.add("on the run");
  wish(who, { gas: 1 });
  yield* until(12, () => who.on.guest(who.n).hero.car === null);
}
/** In a boat, and round the buoys against those of the game. */
function* races(who: Who): Errand {
  const { on, door } = who;
  const course = door.courseOf(door.withQuays(on.city));
  if (!course) return;
  const { start, dx, dy } = course;
  const dir = Math.atan2(dy, dx);
  if (!(yield* takes(who, on.car("aquaholic", start.x, start.y, dir)))) return;
  press(who, "Race around the buoys");
  wish(who, { push: 1, toward: dir });
  if (yield* until(1, () => door.raceOf(meOf(who)) !== null)) who.did.add("in a race");
  yield* waits(25);
}
/** To whoever has this job, and says yes. The others only have to say so. */
const begins = (id: JobId) =>
  function* (who: Who): Errand {
    const { on, round, n } = who;
    const giver = on.town.givers.find((g) => g.id === id);
    if (!giver) return;
    put(who, giver.x + 1, giver.y);
    wish(who);
    if (!(yield* until(2, () => on.room.live.mayAsk(`p${n}`, id)))) return;
    for (const other of [n, ...[0, 1, 2].filter((o) => o !== n)]) {
      round.asks(other, { type: "job", id, what: "join" });
    }
    if (on.town.jobs.now?.phase === "on") who.did.add("on a job");
  };
/** To where the job wants them. */
function* works(who: Who): Errand {
  const [mark] = meOf(who).job?.marks ?? [];
  if (!mark) return;
  meOf(who).visitSpot(mark[1] + who.n * 2, mark[2]);
  yield;
}
/** Down on the street. Somebody has to come. */
function* falls(who: Who): Errand {
  yield* free(who);
  who.bot.goesTo("street");
  yield* waits(1);
  wish(who);
  meOf(who).hurt(300, "fall");
  yield* waits(1);
  yield* until(12, () => !meOf(who).helpless);
}
const helps = (friend: number) =>
  function* (who: Who): Errand {
    const { on } = who;
    yield* free(who);
    if (!(yield* until(12, () => on.guest(friend).pose?.state === "down"))) return;
    const { x, y } = on.guest(friend).hero;
    put(who, x + 1, y);
    const { helped } = on.guest(friend);
    wish(who, { help: true });
    if (yield* until(6, () => on.guest(friend).helped > helped)) who.did.add("helped a friend up");
  };
/** They do not wait for anybody, and wake up in the hospital. */
function* dies(who: Who): Errand {
  meOf(who).hurt(300, "fall");
  yield* waits(1.5);
  meOf(who).giveUp();
  yield* until(8, () => !meOf(who).helpless);
  if (meOf(who).inBed) who.did.add("woke up in the hospital");
}
/** A few hands of blackjack in a back room. */
function* cards(who: Who): Errand {
  const { door, on, n } = who;
  if (!(yield* enters(who, "backroom"))) return;
  const { inside } = meOf(who);
  const table = inside && door.placesOf(inside.room).find((p) => p.game === "blackjack");
  const [stool] = table?.stools ?? [];
  if (!inside || !stool) return;
  on.put(n, ...inside.toMap(stool.a - stool.da * 0.7, stool.b - stool.db * 0.7));
  wish(who);
  yield* waits(0.4);
  if (!press(who, "Play: blackjack")) return;
  yield* waits(0.5);
  const { BET, DEAL, HIT, STAND } = door.blackjack;
  for (let k = 0; k < 4 && meOf(who).seat; k++) {
    const { chips } = door.tableOf<blackjack.BlackjackView>(meOf(who));
    if (meOf(who).bet(BET, chips[0] ?? 0)) who.did.add("played cards");
    for (const what of [DEAL, HIT, STAND]) {
      yield* waits(1);
      meOf(who).bet(what, 0);
    }
    yield* waits(3);
  }
  meOf(who).getUpFromTable();
}

/** When everybody goes where, in seconds. An errand that is not done yet is over when the next one begins. */
type Plan = readonly (readonly [at: number, errand: (who: Who) => Errand])[];
const PLANS: readonly Plan[] = [
  [
    ...([
      [0, goes("street")],
      [12, sells],
      [30, shoots],
      [54, flees],
      [90, goes("coffee")],
    ] as const),
    ...([
      [116, works],
      [150, falls],
      [178, cards],
    ] as const),
    ...([
      [214, dies],
      [232, goes("tram")],
      [262, goes("mall")],
      [282, goes("police")],
    ] as const),
  ],
  [
    ...([
      [0, buys("coffee")],
      [14, buys("guns")],
      [32, robs("supermarket")],
    ] as const),
    ...([
      [62, goes("metro")],
      [98, begins("compact-cars")],
      [114, works],
    ] as const),
    ...([
      [151, helps(0)],
      [172, cards],
      [212, goes("bank")],
      [240, sells],
    ] as const),
    ...([
      [256, goes("boats")],
      [280, goes("chop")],
    ] as const),
  ],
  [
    ...([
      [0, goes("metro")],
      [24, goes("bus")],
      [44, races],
      [84, goes("cart")],
    ] as const),
    ...([
      [118, works],
      [150, goes("ship")],
      [178, goes("airport")],
    ] as const),
    ...([
      [212, goes("warehouse")],
      [236, goes("casino")],
      [268, goes("arcade")],
    ] as const),
  ],
];
/** How long it is, and when the owner's page loads again: the whole game goes through a save, in the middle of all this. */
const [LONG, LOADS] = [300, 206];
/** What has to have happened, or it is a quiet evening that says little. */
const MUST = [
  ...["bought at coffee", "held up a shop", "sold a car", "hunted by the police", "in a race"],
  ...["arrested", "on the run", "on a job", "helped a friend up", "woke up in the hospital"],
  "played cards",
];

export const EVENING: Long = {
  name: "evening",
  players: 3,
  // From before sunset into the night. The weather follows from the seed: clear, then a storm, and fog in the last minute.
  world: {
    ...{ seed: "evening 102", "time-of-day": 18.5, "day-length": 24 },
    ...{ weather: "changing", traffic: 30, walkers: 60 },
  },
  *play(on, door) {
    const round = new Round(on, door, "roam");
    const did = new Set<string>();
    const all = PLANS.map((plan, n): { who: Who; plan: Plan; now: Errand | null } => {
      const bot = new Bot(on, door, n, 7000 + n);
      return { who: { on, door, round, n, bot, did }, plan, now: null };
    });
    for (let s = 0; s < LONG; s++) {
      if (s === LOADS - 4) {
        // A wreck that burns while it goes into the save.
        const { x, y } = on.guest(2).hero;
        Object.assign(on.car("merrow", x + 14, y), { damage: 100, fuse: 0.5 });
      }
      if (s === LOADS) round.loads();
      for (const one of all) {
        const next = one.plan.find(([at]) => at === s);
        if (next) one.now = next[1](one.who);
      }
      on.run(1, () => {
        for (const one of all) {
          // A page that just loaded again has to hear where it is first.
          if (!on.page(one.who.n).world) continue;
          if (one.now?.next().done) one.now = null;
          if (!one.now) one.who.bot.step();
        }
      });
      for (const { law, tally } of all.map(({ who }) => on.guest(who.n))) {
        if (law.heat >= 2) did.add("hunted by the police");
        if (tally.arrests > 0) did.add("arrested");
      }
      yield;
    }
    const not = MUST.filter((what) => !did.has(what));
    on.sure(`all of it happened, and not that nobody ${not.join(", ")}`, not.length === 0);
  },
};
