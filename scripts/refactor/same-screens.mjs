// Whether the screen of a room is still the same, element for element, with every app on the phone. For part F6 of the refactor of Crime or
// Die, that makes an app and a part of that screen one entry in a list.
//
//   node --max-semi-space-size=64 scripts/refactor/same-screens.mjs --base <folder> [names]
//
//   --base   Another checkout, with its own install: how it was. It has to have `draw/testcard.ts`.
//   --tools  As in a test version: with the cheats.
//   names    Only scenes that begin with one of these.
//
// It plays every scene on both sides, one side after the other: see `shared/two-sides.mjs`. Every player has the whole `Board` on a page
// without a browser, with their own player of the scene on it. Every second and a half it looks, each time in the next of nine moments of a
// round: see `MOMENTS`. So a scene gives the town, the jobs, the lists and who is where, and this says what day it is.
//
// Of each look it writes down the whole HTML, and that again with every app open, with every screen behind the settings, with the talk
// about a job, and with the report over it. **A scene knows nothing of days, votes and a chat:** those are made up here, the same on both
// sides. Both maps and what is drawn are left out: `same-marks.mjs` has the maps. So is the feedback form, which needs a server.
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { compares, opens, playsAll } from "./shared/two-sides.mjs";

/** Steps between two looks: there are 60 in a second. */
const EVERY = 90;
const { values, positionals: names } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: "string" },
    tools: { type: "boolean", default: false },
    // For the processes that this one starts: which checkout to play, and which look to print.
    play: { type: "string" },
    show: { type: "string" },
  },
});

/** The time on one page. Nothing waits for a real clock. */
class Clock {
  now = 1000;
  number = 0;
  timers = new Map();
  frames = new Map();
  /** What the page asks of the browser, for as long as this runs. */
  during(does) {
    const own = {
      setInterval: (call, ms) => this.sets(call, ms, ms),
      setTimeout: (call, ms = 0) => this.sets(call, ms, null),
      clearInterval: (n) => this.timers.delete(n),
      clearTimeout: (n) => this.timers.delete(n),
      requestAnimationFrame: (call) => {
        this.frames.set(++this.number, call);
        return this.number;
      },
      cancelAnimationFrame: (n) => this.frames.delete(n),
    };
    const was = Object.fromEntries(Object.keys(own).map((k) => [k, globalThis[k]]));
    const { now } = performance;
    Object.assign(globalThis, own);
    performance.now = () => this.now;
    try {
      return does();
    } finally {
      Object.assign(globalThis, was);
      performance.now = now;
    }
  }
  sets(call, ms, again) {
    this.timers.set(++this.number, { call, at: this.now + Math.max(1, ms), again });
    return this.number;
  }
  /** Time passes, and at the end of it the browser draws one picture. */
  passes(ms) {
    const until = this.now + ms;
    for (;;) {
      const next = [...this.timers]
        .filter(([, t]) => t.at <= until)
        .sort((a, b) => a[1].at - b[1].at);
      if (next.length === 0) break;
      const [n, timer] = next[0];
      this.now = timer.at;
      if (timer.again) timer.at += Math.max(1, timer.again);
      else this.timers.delete(n);
      timer.call();
    }
    this.now = until;
    const all = [...this.frames.values()];
    this.frames.clear();
    for (const call of all) call(this.now);
  }
}

const REPORT = { day: 2, banked: 6000, quota: 5000, line: [0, 900, 6000], heats: [0, 3] };
/** What day it is and how it goes, from one look to the next. `home`: in a safehouse at night. `asks`: they still say where to begin. */
const MOMENTS = [
  { name: "free roam" },
  { name: "the day waits", run: { phase: "day", until: 0 } },
  { name: "by day", run: { phase: "day", banked: 1200 } },
  { name: "enough", run: { phase: "day", banked: 6000, yes: [1] } },
  { name: "in the safehouse", run: { phase: "night", until: 0, yes: [1] }, home: true },
  { name: "the report", run: { phase: "night", until: 0, yes: [0] }, home: null },
  { name: "the vote", run: { phase: "wait", until: 0, picks: 1 } },
  { name: "free roam, where to begin", asks: true },
  { name: "over", run: { phase: "over" } },
];

