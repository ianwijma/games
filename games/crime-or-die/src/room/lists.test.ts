/**
 * The lists that travel as numbers: on the wire a fire engine is only its place in `FLEET`. Both sides of a room count in the same
 * list, and a save can have the number too. Red here means that a number means something else now. A new name goes at the end of its
 * list, and here too.
 */
import { FIELDS } from "@games/wheels";
import { describe, expect, test } from "vitest";
import * as baccarat from "../casino/baccarat";
import * as blackjack from "../casino/blackjack";
import * as board from "../casino/board";
import { ROULETTE } from "../casino/boards";
import * as cans from "../casino/cans";
import { RANKS, SUITS } from "../casino/cards";
import * as claw from "../casino/claw";
import * as crooks from "../casino/crooks";
import * as dice from "../casino/dice";
import * as dome from "../casino/dome";
import * as poker from "../casino/poker";
import { PRIZES } from "../casino/prizes";
import * as pusher from "../casino/pusher";
import * as score from "../casino/score";
import * as slots from "../casino/slots";
import * as wheel from "../casino/wheel";
import { COLOURS } from "../casino/wheelcolours";
import { FLEET, type Rgb, TRAILERS, type TrailerName } from "../drive/vehicles";
import { LOOT } from "../features/burglary/types";
import { saysOf, TEXTS } from "../features/hitlist/rules";
import { KINDS as HITS, type Hit } from "../features/hitlist/types";
import { JOB_IDS } from "../features/jobs/rules-list";
import { DOES } from "../features/jobs/types";
import { RACE_ASKS } from "../features/races/types";
import { hashText } from "../map/num";
import { inLines, pinsIn } from "../map/testpins";
import { ARMS } from "../people/arms";
import { ALLEY_FOLK, CREW, FOLK, YARD_FOLK } from "../people/folk";
import type { Head, Item, Kind } from "../people/look";
import { OUTSIDE } from "../play/flying";
import { DEALS, PLACES, STOCK } from "../play/garage";
import { ENDS } from "../play/lives";
import { packOwn, STEPS, UPS, unpackOwn } from "../play/upgrades";
import { HASTES } from "../shops/comings";
import { hallId, isHall, shopId, stopOf } from "../shops/company";
import { FINDS } from "../shops/finds";
import { SHOP_KINDS } from "../shops/kinds";
import { OWN } from "../shops/upids";
import { STATIONS } from "../sound/songs";
import { body, car, carLook, folkLook, near, numbersIn, quiet, seen, walker } from "./testnear";
import {
  type FolkState,
  fleetAt,
  type NearCar,
  POSES,
  packNear,
  packSeats,
  soundOfCar,
  soundsOf,
} from "./wire";

const holds = pinsIn(new URL("./lists.json", import.meta.url));

/** 0, 1, 2 and so on, or from another number on. */
const counted = (list: readonly unknown[], from = 0) => list.map((_, i) => i + from);
const KINDS: readonly Kind[] = [FOLK, ALLEY_FOLK, YARD_FOLK, CREW].flatMap((all) =>
  Object.values<Kind>(all),
);
/** Somebody of a kind that nobody else is of, so what they carry is always told. */
const NOBODY = { ...(KINDS[0] as Kind), item: "nothing" as Item };

