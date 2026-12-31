// Whether every casino and arcade game is still played the same. For part F1a of the refactor of Crime or Die, that makes a game one
// definition and a line in a list. It goes away with the last pull request of that part.
//
//   node --max-semi-space-size=64 scripts/refactor/same-casinos.mjs --base <folder> [--evenings 4] [--acts 250] [--speed]
//
//   --base      Another checkout, with its own install: how it was. It has to have `play/testcasino.ts`.
//   --head      How it is now, when that is not this checkout.
//   --evenings  So many at every thing, in every kind of house.
//   --acts      What happens in one evening, a third of a second after each other.
//   --speed     Only measures how long what a page asks in every picture takes, on both sides.
//
// It plays on paper: a room with that thing twice and a table for blackjack, four people, and no city. By chance they do anything at all at
// their table, also what makes no sense, get up, sit down somewhere else, stand behind a dealer, cough, make a scene, change their clothes
// and break a machine. Both sides play in this process, one act at a time, and what somebody does follows from what their side shows them.
// It compares, as text, so with the order of the fields: once in every evening where all stools and dealers are and what the buttons say, and
// after every act
//
//   - what each of them sees of their table and of who works there, and what the round brought them, as the sound and the coins ask it
//   - their money, what is theirs in a save, the doors that are shut, and whom the town saw win what, in its order
//   - what the house won
//
// Each table has the dice that it has in a real casino, so one throw more or less is another evening. It stops at the first difference.
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    head: { type: "string", default: resolve(import.meta.dirname, "../..") },
    evenings: { type: "string", default: "4" },
    acts: { type: "string", default: "250" },
    speed: { type: "boolean", default: false },
  },
});
if (!values.base) throw new Error("--base says which checkout to compare with");

