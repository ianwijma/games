// @vitest-environment jsdom
/**
 * The panel of who sits down in a casino or an arcade: which game is in it, what stands above and below that, and the coins that fly over it
 * when they win. Every table here is a real one that somebody just sat down at, and one field of it is another now and then. How a game itself
 * looks, only a real browser says: see `scenes/pictures/`.
 */
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BET, DEAL, SEEN, STAND } from "../casino/blackjack";
import type { GameDef } from "../casino/gamedef";
import { GAMES, type GameName } from "../casino/games";
import { takingsOf } from "../casino/moments";
import { entryOf, IN, STAY } from "../casino/poker";
import { PRIZES } from "../casino/prizes";
import type { TableView } from "../casino/table";
import { type HouseName, PaperHouse } from "../features/casino/testcasino";
import type { ThingName } from "../shops/kind";
import { mixer } from "../sound/mixer";
import { Tables } from "../sound/tables";
import { Baccarat } from "./baccarat/Baccarat";
import { Blackjack } from "./blackjack/Blackjack";
import { Bonk } from "./bonk/Bonk";
import { Brakes } from "./brakes/Brakes";
import { Cans } from "./cans/Cans";
import { Casino } from "./casino";
import type { CasinoProps } from "./casinoparts";
import { Claw } from "./claw/Claw";
import { buttonFor } from "./controller";
import { Crooks } from "./crooks/Crooks";
import { Dice } from "./dice/Dice";
import { Liar } from "./dome/Liar";
import { Open } from "./dome/Open";
import { Streak } from "./dome/Streak";
import { listenPad } from "./pads";
import { Poker } from "./poker/Poker";
import { Pusher } from "./pusher/Pusher";
import { Roulette } from "./roulette/Roulette";
import { Slots } from "./slots/Slots";
import { outline } from "./testscreen";
import { Colours } from "./wheel/Colours";
import { Stay } from "./wheel/Stay";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

interface Seats {
  /** In which house, at what, and the panel that they get. One for each way to play it. */
  at: readonly (readonly [HouseName, ThingName, panel: unknown])[];
  /** The coins are those of the panel round it. Without this the game shows it itself, in its own time. */
  coins?: true;
}
/** All that somebody can sit down at. The compiler names a game that is not in here. */
const SEATS: { readonly [G in GameName]: Seats } = {
  slots: { at: [["casino", "bandit", Slots]] },
  blackjack: { at: [["casino", "blackjack", Blackjack]] },
  poker: { at: [["casino", "poker", Poker]] },
  roulette: { at: [["casino", "roulette", Roulette]] },
  craps: {
    at: [
      ["backroom", "craps", Dice],
      ["casino", "craps", Dice],
    ],
  },
  baccarat: { at: [["casino", "baccarat", Baccarat]] },
  dice: {
    at: [
      ["backroom", "sicbo", Liar],
      ["slothall", "sicbo", Streak],
      ["casino", "sicbo", Open],
    ],
  },
  moneywheel: {
    at: [
      ["slothall", "moneywheel", Colours],
      ["casino", "moneywheel", Stay],
    ],
  },
  claw: { at: [["arcade", "claw", Claw]], coins: true },
  pusher: {
    at: [
      ["arcade", "pusher", Pusher],
      ["casino", "pusher", Pusher],
    ],
    coins: true,
  },
  cans: { at: [["arcade", "lightgun", Cans]], coins: true },
  brakes: { at: [["arcade", "racer", Brakes]], coins: true },
  race: { at: [["casino", "derby", Crooks]], coins: true },
  bonk: { at: [["arcade", "hammer", Bonk]], coins: true },
};
const ALL = (Object.keys(SEATS) as GameName[]).flatMap((game) =>
  SEATS[game].at.map((own) => [game, ...own] as const),
);

function tableOf(game: GameName, house: HouseName, thing: ThingName): TableView {
  const hall = new PaperHouse(house, [thing]);
  const ann = hall.comes("ann");
  hall.sits(ann, hall.placeOf(game));
  return hall.view(ann);
}
const seatAt = (game: GameName): TableView => {
  const [own] = SEATS[game].at;
  if (!own) throw new Error(`Nobody can sit down for ${game}`);
  return tableOf(game, own[0], own[1]);
};

