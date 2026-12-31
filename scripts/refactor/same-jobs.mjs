// Whether the jobs of the group are still the same, word for word and dollar for dollar. For part F3 of the refactor of Crime or Die, that
// makes a job one definition and a line in a list.
//
//   node --max-semi-space-size=64 scripts/refactor/same-jobs.mjs --base <folder>
//
//   --base   Another checkout, with its own install: how it was.
//
// It asks both sides the same, in memory: every card and its order of fields, the cards of forty days in three cities with and without the
// police, who has each and where they stand, the pay for one to eight the first time and the second, the list at every step, and the HTML of
// the app, of who has one and of the line at the top for every job, step, crew and way it can stand. And it lets each job really begin, for
// one to eight, and looks at what it is and what everybody sees of it after a second.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { codeOf, opens, ROOT } from "./shared/two-sides.mjs";

const { values } = parseArgs({ options: { base: { type: "string" }, play: { type: "string" } } });
const CREWS = [1, 2, 3, 4, 5, 6, 7, 8];
const DAYS = [null, ...Array.from({ length: 40 }, (_, k) => k + 1)];

async function asks(root) {
  const { load, act, createElement, createRoot, window, close } = await opens(root);
  const says = (what, answer) => console.log(JSON.stringify([what, answer]));
  const jobs = await load("play/jobs.ts");
  const { GIVERS, giversOf } = await load("play/givers.ts");
  const { JOB_IDS, JOBS } = jobs;
  says("ids", JOB_IDS);
  for (const id of JOB_IDS) {
    const { loot, ...card } = JOBS[id];
    says(`${id}: card`, [Object.keys(JOBS[id]), card, CREWS.map(loot)]);
    says(`${id}: giver`, [Object.keys(GIVERS[id]), GIVERS[id]]);
    for (const again of [false, true]) {
      for (const base of [1, 5000, 13_750, 250_000]) {
        const deals = CREWS.map((crew) => jobs.dealOf(id, base, again, crew));
        says(`${id}: pays of ${base}, ${again ? "again" : "first"}`, deals);
      }
    }
    for (const step of [null, ...Object.keys(card.says)]) {
      says(`${id}: list at ${step}`, jobs.listOf(id, step));
    }
  }

  // --- The days ---
  const { makeCity } = await load("map/generate.ts");
  const { defaults } = await load("map/settings.ts");
  const { Flow } = await load("traffic/flow.ts");
  const { Ground } = await load("play/ground.ts");
  const { homesOf } = await load("room/homes.ts");
  for (const seed of ["jobs-1", "jobs-2", "jobs-3"]) {
    const city = makeCity({ ...defaults(), seed });
    const flow = new Flow(city);
    const ground = new Ground(flow);
    const onFoot = (x, y) => ground.pavement(x, y);
    for (const police of [true, false]) {
      for (const day of DAYS) {
        const cards = jobs.cardsOf(city.code, day, police);
        const [home] = homesOf(city);
        const people = giversOf(city, flow.works, onFoot, { day, home, jobs: cards });
        says(`${seed}: day ${day}, police ${police}`, [cards, people]);
      }
    }
  }

  // --- The screen ---
  const { JobLine, JobTalk, OddJobs, toDo } = await load("room/oddjobs.tsx");
  const { NO_SIGHT } = await load("play/jobconsts.ts");
  const name = (id) => (id === "p0" ? "You" : id.toUpperCase());
  const html = (element) => {
    const box = window.document.createElement("div");
    const own = createRoot(box);
    act(() => own.render(element));
    const text = box.innerHTML;
    act(() => own.unmount());
    return codeOf(text);
  };
  const nothing = () => {};
  const call = { goes: true, rings: true, read: nothing };
  const sights = [
    null,
    { ...NO_SIGHT, marks: [["drop", 5, 300]] },
    { ...NO_SIGHT, marks: [], carries: true, can: "load", into: "Merrow", loaded: 2 },
    { ...NO_SIGHT, marks: [], carries: true },
  ];
  // Only among the containers of this one there is something to know and to hear.
  const knows = [
    ...Array.from({ length: 10 }, (_, said) => ({ ...NO_SIGHT, marks: [], said })),
    ...["colour", "pile", "part", "beside"].flatMap((what) =>
      [0, 1, 2, 3, 4, 5].map((n) => ({ ...NO_SIGHT, marks: [], clues: [[what, n]] })),
    ),
  ];
  const pays = { until: 160, safe: 1600, pay: 2800, each: 150 };
  const goals = [
    { brought: 0, got: 0, lost: 0 },
    { brought: 0, got: 4, lost: 0 },
    { brought: 4, got: 0, lost: 1 },
    { brought: 1, got: 0, lost: 4 },
  ];
  for (const id of JOB_IDS) {
    for (const step of Object.keys(JOBS[id].says)) {
      for (const crew of CREWS) {
        const all = Array.from({ length: crew }, (_, k) => `p${(k + (crew % 2)) % crew}`);
        const seen = id === "swing-shift" ? [...sights, ...knows] : sights;
        const looks = [];
        for (const phase of ["asks", "on", "over"]) {
          for (const goal of goals) {
            const now = { ...pays, id, crew: all, phase, step, total: 7, enough: 4, ...goal };
            for (const own of seen) {
              const sight = own && { ...own, step: crew % 3 === 0 ? step : null };
              const board = { now, done: [id], won: [], rests: null };
              const world = {
                ...{ job: sight, hero: { x: 0, y: 0 }, mark: nothing },
                town: { givers: [{ ...GIVERS[id], id, x: 300, y: 400 }] },
              };
              const page = { now: 100, world };
              const deck = { jobs: board, cards: [id], run: null, me: "p0", here: all, name };
              const more = { ...deck, wants: nothing };
              looks.push(
                toDo(board, sight, "p0", name),
                html(createElement(JobLine, { ...more, page, here: crew })),
                html(createElement(OddJobs, { ...more, page, lead: nothing, call })),
              );
            }
          }
        }
        says(`${id}: screen at ${step} for ${crew}`, looks);
      }
    }
    const deck = { cards: [id], run: null, me: "p0", here: ["p0", "p1"], name, wants: nothing };
    const at = { at: id, tomorrow: null, close: nothing, jobs: jobs.NO_JOBS };
    says(`${id}: talk`, html(createElement(JobTalk, { ...deck, ...at })));
  }

  // --- How each begins ---
  const { World } = await load("play/world.ts");
  const { Rides } = await load("traffic/rides.ts");
  const { testSpot } = await load("play/testspot.ts");
  const { STEP, HANDS_OFF } = await load("drive/car.ts");
  const { parkedIn } = await load("drive/parked.ts");
  const city = makeCity(defaults());
  const rides = Rides.of(city);
  const spot = testSpot(city);
  for (const id of JOB_IDS) {
    for (const crew of CREWS) {
      const flow = new Flow(city, rides.street());
      Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
      const look = { x0: spot.x - 80, y0: spot.y - 60, x1: spot.x + 80, y1: spot.y + 60 };
      flow.advance(100, look);
      const all = [new World(flow, spot.x, spot.y, parkedIn)];
      const { town } = all[0];
      while (all.length < crew) {
        const next = [flow, spot.x + all.length, spot.y, parkedIn, undefined, undefined, town];
        all.push(new World(...next));
      }
      for (const [k, w] of all.entries()) Object.defineProperty(w, "id", { value: `p${k}` });
      town.police.strength = "normal";
      const did = all.map((w) => town.jobs.join(w, id));
      if (crew === 1) town.jobs.go(all[0], true);
      const { run } = town.jobs;
      const sees = () => [town.jobs.now, all.map((w) => town.jobs.sight(w)), town.jobs.locked];
      const first = [did, run?.constructor.name, structuredClone(sees())];
      let time = 100;
      for (let t = 0; t < 1; t += STEP) {
        time += STEP;
        flow.advance(time, look);
        town.begin();
        for (const w of all) w.move({ ...HANDS_OFF, run: false });
        town.step();
      }
      const cars = town.loose.map((c) => [c.vehicle.name, c.x, c.y, c.dir, c.dice]);
      says(`${id}: begins with ${crew}`, [first, sees(), cars]);
    }
  }
  await close();
}

function side(root) {
  const args = ["--max-semi-space-size=64", fileURLToPath(import.meta.url), "--play", root];
  const ran = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 29 });
  if (ran.status !== 0) throw new Error(`${root}: ${ran.stderr}`.slice(0, 3000));
  return ran.stdout.split("\n").filter((line) => line.startsWith("["));
}

if (values.play) {
  await asks(resolve(values.play));
  process.exit(0);
}
if (!values.base) throw new Error("Which checkout is the base?");
const [was, is] = [resolve(values.base), ROOT].map(side);
const k = was.findIndex((line, n) => line !== is[n]);
if (k >= 0 || was.length !== is.length) {
  console.log(`NOT THE SAME, answer ${k} of ${was.length} and ${is.length}`);
  console.log(`was: ${was[k]?.slice(0, 1500)}\nis:  ${is[k]?.slice(0, 1500)}`);
  process.exit(1);
}
const count = (what) => was.filter((line) => JSON.parse(line)[0].includes(what)).length;
console.log(
  `The same: ${was.length} answers. ${count(": day ")} days with who has a job, ${count(": pays")} times the pay for one to eight, ` +
    `${count(": screen")} steps with every crew on the screen, ${count(": begins")} jobs that begin.`,
);