/** The files of the game in one checkout. */
async function opens(root) {
  const game = join(resolve(root), "games/crime-or-die");
  const need = createRequire(join(game, "package.json"));
  const { createServer } = await import(pathToFileURL(need.resolve("vite")).href);
  const server = await createServer({
    ...{ root: game, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (file) => server.ssrLoadModule(`/src/${file}`);
  const [paper, dome, seats, moments, num, pins] = [
    await load("play/testcasino.ts"),
    await load("casino/dome.ts"),
    await load("casino/seats.ts"),
    await load("casino/moments.ts"),
    await load("map/num.ts"),
    await load("casino/places.json"),
  ];
  const things = Object.keys(pins.default);
  const { timed } = dome;
  return { ...paper, ...seats, ...moments, ...num, timed, things, close: () => server.close() };
}

const NAMES = ["ann", "bob", "cat", "dan"];
/** `LATE` of `casino/board.ts`: one more chip on what came out already. */
const LATE = 3;

/** One evening on one side. `act` lets something happen, and gives how it stands then. */
function evening(side, house, thing, seed) {
  const { PaperHouse, Rng, anything, timed, placesOf, dealersOf, takingsOf, hashText } = side;
  const how = { mall: seed % 3 === 2, turn: seed % 4, secret: 1000 + seed };
  const hall = new PaperHouse(house, ["bar", thing, "blackjack", thing], how);
  const { casinos } = hall;
  const all = NAMES.map((name) => hall.comes(name, 5000));
  const places = placesOf(hall.room);
  const rng = new Rng(seed, hashText(`${house} ${thing}`), 9);
  const sits = (who) => {
    // Most of the time at the thing that this evening is about.
    const place = places[rng.int(5) === 0 ? rng.int(places.length) : 0];
    return `sits ${hall.sits(who, place, rng.int(place.stools.length))}`;
  };
  const plays = (who) => {
    const view = casinos.view(who.self);
    if (!view) return sits(who);
    const isDome = "opened" in view && rng.int(2) === 0;
    // Nobody looks, and their page says what still fits: `[field, much]`, or their own bet back.
    const slips = view.late !== undefined && rng.int(2) === 0;
    // A dome only goes on when somebody shakes and opens it: 5 to 8, for the dice that lie there now.
    const [what, much] = slips
      ? [LATE, view.late[1] ?? 0]
      : isDome
        ? [timed(5 + rng.int(4), view), 0]
        : anything(view, rng);
    const costs = hall.asks(who, what, much);
    if ("hangs" in view) {
      casinos.throws(who.self, view.n + 1, [1.2, view.hangs.at, view.hangs.peg]);
    }
    if ("thrown" in view) casinos.throws(who.self, view.thrown + 1, side.THROW);
    if (slips && costs !== 0) return `is late at ${view.game} ${view.way ?? ""}: ${costs}`;
    return `asks ${what} for ${much}: ${costs}`;
  };
  const RARE = [
    (who) => casinos.stand(who.self),
    (who) => sits(who),
    (who) => casinos.scene(who.self),
    (who) => casinos.scene(who.self),
    (who) => {
      const dealers = dealersOf(hall.room);
      casinos.stand(who.self);
      const at = dealers[rng.int(dealers.length)];
      hall.walks(who, at);
      // Now and then so long that they are nearly put outside for it.
      hall.run(rng.int(4) === 0 ? 24 : 0.1);
      casinos.cough(who.self);
    },
    (who) => casinos.forgets(who.self),
    (who) => {
      who.carries = !who.carries;
    },
    (who) => {
      const key = hall.keyOf(places[rng.int(places.length)]);
      // Only now and then it is really gone: then nobody can play there any more.
      const much = casinos.broken(key, who.self);
      if (rng.int(20) === 0) hall.taken.add(key);
      return `breaks ${key}: ${much}`;
    },
  ];
  for (const who of all) sits(who);
  return {
    /** Every stool and every dealer in there, with what the button says. Each side walks to its own, so nobody would notice another spot. */
    places: JSON.stringify([places, dealersOf(hall.room)]),
    act() {
      const who = all[rng.int(all.length)];
      const rare = rng.int(9) === 0 ? RARE[rng.int(RARE.length)] : undefined;
      const does = `${who.id} ${rare ? (rare(who) ?? "something rare") : plays(who)}`;
      hall.run(1 / 3);
      const stands = all.map((one) => {
        const view = casinos.view(one.self);
        return {
          ...{ id: one.id, view, takings: view && takingsOf(view), cash: one.cash },
          ...{ owed: casinos.owed(one.self), watched: casinos.watched(one.self) },
          ...{ barred: casinos.barred(one.self), found: one.found.length },
        };
      });
      const won = casinos.houseOf(hall.shop, 0).won;
      return { does, all: stands, wins: hall.wins.splice(0), won };
    },
  };
}

/** Says where two texts are not the same, and whether they are not. */
function differs(where, a, b) {
  if (a === b) return false;
  const at = [...a].findIndex((c, i) => c !== b[i]);
  console.log(`NOT THE SAME: ${where}`);
  console.log(`  it was  … ${a.slice(Math.max(0, at - 160), at + 160)}`);
  console.log(`  it is   … ${b.slice(Math.max(0, at - 160), at + 160)}`);
  return true;
}
function compares(base, head) {
  const [evenings, acts] = [Number(values.evenings), Number(values.acts)];
  const many = { looks: 0, views: 0, wins: 0, watched: 0, out: 0 };
  const [rounds, late] = [new Map(), new Map()];
  for (const house of Object.keys(head.HOUSES)) {
    for (const thing of head.things) {
      for (let seed = 0; seed < evenings; seed++) {
        const [was, is] = [base, head].map((side) => evening(side, house, thing, seed));
        const where = `${house}, ${thing}, evening ${seed}`;
        if (differs(`${where}, the places`, was.places, is.places)) return false;
        for (let k = 0; k < acts; k++) {
          const [one, other] = [was.act(), is.act()];
          const [a, b] = [JSON.stringify(one), JSON.stringify(other)];
          if (differs(`${where}, act ${k}`, a, b)) return false;
          many.looks++;
          many.wins += other.wins.length;
          const [, slipped] = /is late at (.*):/.exec(other.does) ?? [];
          if (slipped) late.set(slipped, (late.get(slipped) ?? 0) + 1);
          for (const { view, watched, barred } of other.all) {
            if (view) many.views++;
            if (watched?.nerves) many.watched++;
            if (barred.length > 0) many.out++;
            if (view?.round > 0) rounds.set(view.game, (rounds.get(view.game) ?? 0) + 1);
          }
        }
      }
    }
  }
  const { looks, views, wins, watched, out } = many;
  console.log(`The same: ${looks} acts, ${views} views, ${wins} times that somebody won.`);
  console.log(`  ${watched} times somebody was looked at, and ${out} times a door was shut.`);
  const says = (counted) => {
    const sorted = [...counted].sort(([p], [q]) => (p < q ? -1 : 1));
    return sorted.map(([what, n]) => `${what} ${n}`).join(", ");
  };
  console.log(`  Views after a round: ${says(rounds)}`);
  console.log(`  Bets that came too late: ${says(late)}`);
  return true;
}

/** Nanoseconds for one of each: a room that is asked again, one that is new, and what a round brought. */
function speed(side) {
  const { PaperHouse, things, placesOf, dealersOf, takingsOf } = side;
  const views = things.map((thing) => {
    const hall = new PaperHouse("casino", [thing]);
    const ann = hall.comes("ann");
    hall.sits(ann, placesOf(hall.room)[0]);
    return hall.casinos.view(ann.self);
  });
  const { room } = new PaperHouse("casino", [...things, ...things]);
  const times = (many, does) => {
    const all = Array.from({ length: 7 }, () => {
      const from = process.hrtime.bigint();
      for (let k = 0; k < many; k++) does(k);
      return Number(process.hrtime.bigint() - from) / many;
    });
    return Math.round(all.sort((p, q) => p - q)[3]);
  };
  return {
    "placesOf, again": times(2e6, () => placesOf(room)),
    "dealersOf, again": times(2e6, () => dealersOf(room)),
    "placesOf, a new room of 54 things": times(5000, () => placesOf({ ...room })),
    takingsOf: times(2e6, (k) => takingsOf(views[k % views.length])),
  };
}

const [base, head] = [await opens(values.base), await opens(values.head)];
if (values.speed) {
  // The first one warms up what both of them use.
  speed(base);
  const [was, is] = [speed(base), speed(head)];
  for (const what of Object.keys(is)) console.log(`${what}: ${was[what]} ns was, ${is[what]} is`);
} else if (!compares(base, head)) process.exitCode = 1;
for (const side of [base, head]) await side.close();
