// @vitest-environment jsdom
/**
 * What is on the screen while somebody plays, in fixed states: every element with its class and its text, in its order. And what
 * every key does. No layout and no colours: that takes a real browser.
 *
 * It is drawn as in the game: the whole of `Play`, on a real city. A state is put on top of that by hand, because this is about
 * what the screen makes of it. When a change is meant, store it again as `map/testpins.ts` says:
 * `PINS=write npx vitest run src/designer/hud.test.tsx`.
 */
import { pathToFileURL } from "node:url";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { Studio } from "../draw/testview";
import { friend } from "../draw/testworlds";
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { ARMS, numberOfArm } from "../people/arms";
import type { DayNow } from "../play/daynow";
import { Coach } from "../play/hints";
import { USUAL } from "../play/keys";
import { ALL_OUT, ARMY, noLaw } from "../play/law";
import { newLife } from "../play/lives";
import type { Loose } from "../play/loose";
import { PLAIN, testSpot } from "../play/testspot";
import type { World } from "../play/world";
import { shopKind } from "../shops/kinds";
import { Play } from "./play";
import { outline, partsOf } from "./testscreen";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });
// Not `new URL` as elsewhere: for a test with a page Vite makes that an address on a server.
const holds = pinsIn(pathToFileURL(`${import.meta.dirname}/hud.json`) as never);
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** Milliseconds after which the screen looks at the world again, and a bit. */
const BEAT = 130;
let studio: Studio;
let place: HTMLElement;
let root: Root;
/** They play with their fingers. */
let fingers = false;
let day: DayNow | null = null;
let me: World;

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  vi.stubGlobal("matchMedia", (query: string) => ({
    ...{ matches: fingers && query.includes("coarse"), media: query },
    ...{ addEventListener() {}, removeEventListener() {} },
  }));
  // Nothing is heard, and nobody has a controller.
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  localStorage.clear();
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN }));
  // The minimap stays empty: drawing it takes longer than all the rest.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  for (const own of [false, true]) {
    shows(() => {}, { fingers: own });
    usual.set(own, partsOf(place));
    gone();
  }
});
afterAll(() => {
  studio.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const beat = () =>
  act(() => {
    studio.now += BEAT / 1000;
    vi.advanceTimersByTime(BEAT);
  });
const car = (name = "merrow", more: Partial<Loose> = {}): Loose => {
  const { x, y } = me.hero;
  const own = me.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, 0);
  return Object.assign(own, { driven: false }, more);
};
/** Says what the player is or sees, whatever the game would work out. */
const is = (all: Partial<Record<keyof World, unknown>>) => {
  for (const [name, value] of Object.entries(all))
    studio.pretend(me, name as "score", value as never);
};
const law = (more: object) => is({ law: { ...noLaw(), ...more } });
const vitals = (more: object) =>
  is({ vitals: Object.assign(Object.create(Object.getPrototypeOf(me.vitals)), me.vitals, more) });

interface Also {
  fingers?: boolean;
  day?: DayNow;
  /** So many new messages on the phone. */
  news?: number;
}
/** Somebody new on the same spot, in this state, with the screen of that. */
function shows(state: () => void, also: Also = {}) {
  const { x, y } = testSpot(studio.view.city as NonNullable<Studio["view"]["city"]>);
  me = studio.play(x, y).me;
  // The clock belongs to the city, and all of them play in the same one.
  [me.flow.hour, studio.view.sky.hour] = [14, 14];
  [fingers, day] = [also.fingers === true, also.day ?? null];
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
  const chat = { id: "chat", name: "Chat", colour: "#fff", icon: <g />, act: () => {} };
  const apps = also.news ? [{ ...chat, news: also.news }] : [];
  const [begin, today] = [() => me, () => day];
  draw = () => act(() => root.render(<Play {...{ apps, begin, day: today, view: studio.view }} />));
  draw();
  beat();
  state();
  beat();
}
/** Draws the same screen once more. */
let draw = () => {};
const gone = () => {
  act(() => root.unmount());
  place.remove();
};
/** What is on the screen of somebody on foot to whom nothing happens, with keys and with fingers. */
const usual = new Map<boolean, ReadonlySet<string>>();

/** They sit in the cab of a crane. */
const works = () => {
  const crane = me.flow.works.machines.find((m) => m.what === "crane");
  if (!crane) throw new Error("no crane");
  me.machines.start(crane);
};
/** They are in a tram. */
const rides = () => {
  const { travels } = me;
  if (!travels) throw new Error("no trams");
  studio.pretend(travels, "now", { kind: "ride", id: "x", title: "T1 to Gull End" } as never);
  studio.pretend(travels, "choices", () => []);
  const stops = ["Quince Plaza", "Gull End", "Quince Plaza"];
  studio.pretend(studio.view, "nextStops", (() =>
    stops.map((name, k) => ({ name, seconds: 0.5 + k * 45 }))) as never);
};
const DAY: DayNow = { day: 3, left: 95, banked: 1200, quota: 5000 };
const PLACE = { name: "The Usual", slogan: "As always" };
/** Each state once: with a keyboard, unless it says something else. */
const STATES: Record<string, readonly [state: () => void, also?: Also]> = {
  "on foot": [() => {}],
  "on foot, with fingers": [() => {}, { fingers: true }],
  "a day with a quota": [
    () => is({ score: 123_456, loaded: true, combo: { times: 4, part: 0.4 } }),
    { day: DAY },
  ],
  "a day that waits, and enough in the bank": [
    () => {},
    { day: { ...DAY, waits: true, banked: 9000 } },
  ],
  "at the wheel": [
    () => {
      me.hero.car = car("merrow", { damage: 40, vx: 20, flat: true });
      is({ nitro: { full: 0.5 }, wish: 1250, belted: true });
    },
  ],
  "at the wheel at night, with fingers": [
    () => {
      me.hero.car = car("merrow");
      me.flow.hour = 23;
      studio.view.sky.hour = 23;
    },
    { fingers: true },
  ],
  "along with somebody": [
    () => {
      me.hero.rides = car("zizzer");
      is({ helmet: true });
    },
    { fingers: true },
  ],
  "on its roof": [
    () => {
      const own = car("merrow");
      giveHeft(own, [0, 1, 0, 0]);
      me.hero.car = own;
    },
  ],
  "in a boat": [
    () => {
      me.hero.car = car("bobber", { h: -1.1 });
    },
    { fingers: true },
  ],
  "in a car that sinks": [
    () => {
      me.hero.car = car("merrow");
      is({ sinking: { left: 0.4, under: false } });
      law({ heat: 2, seen: true });
    },
    { fingers: true },
  ],
  drowning: [
    () => {
      me.hero.car = car("merrow");
      is({ sinking: { left: 0.2, under: true } });
    },
  ],
  "in a tank": [
    () => {
      me.hero.car = car("army-tank");
      me.fight.wear(ARMS.map(() => 9));
      me.fight.armed = ARMS.findIndex((a) => a.mounted);
    },
  ],
  "in a crane": [() => works()],
  "in a crane, with fingers": [() => works(), { fingers: true }],
  "with a rifle": [
    () => {
      me.fight.wear(ARMS.map((_, n) => n * 3));
      Object.assign(me.fight, { armed: numberOfArm("rifle"), clicks: 2 });
    },
  ],
  "with a rifle, with fingers": [
    () => {
      me.fight.wear(ARMS.map((_, n) => n * 3));
      me.fight.armed = numberOfArm("rifle");
    },
    { fingers: true },
  ],
  wanted: [
    () => {
      const { x, y } = me.hero;
      law({ heat: 3, hides: 0.4, circle: { x, y, r: 60 }, known: 40, looks: 80 });
    },
  ],
  "in sight": [() => law({ heat: 1, seen: true, looks: 80 })],
  "every light on": [() => law({ heat: ALL_OUT, seen: true })],
  "the army": [() => law({ heat: ARMY, seen: true })],
  "an officer has them": [() => law({ heat: 2, seen: true, grip: 0.5 })],
  "an officer at the door": [
    () => {
      me.hero.car = car("merrow");
      law({ heat: 2, seen: true, grip: 0.5 });
    },
  ],
  "somebody calls": [() => law({ caller: { x: me.hero.x + 500, y: me.hero.y, left: 3 } })],
  "guards of a hospital": [() => is({ security: { news: { what: "calls", at: me.now } } })],
  "a closed bridge": [
    () => {
      law({ heat: 4, seen: true });
      me.town.systems.desk.closed.push({ x: 0, y: 0, dx: 1, dy: 0, half: 9 });
    },
  ],
  "lost them": [
    () => {
      law({ heat: 2 });
      beat();
      law({ heat: 0 });
    },
  ],
  "a ship that burns": [
    () =>
      studio.pretend(me.town.systems.ships.spills, "danger", () => ({ left: 0.6, aboard: true })),
  ],
  "in the back of their car": [() => law({ heat: 2, cuffs: true })],
  arrested: [
    () => {
      is({ arrested: true });
      vitals({ condition: "gone", left: 4, health: 60 });
    },
  ],
  down: [
    () => {
      const { x, y } = me.hero;
      is({ friends: [{ ...friend(1, x + 1, y), state: "help" }] });
      vitals({ condition: "down", left: 12.4, health: 0 });
    },
  ],
  "the bill": [
    () => {
      const life = { ...newLife(), people: 12, police: 3, army: 1, bullets: 456, damage: 7890 };
      is({ bill: { ...life, seconds: 754, how: "other" }, lost: 450 });
      vitals({ condition: "gone", left: 1, health: 0 });
    },
  ],
  "awake in a bed": [
    () =>
      is({
        ...{ inBed: { shop: { unit: { title: PLACE } }, bed: {}, t: 0, mends: null } },
        ...{ gown: "gown", lost: 90, woke: 1 },
      }),
  ],
  "patched up": [
    () => is({ inBed: { shop: { unit: { title: PLACE } }, bed: {}, t: 2, mends: 30 } }),
  ],
  "in a gown": [() => is({ gown: "gown", woke: 1 })],
  "beside a friend who is down": [
    () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
  ],
  "beside a friend, with fingers": [
    () => is({ patient: () => ({ name: "Ann" }), tending: { id: "p1", t: 1 }, aids: 4 }),
    { fingers: true },
  ],
  "work for a job": [
    () => is({ job: { work: "open the van", part: 0.3, can: "work", marks: [], raids: [] } }),
  ],
  "a hold-up": [() => is({ holdup: { till: { title: PLACE }, much: 200, part: 0.5 } })],
  "a room of a hotel": [() => is({ breaking: { lock: { number: 212 }, what: "lock", part: 0.7 } })],
  "a shop they came into": [
    () =>
      is({
        whereabouts: () => ({ shop: { ...PLACE, sort: "Burgers" }, area: null }),
      }),
  ],
  "a door that stays shut": [() => is({ unwanted: "night" })],
  "no teller takes it": [() => is({ unwanted: "wary" })],
  "they stare": [() => is({ watched: { nerves: 2, blind: false, card: 12, told: false } })],
  "thrown out": [() => is({ evicted: true })],
  "something found": [
    () => is({ found: { what: "smg", times: 1 }, haul: { text: "A watch and $40", times: 1 } }),
  ],
  "at a table": [
    () =>
      is({
        seat: { shop: {}, place: {}, stool: 0, t: 0, idle: 0 },
        place: () => PLACE,
        table: null,
      }),
  ],
  "at a till": [
    () =>
      is({
        score: 500,
        offer: () => ({ shop: PLACE.name, slogan: "", goods: shopKind("guns").goods }),
      }),
  ],
  "which colour": [
    () => is({ fitting: { name: "T-shirt", price: 40, worn: "top", now: 2, own: [10, 20, 30] } }),
  ],
  "money of the team": [() => is({ team: 4321 })],
  "in a tram": [() => rides()],
  "at a stop": [
    () =>
      is({
        board: () => ({
          name: "Quince Plaza",
          list: [
            { title: "T1", towards: "Gull End", colour: [200, 90, 40], in: 20, via: ["Mint Row"] },
            { title: "T2", towards: "Vesper", colour: [20, 90, 200], in: 200, via: [] },
          ],
        }),
      }),
  ],
  "at the end of a line": [() => is({ board: () => ({ name: "Vesper", list: [], ends: true }) })],
  "at a stop where nothing comes": [
    () => is({ board: () => ({ name: "Mint Row", list: [], ends: false }) }),
  ],
  "before a fence": [() => is({ canClimb: () => true }), { fingers: true }],
  "a special thing": [
    () => {
      me.hero.car = car("merrow");
      is({ special: () => "Water" });
    },
  ],
  "a special thing at night, with fingers": [
    () => {
      me.hero.car = car("bobber", { h: -1.1 });
      me.flow.hour = 23;
      is({ special: () => "Water", gown: "gown" });
    },
    { fingers: true },
  ],
  "a bag and a car to take, at an edge": [
    () => {
      const { x, y } = me.hero;
      car("merrow");
      me.score = 300;
      me.town.systems.finds.drop("cash", { x, y, h: 0 }, { much: 50 });
      is({ canClimb: () => true, canLeap: () => true });
    },
  ],
  "somebody new, who was hit": [
    () => {
      studio.pretend(Coach.prototype, "look", () => "steal");
      me.hero.car = car("merrow");
      vitals({ health: 20, blows: 3 });
    },
  ],
  "on the way to a place, with news on the phone": [
    () => {
      const { x, y } = me.hero;
      law({ heat: 2, seen: true });
      act(() => me.lead?.({ name: "The bank", x: x + 200, y }));
    },
    { news: 12 },
  ],
  "behind the dealer": [() => is({ watched: { nerves: 0, blind: false, card: -1, told: false } })],
  // Never in the game. It says in which order all those parts stand.
  "everything at once": [
    () => {
      is({
        ...{ inBed: { shop: { unit: { title: PLACE } }, bed: {}, t: 0, mends: null } },
        ...{ patient: () => ({ name: "Ann" }), aids: 4, gown: "gown", woke: 1, unwanted: "shut" },
        ...{ sinking: { left: 0.4, under: false }, special: () => "Water" },
        ...{ found: { what: "smg", times: 1 }, haul: { text: "A watch", times: 1 }, table: null },
        ...{ seat: { shop: {}, place: {}, stool: 0, t: 0, idle: 0 }, place: () => PLACE },
        fitting: { name: "T-shirt", price: 40, worn: "top", now: 2, own: [10, 20, 30] },
        board: () => ({ name: "Vesper", list: [], ends: true }),
      });
      law({ heat: 2, seen: true, cuffs: true });
      vitals({ condition: "down", left: 9, health: 0 });
      rides();
      act(() => place.querySelector<HTMLElement>(".cod-clock")?.click());
    },
    { news: 1 },
  ],
  "thrown out, with all that is for sale": [
    () => {
      is({
        ...{ evicted: true, found: { what: "cash", times: 1 }, score: 500 },
        offer: () => ({ shop: PLACE.name, slogan: "", goods: shopKind("burger").goods }),
      });
      rides();
    },
  ],
};

describe("the screen", () => {
  test.each(Object.keys(STATES))("%s", (name) => {
    const [state, also] = STATES[name] as (typeof STATES)[string];
    shows(state, also);
    const [play] = place.children;
    try {
      // The first two are written out, and all others say what is different.
      const others = name.startsWith("on foot") ? undefined : usual.get(fingers);
      holds(name, play ? outline(play, 0, others) : []);
    } finally {
      gone();
    }
  });

  test("the phone, with its apps", () => {
    shows(() => {});
    act(() => place.querySelector<HTMLElement>(".cod-clock")?.click());
    beat();
    const phone = place.querySelector(".cod-phone-back");
    holds("the phone", phone ? outline(phone) : []);
    gone();
  });
});

describe("the keys", () => {
  /** Everything of a player that a key can begin. Nothing of it happens: it only says that somebody asked. */
  const ASKS = (
    "climbOver getOutOfBed use giveUp discharge takeWheel drop deposit enters sell overTheSide handles putDown rob wear " +
    "dims moors leave buy wears putsBack getUpFromTable"
  ).split(" ");
  const press = (type: "keydown" | "keyup", code: string) =>
    act(() => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, cancelable: true })));

  test.each([false, true])("what each does, in a car: %s", (drives) => {
    shows(() => {
      if (drives) me.hero.car = car("merrow");
      me.fight.wear(ARMS.map(() => 9));
      beat();
    });
    const asked: string[] = [];
    for (const name of ASKS) {
      expect(name in me, name).toBe(true);
      const says = () => {
        asked.push(name);
        return false;
      };
      is({ [name]: says });
    }
    for (const name of ["take", "swap"] as const) {
      studio.pretend(me.fight, name, ((n: number) => asked.push(`${name} ${n}`)) as never);
    }
    studio.pretend(studio.view, "zoomBy", (times) => void asked.push(`zoom ${times.toFixed(2)}`));
    const still = studio.view.wish();
    const all = [...Object.values(USUAL).flat(), "Digit1", "Digit0", "Escape", "KeyÜ"];
    const lines = all.flatMap((code) => {
      if (code === null) return [];
      asked.length = 0;
      press("keydown", code);
      // Steering goes softly, so a few steps.
      for (let k = 0; k < 20; k++) studio.view.wish();
      const now = studio.view.wish();
      const wants = Object.entries(now)
        .filter(([k, v]) => !Object.is(v, still[k as keyof typeof still]))
        .map(([k, v]) => `${k}=${typeof v === "number" ? Number(v.toFixed(2)) : v}`);
      const phone = place.querySelector(".cod-phone")?.getAttribute("aria-label");
      press("keyup", code);
      for (let k = 0; k < 20; k++) studio.view.wish();
      const line = [...asked, ...wants, ...(phone ? [`phone: ${phone}`] : [])].join(", ");
      act(() => place.querySelector<HTMLElement>(".cod-phone-away")?.click());
      return [`${code}: ${line || "nothing"}`];
    });
    holds(drives ? "the keys in a car" : "the keys on foot", lines);
    gone();
  });
});
