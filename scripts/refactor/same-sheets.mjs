// Whether every element at the top of the screen of a room still looks the same after a style sheet was cut, or loads at another place. For
// part X03 of the refactor of Crime or Die, that cut the sheet of the jobs in three. The hit list, whose line has the same sheet, can use it.
//
//   node scripts/refactor/same-sheets.mjs --base <commit>
//
// It draws single screens and needs no build. `same-styles.mjs` walks through the real pages: see README.md.
//
//   --base   The commit to compare with. It needs no checkout.
//   --swap   Two sheets of the new side that change places, to see that this can be red: `room/line.css,features/jobs/hud.css`
//   --of     Says of these sheets too which rules met nothing, though they are not new: `features/day/hud-night.css,room/line.css`
//   --chrome A browser that is there already, when the one of Playwright is not
//
// The guard only says that the order of the sheets is another one. This says whether anybody can see that. It takes the sheets of both sides
// in the order under `sheets` in `structure.json`, draws the same HTML with each of the two in a browser without a screen, and compares the
// style of every element as the browser worked it out, also what stands before and behind it: every property, on four sizes of a screen,
// and on each of those once more for who asked their device to move less.
//
// The HTML is that of the game itself, as it is now: the lines, messages and screens of `room/`, each by itself and as many at once as fit.
// **It only sees what is in `SCENES`.** What nobody draws there is not compared. It says at the end which rules of the new sheets met
// nothing at all: look whether yours is among them.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { BROWSER } from "../../games/crime-or-die/src/scenes/pictures/shoot.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const GAME = "games/crime-or-die";
const { values } = parseArgs({
  options: {
    ...{ base: { type: "string" }, swap: { type: "string" }, chrome: { type: "string" } },
    of: { type: "string" },
  },
});
if (!values.base) throw new Error("Say with --base which commit to compare with");

/** One side: how a file is read there. */
const was = (file) =>
  execFileSync("git", ["-C", ROOT, "show", `${values.base}:${GAME}/${file}`], {
    encoding: "utf8",
    maxBuffer: 1e8,
  });
const is = (file) => readFileSync(path.join(ROOT, GAME, file), "utf8");
/** All sheets of a room, one after the other. What a sheet imports stands in its place. */
function sheetsOf(read, swap = []) {
  const order = JSON.parse(read("structure.json")).sheets["room/module.ts"];
  const [a, b] = swap.map((name) => order.indexOf(name));
  if (a < 0 || b < 0) throw new Error(`There is no such sheet: ${swap}`);
  if (swap.length === 2) [order[a], order[b]] = [order[b], order[a]];
  const whole = (file) =>
    read(`src/${file}`).replace(/@import\s+"([^"]+)";/g, (_, to) =>
      whole(path.posix.join(path.posix.dirname(file), to)),
    );
  return order.map(whole).join("\n");
}

// --- What is on the screen

const server = await createServer({
  ...{ root: path.join(ROOT, GAME), configFile: false, logLevel: "error", appType: "custom" },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  ssr: { external: ["react", "react-dom"] },
});
const load = (file) => server.ssrLoadModule(`/src/${file}`);
const { JobLine, JobTalk } = await load("features/jobs/hud-line.tsx");
const { OddJobs } = await load("features/jobs/app-oddjobs.tsx");
const { JobCallCard } = await load("features/jobs/app-next.tsx");
// These come out of their lists, so it does not matter in which file they are.
const { LINES } = await load("room/lines.ts");
const { ROOM_APPS } = await load("room/apps.tsx");
const { BESIDE, OVER } = await load("room/boardparts.ts");
const HitLine = LINES.find((line) => line.id === "hit list").Line;
const appOf = (id) => ROOM_APPS.find((one) => one.id === id).Screen;
const { HUD } = await load("designer/hudparts.ts");
const partOf = (id) => [...BESIDE, ...OVER, ...HUD].find((one) => one.id === id).Show;
const { RACES } = await load("features/races/hud.tsx");
const { NO_SIGHT } = await load("features/jobs/rules-consts.ts");