describe("lists that are sent by their place", () => {
  test.each<[string, readonly string[]]>([
    ["vehicles", FLEET.map((v) => v.name)],
    ["trailers", Object.keys(TRAILERS)],
    ["people", KINDS.map((k) => k.name)],
    ["weapons", ARMS.map((a) => a.id)],
    ["finds", FINDS],
    ["fire of a closed building", OUTSIDE],
    ["poses", POSES],
    ["ends of a life", ENDS],
    ["upgrades", UPS],
    ["deals in the garage", DEALS],
    ["cars for sale", STOCK.map((s) => s.name)],
    ["what a job asks", DOES],
    ["jobs", JOB_IDS],
    ["what a race asks", RACE_ASKS],
    ["how somebody leaves a shop", HASTES],
    ["loot of a hotel", LOOT],
    ["prizes", PRIZES.map((p) => p.id)],
    ["radio stations", STATIONS.map((s) => s.id)],
    // Which shops are open follows from this order, so also a new one changes streets.
    ["shops", SHOP_KINDS.map((k) => k.id)],
  ])("%s", (name, list) => holds(name, [...list]));

  test("texts of a hit list", () => {
    // The text goes as a number, and what is in the parcel follows from that.
    const hit = { pays: 500, x: 0, y: 0, name: "merrow", state: "open", until: 0 } as const;
    const all = HITS.map((kind) => [
      kind,
      Array.from({ length: TEXTS[kind] }, (_, text) => {
        const own: Hit = { ...hit, kind, text };
        return `${saysOf(own).title}: ${saysOf(own).about}`;
      }),
    ]);
    holds("texts of a hit list", Object.fromEntries(all));
  });
});

describe("what stands in the message for each of them", () => {
  test("a vehicle", () => {
    expect(FLEET.map((v) => fleetAt(v.name))).toEqual(counted(FLEET));
    const all = FLEET.map(({ name }) => {
      const colour: Rgb = [1, 2, 3];
      const look = { vehicle: fleetAt(name), colour, dice: 0, trailer: null };
      return packNear(quiet({ bodies: [body(1, { look })] })).text;
    });
    expect(numbersIn(all)).toEqual(counted(FLEET));
  });

  test("a trailer: on its own, and behind a lorry", () => {
    const names = Object.keys(TRAILERS) as TrailerName[];
    const alone = names.map((kind) => ({ id: 1, kind, ...near(1, 2), dir: 0 }));
    expect(numbersIn(alone.map((t) => packNear(quiet({ trailers: [t] })).text))).toEqual(
      counted(names),
    );
    // There 0 is none.
    const behind = [null, ...names].map((trailer) =>
      packNear(quiet({ cars: [car(1, { look: carLook({ trailer }) })] })),
    );
    expect(numbersIn(behind.map((p) => p.text))).toEqual([0, ...counted(names, 1)]);
  });

  test("a kind of person", () => {
    const all = KINDS.map((kind) => {
      const look = { look: folkLook(kind), hangs: false };
      return packNear(quiet({ walkers: [walker(1, { look })] })).text;
    });
    expect(numbersIn(all)).toEqual(counted(KINDS));
  });

  test("what is on their head", () => {
    const heads: Head[] = [
      ...(["hair", "long", "bun", "bald", "cap", "sunhat", "hardhat", "beanie"] as const),
      ...(["chef", "helmet", "party", "band", "hood", "drivercap"] as const),
      ...(["firehelmet", "patrolcap", "fbicap", "armyhelmet", "medichelmet", "ghillie"] as const),
    ];
    const all = heads.map((head) => {
      const look = { look: folkLook(KINDS[0] as Kind, { head }), hangs: false };
      return packNear(quiet({ walkers: [walker(1, { look })] })).text;
    });
    expect(numbersIn(all)).toEqual(counted(heads));
  });

  test("what they carry", () => {
    const items: Item[] = [
      ...(["none", "camera", "case", "phone", "flag", "bags", "stick", "wheelchair"] as const),
      ...(["cane", "dog", "dogs", "pram", "board", "cup", "plank", "broom", "boxes"] as const),
      ...(["foodbag", "tray", "rope", "backpack", "towel", "surfboard", "icecream"] as const),
      ...(["golfbag", "guitar", "suitcase", "umbrella", "medkit", "airtank", "badge"] as const),
      ...(["fbi", "webbing", "redcross"] as const),
    ];
    // Every kind of person carries one of these.
    expect(KINDS.filter((k) => !items.includes(k.item))).toEqual([]);
    const all = items.map((item) => {
      const look = { look: folkLook(NOBODY, { item }), hangs: false };
      return packNear(quiet({ walkers: [walker(1, { look })] })).text;
    });
    expect(numbersIn(all)).toEqual(counted(items));
  });

  test("what they do", () => {
    const states: FolkState[] = [
      ...(["walk", "stand", "wait", "cross", "dodge", "flee", "fly", "lie", "back"] as const),
      ...(["work", "kneel", "fight", "call"] as const),
    ];
    const all = states.map((state) => packNear(quiet({ walkers: [walker(1, { state })] })).text);
    expect(numbersIn(all)).toEqual(counted(states));
  });

  test("what lies on the street", () => {
    const all = FINDS.map((what) => quiet({ drops: [{ id: 1, what, ...near(1, 2), h: 0 }] }));
    expect(numbersIn(all.map((n) => packNear(n).text))).toEqual(counted(FINDS));
  });

  test("fire of a building that is closed", () => {
    const pool = { ...near(1, 2), h: 0, left: 7, wide: 1, mine: false };
    const all = OUTSIDE.map((behind) => quiet({ pools: [{ ...pool, behind }] }));
    expect(numbersIn(all.map((n) => packNear(n).text))).toEqual(counted(OUTSIDE, 128));
  });

  test("how a boat is held", () => {
    const all = ([null, "tie", "anchor"] satisfies NonNullable<NearCar["look"]>["moor"][]).map(
      (moor) => packNear(quiet({ cars: [car(1, { look: carLook({ moor }) })] })).text,
    );
    expect(numbersIn(all)).toEqual([0, 1, 2]);
  });

  test("what a player does", () => {
    // 0 is a seat without anybody.
    const all = POSES.map((state) => packSeats([seen({ state })]));
    expect(numbersIn(all)).toEqual(counted(POSES, 1));
  });

  test("the upgrades of somebody: two bits each", () => {
    const none = { body: 0, vest: 0, aid: 0, bag: 0 };
    expect(OWN.map((id) => packOwn({ ...none, [id]: 3 }))).toEqual([3, 12, 48, 192]);
    expect(packOwn({ body: 1, vest: 2, aid: 3, bag: 0 })).toBe(0b00_11_10_01);
    expect(unpackOwn(0b10_01_00_11)).toEqual({ body: 3, vest: 0, aid: 1, bag: 2 });
    expect([STEPS, PLACES]).toEqual([3, 3]);
  });

  test("the horn and the radio of a car", () => {
    expect([soundOfCar(false, 0), soundOfCar(true, 0), soundOfCar(false, 3)]).toEqual([0, 1, 6]);
    expect(soundsOf(soundOfCar(true, STATIONS.length))).toEqual({ horn: true, radio: 7 });
  });
});