let place: HTMLElement;
let root: Root;
/** Two dimensions only: every other kind of picture is not there in here. */
let paper: { fillRect: (...at: number[]) => void } | null;
let frames: FrameRequestCallback[];
let calm: boolean;
const covers = vi.fn();
const leave = vi.fn();
const PROPS = {
  ...{ cash: 5000, name: "The Usual", keys: true, bet: () => true, throwDice: () => {} },
  ...{ leave, mates: [], covers, handle: { current: null } },
} satisfies Omit<CasinoProps, "table">;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({
    toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "performance"],
  });
  [paper, frames, calm] = [null, [], false];
  vi.stubGlobal("matchMedia", (query: string) => ({
    ...{ matches: calm && query.includes("reduced-motion"), media: query },
    ...{ addEventListener() {}, removeEventListener() {} },
  }));
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => frames.push(call));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => void delete frames[id - 1]);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) =>
    kind === "2d" ? paper : null) as never);
  // Pictures never come here. The coin pusher waits for some of its prizes.
  Object.assign(HTMLImageElement.prototype, { decode: () => Promise.reject(new Error("none")) });
  // Without a graphics card the machines say that they need a newer browser. Their buttons are there.
  vi.spyOn(console, "error").mockImplementation(() => {});
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
  covers.mockReset();
  leave.mockReset();
  Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

const shows = (table: TableView | null, more: Partial<CasinoProps> = {}) =>
  act(() => root.render(<Casino {...PROPS} {...more} table={table} />));
const panel = () => place.querySelector(".cod-casino") as HTMLElement;
/** What is in the panel, one thing for each: its tag, and its first class. */
const inside = () =>
  [...panel().children].map((e) => [e.tagName.toLowerCase(), ...e.classList].slice(0, 2).join("."));