const never = () => {};
const name = (id) => (id === "me" ? "You" : id);
const sight = (more = {}) => ({ ...NO_SIGHT, marks: [["drop", 900, 20]], ...more });
const clues = [
  ["colour", 1],
  ["pile", 2],
  ["beside", 3],
];
const nowOf = (more = {}) => ({
  ...{ id: "swing-shift", crew: ["me", "bo"], phase: "on", until: 160, step: "seek", total: 9 },
  ...{ enough: 5, brought: 2, lost: 1, got: 1, safe: 900, pay: 1800, each: 120, ...more },
});
const boardOf = (now, more = {}) => ({ now, done: [], won: [], rests: null, ...more });
const race = (more) => ({
  ...{ phase: "on", mine: true, time: 42, laps: 2, lap: 1, place: 1, of: 3, kind: "friends" },
  ...{ end: null, best: null, by: "bo", ...more },
});
const parcel = {
  ...{ kind: "parcel", text: 0, pays: 400, x: 40, y: 50, to: [300, 20], state: "on" },
  ...{ until: 110, seconds: 60 },
};
const pageOf = ({ job = null, hits = [], sea = null } = {}) => ({
  now: 100,
  world: {
    ...{ job, hits, hero: { x: 10, y: 20 }, mark: never },
    givers: [{ id: "slow-money", name: "Penny Loafer", where: "by a bank", x: 310, y: 420 }],
    town: { systems: { races: { sight: () => sea } } },
    flow: { finder: { areaAt: () => ({ name: "Downtown", island: "Main" }) } },
  },
});
const cards = ["slow-money", "swing-shift", "snow-day"];
const deck = (now, more) => ({
  ...{ jobs: boardOf(now, more), cards, run: null, me: "me", here: ["me", "bo"], name },
  wants: never,
});
const job = (now, page = pageOf({ job: sight() }), me = "me") =>
  h(JobLine, { jobs: boardOf(now), page, me, here: 2, name, wants: never });
const talk = (now, more = {}) =>
  h(JobTalk, { at: "board", tomorrow: null, close: never, ...deck(now), ...more });
const app = (now, more, page = pageOf({ job: sight() })) =>
  h(OddJobs, { ...deck(now, more), page, lead: never, call: { goes: true, read: never } });
/** An app on the phone, and something on the map that it lies over. */
const phone = (screen) =>
  h(
    "div",
    { className: "cod-phone-back" },
    h(
      "div",
      { className: "cod-phone" },
      h("div", { className: "cod-phone-screen" }, h("div", { className: "cod-app" }, screen)),
    ),
  );
const play = (...inside) => h("div", { className: "cod-play" }, ...inside);
const going = h("div", { className: "cod-going" }, h("strong", null, "To the docks"));
const car = h("p", { className: "cod-hud-line" }, "Merrow");
const rule = h(
  "p",
  { className: "cod-room-rule", role: "status" },
  h("strong", null, "Your hit list"),
  h("span", null, "Done"),
);
const ANSWERS = [
  ["End the day", "yes"],
  ["Keep going", "away"],
];
const buzz = h(partOf("message"), {
  buzz: {
    ...{ news: true, read: never },
    card: { key: "a", title: "You made it", about: "Call it a day?", answers: ANSWERS },
  },
  act: never,
});
const call = h(JobCallCard, {
  ...{ world: pageOf({ job: sight() }).world, title: "Snow Day", says: "Bring it", read: never },
});
const sea = (more) => h(RACES.Line, { page: pageOf({ sea: race(more) }), name, me: "me" });
const hit = h(HitLine, { page: pageOf({ hits: [parcel] }) });
/** In a hurry, which looks different. */
const late = h(HitLine, { page: pageOf({ hits: [{ ...parcel, until: 105 }] }) });
const wreck = { ...parcel, kind: "wreck", name: "skarn", colour: [9, 9, 9], to: undefined };
/** One that they have with them, one that waits, one with a picture of a car, and one that is done. */
const hitApp = h(appOf("hits"), {
  head: {
    hits: {
      me: {
        hits: [
          parcel,
          { ...parcel, kind: "boat", state: "open" },
          { ...wreck, state: "open" },
          { ...parcel, state: "done" },
        ],
      },
    },
  },
  ...{ me: "me", run: {}, page: pageOf(), lead: never },
});
const wish = { name: "merrow", colour: [1, 2, 3], price: 1000, area: "Mint Row", x: 1, y: 2 };
const wantedApp = h(appOf("wanted"), {
  head: {
    wanted: {
      cars: [
        { ...wish, sold: false },
        { ...wish, name: "skarn", sold: true },
      ],
    },
  },
  ...{ me: "me", run: null, page: pageOf(), lead: never },
});
// --- The day. Three who play, because the walk of `same-styles.mjs` is alone: who waits for whom is only in here.