async function plays(root) {
  // The game reads it when its files load. The processes of both sides get it from the one that starts them.
  const isTest = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";
  const { window, load, act, createElement, createRoot, close } = await opens(root);
  window.matchMedia = (media) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.matchMedia = window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const { Card, canvasOn, plainCanvas } = await load("draw/testcard.ts");
  const card = canvasOn(new Card(), 640, 360);
  const flat = plainCanvas();
  /** Only the view of the game asks for a flat canvas that has to work: for its small pictures. */
  let paints = true;
  window.HTMLCanvasElement.prototype.getContext = (kind) =>
    kind === "webgl2" ? card.getContext("webgl2") : paints ? flat.getContext("2d") : null;
  globalThis.Worker = class {
    postMessage() {
      this.onmessage?.({ data: { level: { city: null }, ms: 1 } });
    }
    terminate() {}
  };
  const { mixer } = await load("sound/mixer.ts");
  mixer.play = () => {};
  const { Board } = await load("room/Board.tsx");
  const { RoomPage } = await load("room/page.ts");
  const { newRun, noTally } = await load("room/run.ts");
  const { NEUTRAL } = await load("room/wire.ts");
  const { toQuery } = await load("map/link.ts");
  const { defaults } = await load("map/settings.ts");
  const { Sky } = await load("draw/weather.ts");
  // Apps that only load when somebody opens them. They are here already, so they do not come at another moment on one of the sides.
  await load("room/stats.tsx");
  if (isTest) await load("designer/cheats.tsx");

  /** Whose board is drawn now. */
  let now = null;
  const { prototype } = RoomPage;
  prototype.open = function () {
    now.page = this;
  };
  prototype.hear = function () {
    this.world = now.world;
    this.drawn = now.time;
  };
  prototype.draw = () => {};
  prototype.controls = () => NEUTRAL;
  prototype.dispose = function () {
    this.world = null;
  };
  prototype.asksStats = () => {};
  prototype.mate = (id) => now.friends.find((f) => f.id === id) ?? null;
  for (const [name, get] of Object.entries({
    code: () => "scene",
    home: () => now.moment.home ?? null,
    choosing: () => now.moment.asks === true,
  })) {
    Object.defineProperty(prototype, name, { get, configurable: true });
  }

  /** The screen of one player, for as long as the scene plays. */
  function screenOf(world, id) {
    const clock = new Clock();
    const box = window.document.body.appendChild(window.document.createElement("div"));
    const tree = createRoot(box);
    const view = {
      ...{ play: world, flow: world.flow, city: world.flow.city, sky: new Sky(), others: [] },
      ...{
        covered: { right: 0, bottom: 0 },
        clock: 0,
        canvas: { clientWidth: 640, clientHeight: 360 },
      },
      ...{ look: {}, camera: { x: 0, y: 0, height: 45 }, wish: null, flashes: true, detail: {} },
      ...{
        nextStops: () => [],
        toScreen: () => [0, 0],
        zoomBy() {},
        stopPlay() {},
        stepAt: (t) => t,
      },
    };
    const own = { world, page: null, moment: MOMENTS[0], time: 0, friends: [] };
    let turn = 0;
    const html = () => box.innerHTML.replace(/_r_\w+_|:r\w+:/g, "id");
    const all = (where) => [...box.querySelectorAll(where)];
    const click = (el) => {
      act(() => el?.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1 })));
      act(() => clock.passes(130));
    };
    const propsOf = (room) => {
      const { live, pages } = room;
      const seats = pages.map((p) => p.id);
      const { jobs } = live.town.systems;
      const { run: day } = own.moment;
      const rules = { difficulty: "normal", growth: "step", minutes: 10 };
      const rows = seats.map((who, i) => ({
        ...noTally(),
        id: who,
        name: `N${i}`,
        earned: 100 * i,
      }));
      const run = day && {
        ...newRun(rules, live.time, seats.length),
        ...{ day: 3, since: live.time - 90, until: live.time + 300, quota: 5000, wallet: 4000 },
        ...{ ...day, report: { ...REPORT, rows }, sums: rows },
        yes: (day.yes ?? []).flatMap((i) => (seats[i] ? [seats[i]] : [])),
        picks: day.picks === undefined ? {} : { [seats[0]]: day.picks },
      };
      const until = jobs.now ? live.time + jobs.now.until - live.town.now : 0;
      const head = {
        ...{ map: toQuery(defaults()), code: "scene", start: 0, since: 0, home: null, later: 0 },
        ...{ sky: null, friendly: turn % 4 !== 3, wait: 5, police: live.police, ammo: "normal" },
        ...{ breaks: "normal", dice: turn % 5 === 4 ? { nr: turn % 2 ? 1 : 4 } : null },
        ...{ run: run ?? null, garage: live.town.garage },
        // On a base from before part X31 they were a field of the town.
        wanted: (live.town.systems.dealers ?? live.town.dealers).wanted,
        jobs: {
          now: jobs.now && { ...jobs.now, until },
          done: [...jobs.done],
          won: jobs.won,
          rests: null,
        },
        hits: { [id]: { nr: 1, hits: world.town.hits ?? [] } },
        players: Object.fromEntries(
          seats.map((who, i) => [
            who,
            { name: `N${i}`, top: null, hair: null, legs: null, money: 0 },
          ]),
        ),
      };
      const messages = [{ id: "m1", from: seats[1] ?? "x", at: 5 }];
      own.friends = (world.friends ?? []).map((f) => ({ colour: [10, 20, 30], ...f }));
      view.others = own.friends;
      return {
        handle: {
          act: async () => ({ ok: true }),
          ...{
            setControls() {},
            frame: () => ({ game: { game: head }, events: [], near: [], now: 0 }),
          },
        },
        view: { game: { game: head, seats } },
        ...{ me: id, isOwner: id === seats[0], phase: "playing", config: {}, serverNow: () => 0 },
        ...{ areaCache: null, areaVersion: 0, backToLobby: async () => {}, leave: async () => {} },
        players: seats.map((who) => ({ id: who, connected: !room.away.has(who) })),
        ...(turn % 3 !== 2 && {
          chat: {
            inline: () => createElement("p", null, "All that was said"),
            messages: { subscribe: () => () => {}, getSnapshot: () => messages },
          },
        }),
      };
    };
    const draws = (room) => {
      paints = own.page === null;
      own.time = room.live.time;
      act(() => tree.render(createElement(Board, propsOf(room))));
      paints = false;
      // The page has another view than that of a browser from the start.
      if (own.page) Object.assign(own.page, { view });
      act(() => clock.passes(16));
      act(() => clock.passes(450));
    };
    /** What opens a screen behind the app that is open: in the settings, and in the cheats. */
    const behind = () => [
      ...all(".cod-app-next"),
      ...all("[data-app=cheats] button").filter((b) => /teleport|sound/i.test(b.textContent)),
    ];
    const look = (room) => {
      own.moment = MOMENTS[turn % MOMENTS.length];
      draws(room);
      const picture = { moment: own.moment.name, screen: html(), apps: {}, more: {} };
      const phone = box.querySelector(".cod-clock");
      if (phone) {
        // Every other time they pointed at a spot, so the map has its buttons for that.
        const { x, y } = world.hero;
        act(() => world.mark?.(turn % 2 ? { name: "A spot", x: x + 300, y } : null));
        click(phone);
        picture.phone = html();
        for (let n = 0; n < all(".cod-apps button").length; n++) {
          const tile = all(".cod-apps button")[n];
          const name = `${n} ${tile.textContent}`;
          click(tile);
          picture.apps[name] = html();
          for (let k = 0; k < behind().length; k++) {
            click(behind()[k]);
            picture.more[`${name} ${k}`] = html();
            click(box.querySelector(".cod-phone-bar button"));
          }
          click(box.querySelector(".cod-phone-bar button"));
        }
        click(box.querySelector(".cod-phone-x"));
      }
      // Somebody with a job, or the table with all of them. And the report, that they can read by day.
      const givers = room.live.town.systems.jobs.givers;
      const at = turn % 2 ? "board" : (givers[turn % Math.max(1, givers.length)]?.id ?? "board");
      act(() => world.talk?.(at));
      picture.talk = html();
      click(box.querySelector(".cod-talk-back"));
      act(() => world.report?.());
      picture.report = html();
      click(all(".cod-night footer button").find((b) => b.textContent === "Back"));
      picture.after = html();
      turn++;
      return picture;
    };
    const mine = (does) =>
      clock.during(() => {
        now = own;
        return does();
      });
    return {
      look: (room) => mine(() => look(room)),
      closes: () => mine(() => act(() => tree.unmount())),
    };
  }

  const screens = new Map();
  await playsAll({
    ...{ load, names, every: EVERY, show: values.show },
    sees({ id, world }, room) {
      // The board listens to these two, and so do some scenes. Each has its own for as long as it is its turn.
      const ears = () => ({ talk: world.talk, report: world.report });
      const theirs = ears();
      if (!screens.has(world)) screens.set(world, { ...screenOf(world, id), ears: null });
      const own = screens.get(world);
      Object.assign(world, own.ears);
      const picture = own.look(room);
      own.ears = ears();
      Object.assign(world, theirs);
      return picture;
    },
    counts: ({ apps, more }) => ({
      ...{ looks: 1, apps: Object.keys(apps).length, more: Object.keys(more).length },
    }),
    ends() {
      for (const own of screens.values()) own.closes();
      screens.clear();
      window.localStorage.clear();
    },
  });
  await close();
}

if (values.play) await plays(values.play);
else {
  if (values.tools) process.env.NEXT_PUBLIC_TEST_TOOLS = "1";
  compares({
    ...{ program: fileURLToPath(import.meta.url), base: values.base, names },
    tells: ({ looks, apps, more }, scenes) =>
      `The same: ${looks} looks in ${scenes} scenes, with ${apps} apps and ${more} screens behind the settings`,
  });
}