describe("the number of a shop or a station", () => {
  test("follows from its name", () => {
    const names = ["", "thing:1", "0:12", "0:12:front:0", "stall:3"];
    const numbers = [2166136261, 316317946, 4175962616, 1522604163, 2219001214];
    expect(names.map(hashText)).toEqual(numbers);
    // Below 100,000 are the stations.
    const shops = [5, 99_999, 100_000, 4175962616].map(shopId);
    expect(shops).toEqual([100_005, 199_999, 100_000, 4175962616]);
    expect(hallId(3, 14)).toBe(3015);
    expect(stopOf(3015)).toEqual({ island: 3, stop: 14 });
    expect([0, 1, 99_999, 100_000].map(isHall)).toEqual([false, true, true, false]);
  });
});

describe("in a casino", () => {
  /** What somebody asks at a machine or a table is one number, and every game has its own. See `bet` in `wire/report.ts`. */
  test("what they ask for", () => {
    const { BET, UNDO, DEAL, HIT, STAND, DOUBLE, SPLIT, SEEN } = blackjack;
    expect({ BET, UNDO, DEAL, HIT, STAND, DOUBLE, SPLIT, SEEN }).toEqual({
      ...{ BET: 0, UNDO: 1, DEAL: 2, HIT: 3, STAND: 4, DOUBLE: 5, SPLIT: 6, SEEN: 7 },
    });
    const { GO, AGAIN, LATE, FIELD } = board;
    expect([board.UNDO, GO, AGAIN, LATE, FIELD]).toEqual([0, 1, 2, 3, 10]);
    const { IN, OUT, STAY, TWICE, SHOW } = poker;
    expect([IN, OUT, STAY, TWICE, poker.SEEN, SHOW]).toEqual([0, 1, 2, 3, 4, 5]);
    expect([dice.TAKE, wheel.TAKE]).toEqual([4, 4]);

    const { TAKE, SHAKE, KEEP, HOLD, LIFT, HIGHER, LOWER, WAIT } = dome;
    expect([TAKE, SHAKE, KEEP, HOLD, LIFT]).toEqual([4, 5, 6, 7, 8]);
    expect([HIGHER, LOWER, WAIT]).toEqual([40, 41, 42]);
    expect([dome.IN, dome.OUT, dome.BELIEVE, dome.DOUBT, dome.SAY]).toEqual([50, 51, 52, 53, 60]);
    // A tap says which of two throws it is about.
    expect(dome.timed(TAKE, { n: 1, opened: [] })).toBe(132);
    expect(dome.timed(TAKE, { n: 2, opened: [] })).toBe(4);

    const { AGAINST, BANK, LOOKED, CARD, ON } = baccarat;
    expect([AGAINST, BANK]).toEqual([0, 1]);
    expect([LOOKED, CARD, baccarat.STAY, ON, baccarat.TAKE]).toEqual([4, 5, 6, 7, 8]);
    expect([baccarat.takeAt(17), baccarat.moreAt(17), baccarat.bendAt(50, 0)]).toEqual([
      17, 33, 72,
    ]);
  });

  test("what they ask for at a machine", () => {
    const { BUY, SKIP, TICK, NUDGE, PULL, nudgeOf, pullOf } = slots;
    expect([BUY, SKIP, TICK, NUDGE, PULL]).toEqual([0, 1, 10, 20, 40]);
    expect([nudgeOf(0, -1), nudgeOf(2, 1), pullOf([true, false, true])]).toEqual([20, 25, 45]);
    const { DROP, WINDOW, WON, LOST, outOf } = pusher;
    expect([DROP, WINDOW, pusher.OUT, WON, LOST, outOf(2, 3)]).toEqual([0, 1, 10, 210, 230, 92]);
    expect(pusher.VALUES).toEqual([1, 2, 5, 20, 100]);
    expect([claw.PLAY, claw.OUT]).toEqual([0, 10]);
    expect([score.PLAY, score.DONE, score.DIGITS]).toEqual([0, 1, 100]);
    expect(score.endsWith(12_345)).toEqual([101, 123, 145, 1]);
    expect([cans.CAN, cans.SHELF]).toEqual([10, 100]);
    const { CHIP, MOVE, TAKE } = crooks;
    expect([crooks.UNDO, crooks.GO, crooks.AGAIN, CHIP, MOVE, TAKE]).toEqual([0, 1, 2, 3, 9, 6]);
    expect([crooks.says(MOVE), crooks.taps(33, TAKE)]).toEqual([79, 14]);
  });

  test("what there is to bet on", () => {
    // Every chip on the table goes as the number of its field.
    holds("fields of roulette", inLines(FIELDS.map((f) => f.says).join(" | ")));
    expect(ROULETTE.fields).toHaveLength(FIELDS.length);
    expect(COLOURS.map((c) => c.name)).toEqual(["Coin", "Clover", "Bell", "Star", "Crown"]);
  });

  test("cards", () => {
    expect(SUITS).toEqual(["spades", "hearts", "clubs", "diamonds"]);
    expect(RANKS.join(" ")).toBe("A 2 3 4 5 6 7 8 9 10 J Q K");
  });
});