const who = (id, more = {}) => ({
  ...{ id, name: id, earned: 0, banked: 0, haul: 0, lost: 0, downs: 0, crashes: 0, arrests: 0 },
  ...{ jump: 0, combo: 0, hits: 0, ...more },
});
const ROWS = [
  who("me", { earned: 900, haul: 800, lost: 120, crashes: 3 }),
  who("bo", { earned: 4100, haul: 2500, jump: 14, combo: 150, arrests: 1 }),
  who("cy"),
];
const REPORT = {
  day: 2,
  quota: 5000,
  banked: 6100,
  line: [0, 900, 6100],
  heats: [0, 3, 1],
  rows: ROWS,
};
const runOf = (more = {}) => ({
  ...{ rules: { difficulty: "normal", growth: "step", minutes: 10 }, phase: "day", day: 2 },
  ...{ since: 0, until: 400, place: 0, picks: {}, crew: 3, quota: 5000, banked: 6100, total: 9000 },
  ...{ wallet: 2000, ups: { cars: 0, jobs: 0, damage: 0 }, line: [], heats: [], yes: [] },
  ...{ report: REPORT, sums: ROWS, ...more },
});
const atNight = (more) => runOf({ phase: "night", until: 0, ...more });
const AWAY = { asleep: false, reading: false, picks: false, asking: null };
/** The first safehouse is somewhere in this district. */
const CITY = {
  islands: [
    {
      ...{ shore: [-500, -500, 500, -500, 500, 500, -500, 500], labels: [], districts: [] },
      ...{ transit: { lines: [], stops: [] }, x: 0, y: 0 },
      places: [
        { kind: "safehouse", x: 10, y: 20 },
        { kind: "safehouse", x: -90, y: 60 },
      ],
    },
  ],
};
/** What the board hands to one of its parts. */
const now = (more = {}) => ({
  page: { now: 100, mate: (id) => (id === "cy" ? null : { x: 0, y: 0 }) },
  world: {
    flow: { city: CITY, finder: { areaAt: () => ({ name: "Mint Row", zone: "downtown" }) } },
    ...{ banks: [], dealers: { all: [] } },
  },
  ...{ inside: true, head: { dice: null }, run: atNight(), me: "me", isOwner: true, making: null },
  here: ["me", "bo", "cy"].map((id) => ({ id, name: id })),
  ...{ nameOf: name, name, colour: () => "rgb(9, 90, 200)", over: AWAY, says: {} },
  chat: { inline: () => h("div", null, h("h2", null, "Chat"), h("p", null, "Hello")) },
  ...{ act: never, again: never, stopsReading: never, begins: never },
  ...more,
});
const night = (making) => h(partOf("night line"), now({ making }));
const report = (run, over) => h(partOf("report"), now({ run, over: { ...AWAY, ...over } }));
const morning = (run) => h(partOf("morning"), now({ run, over: { ...AWAY, picks: true } }));
const vote = (more) => runOf({ phase: "wait", until: 0, ...more });
const today = (run) =>
  phone(
    h(appOf("today"), {
      ...{ run, me: "me", here: ["me", "bo", "cy"], act: never, buzz: { news: true, read: never } },
      page: { now: 100, world: { town: { sea: { air: [3, 1] } } } },
    }),
  );
// --- Who is down, on the way to the hospital, and in a bed. With what lies over each other there: the black, the bill and the box at the bottom.