const text = (where: string) => panel().querySelector(where)?.textContent;
/** The light round what a hint is about has a name that React makes out of where it stands, so that is another one in the panel. */
const linesOf = (el: Element, deep = 0) =>
  outline(el, deep).map((l) => (l.includes("svg.point-spot") ? l.replace(/ #\w+$/, "") : l));

describe("which game is in it", () => {
  test.each(ALL)("%s in a %s, at the %s", (game, house, thing, Panel) => {
    const table = tableOf(game, house, thing);
    expect(table.game).toBe(game);
    const Own = Panel as ComponentType<CasinoProps>;
    act(() => root.render(<Own {...PROPS} table={table} />));
    const alone = linesOf(place).slice(1);
    expect(alone.length).toBeGreaterThan(3);
    act(() => root.render(null));
    shows(table);
    const header = game === "slots" ? [] : ["header"];
    const party = SEATS[game].coins ? ["div.cod-party"] : [];
    const all = inside();
    expect([all.slice(0, header.length), all.slice(-1 - party.length)]).toEqual([
      header,
      [...party, "footer"],
    ]);
    const own = [...panel().children].slice(header.length, all.length - 1 - party.length);
    expect(own.flatMap((e) => linesOf(e, 1))).toEqual(alone);
  });
  test("no two of them look the same in here, or the test above says nothing", () => {
    const looks = new Map<string, unknown>();
    for (const [game, house, thing, Panel] of ALL) {
      shows(tableOf(game, house, thing));
      const look = linesOf(panel()).join("\n");
      // Only one that is drawn by the same panel may look like it.
      expect(looks.get(look) ?? Panel, `${game} in a ${house}`).toBe(Panel);
      looks.set(look, Panel);
    }
    expect(new Set(looks.values()).size).toBe(17);
  });
  test("until the owner's device says how it stands there is a word, and nobody has a sum", () => {
    shows(null);
    expect(outline(panel()).slice(1)).toEqual([
      "  header",
      '    h2 "The Usual"',
      '  p[role=status] "One moment"',
      "  div.cod-party",
      "    canvas",
      "  footer",
      "    button",
      '      kbd "E"',
      '      " Stand up"',
    ]);
  });
});

describe("above and below the game", () => {
  test("the name of the house, and of a pusher with chips what is in the pot", () => {
    const chips = tableOf("pusher", "casino", "pusher") as Extract<TableView, { game: "pusher" }>;
    expect(chips.machine).toBe("chips");
    shows({ ...chips, pot: 1234 });
    expect(text("header")).toBe("The UsualJackpot $1,234");
    const coins = tableOf("pusher", "arcade", "pusher") as typeof chips;
    expect(coins.machine).not.toBe("chips");
    shows({ ...coins, pot: 1234 });
    expect(text("header")).toBe("The Usual");
  });
  test("what they won or lost here so far", () => {
    const sums = [250, -40, 0].map((sum) => {
      shows({ ...seatAt("bonk"), sum });
      const p = panel().querySelector("footer p") as HTMLElement;
      return [p.textContent, p.dataset.won, p.dataset.lost];
    });
    expect(sums).toEqual([
      ["Here so far +$250", "true", undefined],
      ["Here so far -$40", undefined, "true"],
      ["Here so far $0", undefined, undefined],
    ]);
  });
  test("the way out, with its key only for who plays with keys", () => {
    shows(seatAt("bonk"));
    const out = panel().querySelector("footer button") as HTMLButtonElement;
    const withKeys = out.textContent;
    expect(withKeys).toMatch(/^.+ Stand up$/);
    act(() => out.click());
    expect(leave).toHaveBeenCalledTimes(1);
    shows(seatAt("bonk"), { keys: false });
    expect(text("footer button")).toBe(" Stand up");
  });
  test("and on a controller it is the button for getting up, also for who has no keys", () => {
    const buttons = Array.from({ length: 17 }, () => ({
      pressed: false,
      touched: false,
      value: 0,
    }));
    const pad = { id: "Xbox", mapping: "standard", connected: true, axes: [0, 0, 0, 0], buttons };
    Object.assign(navigator, { getGamepads: () => [pad] });
    const ends = listenPad(() => false);
    try {
      shows(null, { keys: false });
      expect(text("footer button")).toBe(" Stand up");
      buttons[10] = { pressed: true, touched: true, value: 1 };
      const now = frames;
      frames = [];
      act(() => {
        for (const call of now) call?.(0);
      });
      const key = panel().querySelector("footer button kbd") as HTMLElement;
      expect(key.dataset.pad).toBe(buttonFor("leave"));
      expect(buttonFor("leave")).not.toBe(buttonFor("use"));
    } finally {
      act(ends);
      Reflect.deleteProperty(navigator, "getGamepads");
    }
    expect(text("footer button")).toBe(" Stand up");
  });
  test("the sound is ready as soon as they sit down, and once is enough", () => {
    const ready = vi.spyOn(mixer, "ready").mockImplementation(() => {});
    shows(null);
    shows(seatAt("bonk"));
    expect(ready).toHaveBeenCalledTimes(1);
  });
});

describe("how much of the picture it covers", () => {
  /** The screen is 400 by 800, and this is where the panel lies. */
  const lies = (x: number, y: number, width: number, height: number) => {
    const all = new DOMRect(0, 0, 400, 800);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      return this.matches(".cod-casino") ? new DOMRect(x, y, width, height) : all;
    });
  };
  // This page has none of its own.
  beforeEach(() => {
    vi.stubGlobal(
      "DOMRect",
      class {
        constructor(
          readonly left: number,
          readonly top: number,
          readonly width: number,
          readonly height: number,
        ) {}
        get right() {
          return this.left + this.width;
        }
      },
    );
  });
  test("over the whole width it lies below the city, and otherwise beside it", () => {
    lies(0, 300, 400, 500);
    shows(null);
    expect(covers.mock.calls).toEqual([[0, 0.625]]);
    act(() => root.render(null));
    // Nothing any more, once they stand up.
    expect(covers.mock.calls.slice(1)).toEqual([[0, 0]]);
    covers.mockReset();
    lies(240, 0, 160, 800);
    shows(null);
    expect(covers.mock.calls).toEqual([[0.4, 0]]);
  });
  test("just over seven tenths of the width is the whole of it", () => {
    lies(120, 400, 280, 400);
    shows(null);
    act(() => root.render(null));
    lies(119, 400, 281, 400);
    shows(null);
    expect([covers.mock.calls[0], covers.mock.calls[2]]).toEqual([
      [0.7, 0],
      [0, 0.5],
    ]);
  });
  test("when it or the screen gets another size it says so again, until they stand up", () => {
    /** Who looks at what now, and what it does when that gets another size. */
    const looks = new Map<object, { at: Element[]; tells: () => void }>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(tells: () => void) {
          looks.set(this, { at: [], tells });
        }
        observe(el: Element) {
          looks.get(this)?.at.push(el);
        }
        disconnect() {
          looks.delete(this);
        }
      },
    );
    lies(0, 300, 400, 500);
    shows(null);
    const [own, ...more] = [...looks.values()];
    expect(more).toEqual([]);
    expect(own?.at).toEqual([panel(), place]);
    lies(0, 600, 400, 200);
    own?.tells();
    expect(covers.mock.calls).toEqual([
      [0, 0.625],
      [0, 0.25],
    ]);
    act(() => root.render(null));
    expect(looks.size).toBe(0);
  });
});

