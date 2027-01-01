/**
 * Every weapon at a till: who sells it, for how much and under which name, what the button says to who does not have it, has some or is
 * full, and what somebody gets who has it already. The gun shop itself is in `kinds.json` too, with all its other things.
 */
import { expect, test } from "vitest";
import { parkedIn } from "../drive/parked";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { ARMS, armOf, mostFor, numberOfArm, START } from "../people/arms";
import { isWeapon } from "../play/supplies";
import { PLAIN, testSpot } from "../play/testspot";
import { World } from "../play/world";
import { Flow } from "../traffic/flow";
import { densOf } from "./den";
import { FINDS } from "./finds";
import { roomOf } from "./floors";
import type { Goods } from "./kind";
import { SHOP_KINDS } from "./kinds";
import { PRISON_KIT } from "./prisonkit";
import { STATION } from "./stationkit";
import type { Unit } from "./unit";
import { unitsOf } from "./units";
import { type Buyer, doesFor } from "./uses";

const holds = pinsIn(new URL("./weapons.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const plain: Buyer = {
  ...{ health: 100, armour: 0, gear: START, carry: "normal", car: null, shoes: false },
};
const isGun = (g: Goods) => isWeapon(g.does) || g.does === "bullets";
const inWords = (goods: readonly Goods[]) =>
  goods.filter(isGun).map((g) => `${g.does}: ${g.name}${g.price ? ` for ${g.price}` : ""}`);

test("who has weapons, and what they ask for them", () => {
  const [den] = densOf(city);
  const tills = roomOf(den as Unit).tills.map((t) => t.of as Unit);
  const all: [string, readonly Goods[]][] = [
    ...SHOP_KINDS.map((k): [string, readonly Goods[]] => [k.id, k.goods]),
    ...tills.map((u): [string, readonly Goods[]] => [`den ${u.title?.name}`, u.kind.goods]),
    ...[STATION, PRISON_KIT].flatMap((kit, n) =>
      Object.entries(kit.racks).map(([name, rack]): [string, readonly Goods[]] => [
        `${n ? "prison" : "station"} ${name}`,
        rack.goods,
      ]),
    ),
  ];
  const sold = all.map(([who, goods]) => [who, inWords(goods)] as const);
  holds("for sale", Object.fromEntries(sold.filter(([, goods]) => goods.length > 0)));
});

test("what the button says: without it, with a few, with one box less than fits, and full", () => {
  const says = (does: Goods["does"], has: number | null, number: number) => {
    const gear = START.map((n, k) => (k === number && has !== null ? has : n));
    const use = doesFor({ does, price: 1 }, { ...plain, gear });
    return `${use?.icon} ${use?.text}${use?.idle ? " (idle)" : ""}`;
  };
  const words = FINDS.filter(isWeapon).map((id) => {
    const number = numberOfArm(id);
    const most = mostFor(number, "normal");
    const box = armOf(number).gun?.box ?? 0;
    // A boom bear is no goods, and nobody can ask for one. But it has its words.
    const does = id as Goods["does"];
    return [id, [null, 1, most - box, most].map((has) => says(does, has, number))];
  });
  holds("words", Object.fromEntries(words));
  const pistol = numberOfArm("pistol");
  expect([0, 192, 193, 239].map((has) => says("pistol", has, pistol))).toEqual([
    "gun +48 bullets. You have 0",
    "gun +48 bullets. You have 192",
    "gun +47 bullets. You have 193",
    "gun +1 bullets. You have 239",
  ]);
  expect(says("bat" as Goods["does"], 0, 1)).toBe("gun Something to hit with");
  // And a box of bullets names every gun that takes them, in a row of its own.
  const gear = ARMS.map((a) => (a.gun ? 1 : 0));
  holds("bullets", doesFor({ does: "bullets", price: 60 }, { ...plain, gear })?.text);
  const each = ARMS.flatMap((a, n) => {
    const own = START.map((has, k) => (k === n ? 1 : has));
    const use = doesFor({ does: "bullets", price: 60 }, { ...plain, gear: own });
    return a.gun && !use?.idle ? [use?.text] : [];
  });
  holds("bullets for one", each);
  const box = (...own: [id: string, has: number][]) => {
    const of = new Map(own);
    const gear = ARMS.map((a) => of.get(a.id) ?? -1);
    const use = doesFor({ does: "bullets", price: 60 }, { ...plain, gear });
    return `${use?.text}${use?.idle ? " (idle)" : ""}`;
  };
  expect(box()).toBe("You have no gun for them (idle)");
  expect(box(["smg", 0])).toBe("Bullets for your SMG");
  expect(box(["smg", 449], ["rifle", 360])).toBe("Bullets for your SMG");
  expect(box(["smg", 0], ["rifle", 0])).toBe("Bullets for your SMG and rifle");
  expect(box(["smg", 450], ["rifle", 360])).toBe("No more bullets fit (idle)");
});

/** At the till of a gun shop. */
function atTheTill() {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const { x, y } = testSpot(city);
  const me = new World(flow, x, y, parkedIn);
  const guns = [...finderOf(city).everyHouse()]
    .flatMap((h) => unitsOf(city, h))
    .find((u) => u.kind.id === "guns" && !u.mall);
  me.goesInto(guns as Unit);
  const [till] = roomOf(guns as Unit).tills;
  const { inside } = me;
  if (!till || !inside) throw new Error("Nobody sells guns here");
  const [a, b] = inside.toMap(till.pay.a, till.pay.b);
  Object.assign(me.hero, { x: a, y: b });
  return me;
}

test("who has all of them already gets what goes in, or nothing", () => {
  const me = atTheTill();
  const goods = () =>
    me.offer()?.goods.map((g) => `${g.name} ${g.price}${g.theirs ? " theirs" : ""}`);
  const before = goods();
  me.fight.wear(ARMS.map(() => 1));
  const after = goods();
  expect(before?.length).toBe(after?.length);
  holds("the gun shop", { before, after });
});

test("what they paid and what they have after buying or finding it: new, with one left, almost full and full", () => {
  const me = atTheTill();
  const { fight } = me;
  const RICH = 50_000;
  /** Only the bullets of what shoots, and only of what changed. */
  const changes = (was: readonly number[]) =>
    fight.gear.flatMap((n, k) => (n === was[k] ? [] : [`${armOf(k).id} ${was[k]} to ${n}`]));
  const begins = (number: number, has: number | null) => {
    me.score = RICH;
    fight.wear(START.map((n, k) => (k === number && has !== null ? has : n)));
    return [...fight.gear];
  };
  const stories = (number: number, gets: () => boolean) => {
    const most = mostFor(number, "normal");
    const all = [null, 1, most - 1, most].map((has) => {
      const was = begins(number, has);
      const done = gets();
      const paid = RICH - me.score;
      return [done ? "yes" : "no", ...(paid ? [`paid ${paid}`] : []), ...changes(was)].join(", ");
    });
    return all.join(" / ");
  };
  const told = FINDS.filter(isWeapon).map((id) => {
    const number = numberOfArm(id);
    const index = me.offer()?.goods.findIndex((g) => g.does === id) ?? -1;
    const bought = index < 0 ? "not for sale" : stories(number, () => me.buy(index));
    return [id, [bought, stories(number, () => me.finds(id))]];
  });
  holds("bought and found", Object.fromEntries(told));

  // One box is for every gun that takes it, and once for the pistol and the revolver together.
  const box = me.offer()?.goods.findIndex((g) => g.does === "bullets") ?? -1;
  const boxes = (...own: [id: string, has: number][]) => {
    const of = new Map(own);
    me.score = RICH;
    fight.wear(ARMS.map((a, n) => of.get(a.id) ?? START[n] ?? -1));
    const was = [...fight.gear];
    return [me.buy(box) ? `paid ${RICH - me.score}` : "no", ...changes(was)];
  };
  expect(boxes()).toEqual(["no"]);
  expect(boxes(["pistol", 10], ["revolver", 10])).toEqual([
    ...["paid 60", "pistol 10 to 58", "revolver 10 to 58"],
  ]);
  expect(boxes(["pistol", 230], ["revolver", 230], ["smg", 450])).toEqual([
    ...["paid 60", "pistol 230 to 240", "revolver 230 to 240"],
  ]);
  expect(boxes(["pistol", 240], ["smg", 450])).toEqual(["no"]);
  // Of what it does not fit in, nothing changes.
  expect(boxes(["minigun", 5], ["rocket", 1], ["sniper", 0])).toEqual([
    "paid 60",
    "sniper 0 to 10",
  ]);
  // Whoever has the one gets the other with what they have and a box, for both.
  me.score = RICH;
  fight.wear(ARMS.map((a, n) => (a.id === "pistol" ? 5 : (START[n] ?? -1))));
  expect(me.finds("revolver")).toBe(true);
  expect(["pistol", "revolver"].map((id) => fight.gear[numberOfArm(id as "pistol")])).toEqual([
    ...[53, 53],
  ]);
});