const LIFE = {
  ...{ people: 12, police: 3, fbi: 1, army: 1, bullets: 456, damage: 7890, seconds: 754, heat: 2 },
  how: "fall",
};
const WELL = {
  ...{
    health: 100,
    armour: 0,
    condition: "up",
    left: 0,
    blows: 0,
    lost: 0,
    holds: null,
    helper: null,
  },
  ...{ bed: null, gown: null, arrested: false, sentenced: false, kept: false, woke: 0, bill: null },
};
const CUFFED = { cuffs: true, arrested: false };
/** `law`: what the police do, for who sits in the back of their car: that has the same box. */
const ill = (more, fingers = false, law = {}) => {
  const given = { seen: { vitals: { ...WELL, ...more }, law, sinking: null }, world: {}, fingers };
  return ["eyelids", "handcuffs", "on the ground", "hospital bed"].map((id) =>
    h(partOf(id), { ...given, key: id }),
  );
};
/** The name of a street: that one goes as long as the box is there. */
const sign = h("p", { className: "cod-play-enter" }, h("strong", null, "Mint Row"));
const gone = { condition: "gone", health: 0, left: 2, lost: 450 };

const LOOKS = [
  sight({ clues, said: null }),
  sight({ carries: true, can: "load", into: "van", loaded: 2 }),
  sight(),
];