describe("the coins when they win", () => {
  const n = PRIZES.findIndex((p) => p.id === "tooth");
  const { pays = 0 } = PRIZES[n] ?? {};
  const says = () => panel().querySelector(".cod-party b")?.textContent ?? null;
  const big = () => (panel().querySelector(".cod-party") as HTMLElement).dataset.big ?? null;
  const later = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
  /** They sit at it, and then it stands like this. */
  function wins(table: TableView, more: object) {
    shows(table);
    shows({ ...table, ...more } as TableView);
    return [says(), big()];
  }
  const round = 9;
  test.each([
    // What a machine for points pays is said as it is: the price of a play does not count.
    ["cans", { round, paid: 5, got: null, sold: false }, "+$5"],
    ["bonk", { round, paid: 5, got: null, sold: false }, "+$5"],
    ["brakes", { round, paid: 5 }, "+$5"],
    // At the race it is what they got on top of their bet.
    ["race", { round, over: true, won: 14, put: 5 }, "+$9"],
    // A thing in their pocket is no money yet, and one that they could not carry was sold.
    ["cans", { round, paid: 0, got: n, sold: false }, "Yours!"],
    ["cans", { round, paid: 5, got: n, sold: true }, `+$${5 + pays}`],
    ["bonk", { round, paid: 0, got: n, sold: false }, "Yours!"],
    ["claw", { out: 7, got: [[n, false]] }, "Yours!"],
    ["claw", { out: 7, got: [[n, true]] }, `+$${pays}`],
    [
      "claw",
      {
        out: 7,
        got: [
          [n, true],
          [n, false],
        ],
      },
      "Yours!",
    ],
  ] as const)("%s: %o says %s", (game, more, said) => {
    expect(wins(seatAt(game), more)[0]).toBe(said);
  });
  test.each(ALL.filter(([game]) => !SEATS[game].coins))(
    "%s in a %s has none of this, whatever it says that they won",
    (game, house, thing) => {
      const table = tableOf(game, house, thing);
      const more = { round, won: 900, bet: 5, paid: 7, phase: "paid", thrown: 4, took: 90, put: 5 };
      const own = Object.fromEntries(Object.entries(more).filter(([k]) => k in table));
      shows(table);
      shows({ ...table, ...own } as TableView);
      expect(panel().querySelector(":scope > .cod-party")).toBeNull();
    },
  );
  // Roulette has a test of its own: it waits for its ball, and that never comes to lie still without a graphics card.
  test.each([
    ["dice", "backroom", "sicbo", { round, won: 900, bet: 5 }, "+$895"],
    ["dice", "slothall", "sicbo", { round, won: 900, bet: 5 }, "+$895"],
    ["dice", "casino", "sicbo", { round, won: 900, bet: 5 }, "+$895"],
    ["moneywheel", "slothall", "moneywheel", { round, won: 900, bet: 5 }, "+$895"],
    ["moneywheel", "casino", "moneywheel", { round, won: 900, bet: 5 }, "+$895"],
    ["craps", "backroom", "craps", { took: 90, jumps: 2, put: 5 }, "+$85"],
    // It should say "+$50". What came back at baccarat has the name that a thing out of a machine has at the others: #507.
    ["baccarat", "casino", "baccarat", { round, got: 100, put: 50 }, "Yours!"],
  ] as const)(
    "of its own, inside the game: %s in a %s, at the %s: %o says %s",
    (game, house, thing, more, said) => {
      const table = tableOf(game, house, thing);
      expect(wins(table, more)[0]).toBe(said);
      expect(panel().querySelectorAll(".cod-party")).toHaveLength(1);
    },
  );
  test("and at roulette, when it is told what the round brought while the bets are down", () => {
    const table = seatAt("roulette");
    shows(table);
    vi.spyOn(GAMES.roulette, "takings").mockReturnValue({ round, won: 180, bet: 5 });
    shows({ ...table, round } as TableView);
    expect(says()).toBe("+$175");
  });
  test("and at the cards what came on top of all that they had put in", () => {
    const hall = new PaperHouse("casino", ["blackjack", "poker"]);
    const [ann, bob] = [hall.comes("ann"), hall.comes("bob")];
    hall.sits(ann, hall.placeOf("blackjack"));
    hall.sits(bob, hall.placeOf("poker"));
    const won = (table: TableView) => takingsOf(table).won > takingsOf(table).bet;
    const jack = () => hall.view<"blackjack">(ann);
    const poker = () => hall.view<"poker">(bob);
    const [first, second] = [jack(), poker()];
    for (let k = 0; k < 40 && !won(jack()); k++) {
      hall.asks(ann, SEEN);
      for (const [what, much] of [[BET, 50], [DEAL], [STAND]] as const) hall.asks(ann, what, much);
      hall.step();
    }
    for (let k = 0; k < 400 && !won(poker()); k++) {
      if (["rest", "show"].includes(poker().cards.phase)) {
        hall.asks(bob, 4);
        hall.asks(bob, IN, entryOf(poker(), bob.cash));
      } else for (const steps of [1, 2, 4]) hall.asks(bob, STAY, steps * poker().first);
      hall.run(0.5);
    }
    // The cards have to turn first, and without a graphics card they never do. So it stands there as if that was a moment ago.
    for (const [before, after, phase] of [
      [first, jack(), "bet"],
      [second, poker(), "rest"],
    ] as const) {
      const { won: much, bet } = takingsOf(after);
      expect(much).toBeGreaterThan(bet);
      const cards = { ...after.cards, phase };
      expect(wins(before, { ...after, cards })[0]).toBe(`+$${(much - bet).toLocaleString("en")}`);
    }
  });
  describe("and the sound of a win", () => {
    /** What is heard when somebody at this game wins, from the list of all games in `sound/tables.ts`. */
    function heard(game: GameName) {
      const table = seatAt(game);
      const names: string[] = [];
      const tables = new Tables({ play: (name) => void names.push(name), keep() {} });
      tables.listen(table, 0);
      const own: GameDef<never> = GAMES[game];
      vi.spyOn(own, "takings").mockReturnValue({ round, won: 900, bet: 5 });
      for (const now of [1, 2, 3]) tables.listen({ ...table }, now);
      return names;
    }
    const all = Object.keys(SEATS) as GameName[];
    test.each(all.filter((game) => !SEATS[game].coins))(
      "%s shows the end in its own time, so nothing tells it before that",
      (game) => expect(heard(game)).toEqual([]),
    );
    test("a machine that leaves the coins to the panel is heard, or the test above says nothing", () => {
      expect(heard("bonk")).toEqual(["jackpot"]);
    });
  });
  test("a coin pusher has the place for it, and never uses it: its coins are real", () => {
    expect(wins(seatAt("pusher"), { round: 6, won: 50, paid: 200 })).toEqual([null, null]);
  });
  test("how big it is, and how long the amount stays", () => {
    // A play costs two dollars. Three times that is a real win, and ten times one to talk about.
    for (const [paid, size, stays] of [
      [2, null, 0],
      [5, "1", 1.9],
      [6, "2", 2.6],
      [20, "3", 4],
    ] as const) {
      const [, is] = wins(seatAt("brakes"), { round, paid });
      expect(is, `$${paid}`).toBe(size);
      if (stays > 0) {
        later(stays - 0.05);
        expect(says()).toBe(`+$${paid}`);
        later(0.1);
      }
      expect([says(), big()]).toEqual([null, null]);
      act(() => root.render(null));
    }
  });
  test("each win once: not for who sits down now, not twice in a round, and again in the next one", () => {
    const table = seatAt("brakes");
    const at = (more: object) => shows({ ...table, ...more } as TableView);
    at({ round: 1, paid: 50 });
    expect(says()).toBeNull();
    at({ round: 1, paid: 60 });
    expect(says()).toBeNull();
    at({ round: 2, paid: 0 });
    expect(says()).toBeNull();
    // It is known a moment after the round began.
    at({ round: 2, paid: 50 });
    expect(says()).toBe("+$50");
    const first = panel().querySelector(".cod-party b");
    // The next one is another one, also when it is as much.
    at({ round: 3, paid: 50 });
    expect(says()).toBe("+$50");
    expect(panel().querySelector(".cod-party b")).not.toBe(first);
  });
  test("whoever goes to another machine does not take a win along", () => {
    shows(seatAt("brakes"));
    shows({ ...seatAt("bonk"), round, paid: 50 } as TableView);
    expect(says()).toBeNull();
    shows(null);
    shows({ ...seatAt("bonk"), round, paid: 50 } as TableView);
    expect(says()).toBeNull();
  });

  describe("on the picture", () => {
    /** All that is painted, one list for each picture. */
    function paints(paid: number, seconds: number) {
      const drawn: string[][] = [];
      vi.spyOn(Math, "random").mockImplementation(
        (
          (k = 0) =>
          () =>
            (++k * 0.6180339887498949) % 1
        )(),
      );
      for (const [side, size] of [
        ["clientWidth", 300],
        ["clientHeight", 240],
      ] as const) {
        vi.spyOn(Element.prototype, side, "get").mockReturnValue(size);
      }
      const own = {
        fillStyle: "",
        canvas: null as HTMLCanvasElement | null,
        clearRect: () => void drawn.push([]),
        fillRect: (...at: number[]) => void drawn.at(-1)?.push(`${own.fillStyle} ${at.join()}`),
      };
      shows(seatAt("brakes"));
      own.canvas = panel().querySelector(".cod-party canvas");
      paper = own;
      // What the game itself asks for is not of this.
      frames = [];
      shows({ ...seatAt("brakes"), round, paid } as TableView);
      const { width, height } = own.canvas as HTMLCanvasElement;
      for (let t = 0; t < seconds; t += 1 / 30) {
        vi.advanceTimersByTime(1000 / 30);
        const now = frames;
        frames = [];
        for (const call of now) call?.(performance.now());
      }
      return { drawn, width, height };
    }
    /** Of a coin the first thing painted is its edge. */
    const coins = (picture: readonly string[] = []) =>
      picture.filter((l) => l.startsWith("#9a6a1a") && l.endsWith(",6")).length;
    test("a small win: sixteen coins, that fly up, fall, and are gone", () => {
      const { drawn, width, height } = paints(5, 5);
      expect([width, height]).toEqual([100, 80]);
      const many = drawn.map(coins);
      expect(Math.max(...many)).toBe(16);
      expect(many[0]).toBeLessThan(4);
      expect(many.at(-1)).toBe(0);
      expect(drawn.length).toBe(52);
      // Edge, gold and light. The third one is seen from its side now, and has no light on it.
      expect(drawn[3]?.slice(0, 11)).toEqual([
        ...["#9a6a1a 37,22,7,6", "#9a6a1a 38,21,5,8", "#ffcf4a 38,22,5,6", "#fff3b0 39,23,1,3"],
        ...["#9a6a1a 31,23,7,6", "#9a6a1a 32,22,5,8", "#ffcf4a 32,23,5,6", "#fff3b0 33,24,1,3"],
        ...["#9a6a1a 65,24,4,6", "#9a6a1a 66,23,2,8", "#ffcf4a 66,24,2,6"],
      ]);
      expect(drawn[3]).toHaveLength(34);
      // A second after it began they are at the edge of the panel, and some came back up from it.
      expect(drawn[30]?.slice(0, 7)).toEqual([
        ...["#9a6a1a 13,69,7,6", "#9a6a1a 14,68,5,8", "#ffcf4a 14,69,5,6", "#fff3b0 15,70,1,3"],
        ...["#9a6a1a -4,70,4,6", "#9a6a1a -3,69,2,8", "#ffcf4a -3,70,2,6"],
      ]);
      expect(drawn[30]).toHaveLength(59);
    });
    test("the bigger it is, the more coins and the longer they come", () => {
      const most = [5, 6, 20].map((paid) => {
        const { drawn } = paints(paid, 7);
        const many = drawn.map(coins);
        act(() => root.render(null));
        vi.mocked(Math.random).mockRestore();
        return [Math.max(...many), many.filter((k) => k > 0).length];
      });
      // How many are there at once, and in how many pictures. Of the biggest the first are gone before the last ones come.
      expect(most).toEqual([
        [16, 50],
        [60, 68],
        [106, 113],
      ]);
    });
    test("nothing moves for who does not want that, but the amount is there", () => {
      calm = true;
      const { drawn } = paints(20, 1);
      expect(drawn).toEqual([]);
      expect(says()).toBe("+$20");
    });
  });
});