/** By name: what is on the map, and what lies over it. */
const SCENES = {
  nothing: [[play()]],
  "somebody asks": [[play(), job(nowOf({ phase: "asks" }), undefined, "al")]],
  "they wait": [[play(), job(nowOf({ phase: "asks" })), buzz]],
  "on, with clues": [[play(), job(nowOf(), pageOf({ job: LOOKS[0] }))]],
  "on, with a sack": [
    [play(car), job(nowOf({ id: "snow-day", step: "load" }), pageOf({ job: LOOKS[1] }))],
  ],
  "enough of it": [[play(going), job(nowOf({ got: 4 })), rule]],
  passed: [[play(), job(nowOf({ brought: 6 })), rule]],
  "it fails": [[play(), job(nowOf({ lost: 6 }))]],
  won: [[play(), job(nowOf({ phase: "over", brought: 7 })), rule]],
  lost: [[play(), job(nowOf({ phase: "over", lost: 7, each: 0 }))]],
  "a race": [[play(h("p", { className: "cod-hint" }, "A hint")), sea()]],
  "a race asks": [[play(), sea({ phase: "asks", time: 9 })]],
  "a race is over": [
    [play(), sea({ end: { pay: 50, place: 1, medal: "none", time: 42, record: true } })],
  ],
  "their own list": [[play(), hit, rule]],
  "their own list, nearly too late": [[play(), late]],
  "the night": [[play(), night(null), rule], []],
  "the night, and a city": [[play(), night(0.4)]],
  "all at once": [
    [
      play(going, car),
      job(nowOf(), pageOf({ job: LOOKS[0] })),
      sea(),
      hit,
      night(null),
      buzz,
      call,
      rule,
    ],
  ],
  "all at once, without clues": [
    [play(going, car), job(nowOf({ phase: "asks" })), sea(), hit, call, rule],
  ],
  "the phone over a question": [
    [play(phone(app(null))), job(nowOf({ phase: "asks" }), undefined, "al"), hit, rule],
  ],
  "the app, theirs goes on": [[play(phone(app(nowOf()))), job(nowOf()), hit, buzz]],
  "the app, half of it is done": [[play(phone(app(nowOf({ step: "haul", got: 4 }))))]],
  "the app, what they passed": [
    [play(phone(app(null, { won: ["snow-day"], done: ["snow-day"] })))],
  ],
  "the app, somebody asks": [[play(phone(app(nowOf({ phase: "asks", crew: ["bo"] }))))]],
  "the app of their own list": [[play(phone(hitApp))]],
  "the app with the cars that somebody wants": [[play(phone(wantedApp))]],
  "the table": [[play(), job(nowOf())], [talk(null)]],
  "the table, one goes on": [[play()], [talk(nowOf())]],
  "the table at night": [[play(), night(null)], [talk(null, { tomorrow: true })]],
  "nobody knows yet": [[play()], [talk(null, { tomorrow: false })]],
  "one with a job": [[play()], [talk(null, { at: "slow-money", cards: ["slow-money"] })]],
  "the report by day": [[rule], [report(runOf(), { reading: true })]],
  "the report at night, and two still have to come": [
    [rule],
    [report(atNight({ yes: ["me"] }), { asleep: true })],
  ],
  "it is over": [[rule], [report(atNight({ phase: "over" }), { asleep: true })]],
  "the vote, and one is not there yet": [[], [morning(vote({ picks: { me: 0, bo: 1 } }))]],
  "the vote, on its clock": [[], [morning(vote({ until: 109, picks: { me: 1, bo: 1, cy: 1 } }))]],
  "who roams free, and their friends": [[], [morning(null)]],
  "today, with the quota": [[play(today(runOf({ yes: ["bo"] }))), buzz]],
  "today, and not enough": [[play(today(runOf({ banked: 100 })))]],
  "today, at night": [[play(today(atNight())), night(null)]],
  "down, and somebody helps": [
    [play(sign, ...ill({ condition: "down", left: 12, helper: "bo" })), rule, hit],
  ],
  "down, with a thumb": [[play(sign, ...ill({ condition: "down", left: 12 }, true))]],
  "on the way, before it is black": [[play(sign, ...ill({ ...gone, left: 5.4 })), rule]],
  "on the way, and it gets black": [[play(...ill({ ...gone, left: 4.4 })), rule]],
  "the bill": [[play(car, ...ill({ ...gone, bill: LIFE })), rule, buzz]],
  "the bill of the police": [
    [
      play(
        ...ill({ ...gone, arrested: true, kept: true, bill: { ...LIFE, how: "arrest", army: 0 } }),
      ),
    ],
  ],
  "in a bed": [
    [
      play(
        sign,
        ...ill({ bed: { of: "Saint Relapse", left: null }, gown: "gown", lost: 9, woke: 1 }),
      ),
    ],
  ],
  "in a bed, with a thumb": [
    [play(...ill({ bed: { of: "Saint Relapse", left: null }, gown: "gown", woke: 2 }, true)), rule],
  ],
  "patched up": [[play(sign, ...ill({ bed: { of: "Saint Relapse", left: 7.5 } })), hit]],
  "in the back of a patrol car": [[play(sign, ...ill({}, false, CUFFED)), rule]],
};
/** What only comes up after a while, such as the button of the owner who waited long enough, and the names of friends on the map. */
const LATER = new Set([
  ...["the night", "the report at night, and two still have to come"],
  "who roams free, and their friends",
]);
const withLater = Object.entries(SCENES).flatMap(([title, what]) => [
  [title, what, (text) => text],
  ...(LATER.has(title) ? [[`${title}, later`, what, (t) => t.replaceAll(' hidden=""', "")]] : []),
]);
const html = withLater.map(([title, [map, over = []], shown]) => [
  title,
  shown(
    renderToStaticMarkup(
      h(
        "div",
        { className: "cod-designer cod-room" },
        h("div", { className: "cod-map" }, h("canvas"), ...map),
        ...over,
      ),
    ),
  ),
]);
await server.close();

// --- How it looks

const SIZES = [
  ["desktop", 1280, 800],
  ["phone", 390, 844],
  ["a phone on its side", 844, 390],
  ["a small window", 660, 900],
];
/** Each of them twice: the second time for who asked their device to move less. */
const SCREENS = SIZES.flatMap(([screen, width, height]) => [
  [screen, width, height, "no-preference"],
  [`${screen}, calm`, width, height, "reduce"],
]);
/** The style of everything on the page, and with `meets` the rules that fit nothing there. Runs in the browser. */
function look() {
  const styleOf = (el, more) => {
    const style = getComputedStyle(el, more);
    // `content` says whether there is anything before or behind it.
    if (more && style.content === "none") return null;
    const own = {};
    for (const key of style) own[key] = style.getPropertyValue(key);
    // A variable is not in that list, and two of these sheets talk to each other with them.
    for (const key of ["--cod-lines", "--cod-note"]) own[key] = style.getPropertyValue(key);
    return own;
  };
  return [...document.querySelectorAll("body *")].map((el) => ({
    of: `${el.tagName.toLowerCase()}${el.getAttribute("class") ? `.${el.getAttribute("class").replaceAll(" ", ".")}` : ""}`,
    styles: [null, "::before", "::after"].map((more) => styleOf(el, more)),
  }));
}
/** Every rule of one sheet that meets something on this page. */
function meets(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const all = (rules) =>
    [...rules].flatMap((r) =>
      r.selectorText !== undefined
        ? [r.selectorText]
        : // What is only for another screen, or for who wants it calm, meets nothing on this one.
          r.cssRules &&
            r.constructor.name !== "CSSKeyframesRule" &&
            !(r instanceof CSSMediaRule && !matchMedia(r.conditionText).matches)
          ? all(r.cssRules)
          : [],
    );
  const plain = (s) => s.replace(/::(before|after)/g, "");
  return all(sheet.cssRules).map((s) => [s, document.querySelector(plain(s)) !== null]);
}

const sides = [sheetsOf(was), sheetsOf(is, values.swap?.split(","))];
const before = new Set(JSON.parse(was("structure.json")).sheets["room/module.ts"]);
const named = values.of?.split(",") ?? [];
const fresh = JSON.parse(is("structure.json")).sheets["room/module.ts"].filter(
  (sheet) => !before.has(sheet) || named.includes(sheet),
);
const unknown = named.filter((sheet) => !fresh.includes(sheet));
if (unknown.length > 0) throw new Error(`There is no such sheet: ${unknown}`);
const browser = await chromium.launch({ args: BROWSER, executablePath: values.chrome });
const wrong = [];
const met = new Map();
let [elements, values_] = [0, 0];
for (const [screen, width, height, reducedMotion] of SCREENS) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.emulateMedia({ reducedMotion });
  for (const [title, body] of html) {
    const looks = [];
    for (const css of sides) {
      // Nothing moves, so nobody looks halfway.
      const still =
        "*, ::before, ::after { transition: none !important; animation-play-state: paused !important; }";
      await page.setContent(
        `<!doctype html><html><head><style>${css}</style><style>${still}</style></head><body>${body}</body></html>`,
      );
      looks.push(await page.evaluate(look));
    }
    for (const sheet of fresh) {
      for (const [rule_, hits] of await page.evaluate(meets, is(`src/${sheet}`))) {
        const key = `${sheet}: ${rule_}`;
        met.set(key, (met.get(key) ?? false) || hits);
      }
    }
    const [old, now] = looks;
    if (old.length !== now.length) throw new Error("The page has other elements");
    for (const [k, { of, styles }] of old.entries()) {
      elements++;
      for (const [n, style] of styles.entries()) {
        const other = now[k].styles[n];
        const keys = new Set([...Object.keys(style ?? {}), ...Object.keys(other ?? {})]);
        for (const key of keys) {
          values_++;
          if (style?.[key] === other?.[key]) continue;
          const part = ["", "::before", "::after"][n];
          wrong.push(
            `${title}, on ${screen}: ${of}${part} ${key}: ${style?.[key]} is now ${other?.[key]}`,
          );
        }
      }
    }
  }
  await page.close();
}
await browser.close();

const never_ = [...met].filter(([, hits]) => !hits).map(([key]) => key);
console.log(
  `New sheets, and those to look at: ${fresh.join(", ") || "none"}. Of their ${met.size} rules ${never_.length} met nothing:`,
);
for (const key of never_) console.log(`  ${key}`);
if (wrong.length > 0) {
  console.log(`NOT THE SAME: ${wrong.length} values.`);
  for (const line of wrong.slice(0, 20)) console.log(`  ${line}`);
  process.exitCode = 1;
} else {
  console.log(
    `The same: ${elements} elements in ${html.length} scenes on ${SCREENS.length} screens, ${values_.toLocaleString("en")} values`,
  );
}
