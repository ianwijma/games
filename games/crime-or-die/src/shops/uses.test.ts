/** What something in a shop does: every line says so, and it is what really happens (feedback 214). */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, numberOfArm, START } from "../people/arms";
import { CREW, lookOf } from "../people/folk";
import { PLAIN, testSpot } from "../play/testspot";
import { World } from "../play/world";
import { Flow } from "../traffic/flow";
import { VENDORS } from "./carts";
import type { Goods } from "./kind";
import { SHOP_KINDS } from "./kinds";
import { ODD_NAMES, withUse } from "./odds";
import { type Buyer, doesFor } from "./uses";
import { SHADES, shadeOf } from "./wear";

vi.setConfig({ testTimeout: 60_000 });
const all: Goods[] = [...SHOP_KINDS, ...VENDORS].flatMap((k) => [...k.goods]).map(withUse);
const plain: Buyer = {
  ...{ health: 40, armour: 0, gear: START, carry: "normal", car: "Merrow", shoes: false },
};
const say = (g: Pick<Goods, "does" | "price">, who: Partial<Buyer> = {}) =>
  doesFor(g, { ...plain, ...who });

describe("the words", () => {
  test("everything on sale says what it does, in a few words", () => {
    expect(all.length).toBeGreaterThan(500);
    for (const g of all) {
      const use = say(g);
      expect(use, g.name).not.toBeNull();
      expect(use?.text.length, `${g.name}: ${use?.text}`).toBeGreaterThan(5);
      expect(use?.text.length, `${g.name}: ${use?.text}`).toBeLessThan(62);
    }
  });

  test("food says how much health, and that you do not need it when you are fine", () => {
    expect(say({ does: "snack", price: 4 })).toEqual({ icon: "health", text: "+24 health" });
    expect(say({ does: "snack", price: 4 }, { health: 100 })).toMatchObject({ idle: true });
  });

  test("a gun you have already becomes more bullets, up to what you can carry", () => {
    const pistol = { does: "pistol", price: 400 } as const;
    expect(say(pistol)?.text).toMatch(/48 bullets/);
    const gear = ARMS.map((a, n) => (a.id === "pistol" ? 220 : (START[n] ?? -1)));
    expect(say(pistol, { gear })?.text).toBe("+20 bullets. You have 220");
    expect(say({ does: "bullets", price: 60 }, { gear })?.text).toBe("Bullets for your pistol");
    const full = gear.map((n) => (n === 220 ? 240 : n));
    expect(say({ does: "bullets", price: 60 }, { gear: full })?.idle).toBe(true);
    expect(say({ does: "bullets", price: 60 })?.text).toBe("You have no gun for them");
  });

  test("for a car it names yours, or says that there is none", () => {
    expect(say({ does: "repair", price: 200 })?.text).toContain("Merrow");
    expect(say({ does: "paint", price: 500 }, { car: null })?.idle).toBe(true);
  });

  test("every odd thing with a use is really sold somewhere", () => {
    const sold = new Set(all.map((g) => g.name));
    expect(ODD_NAMES.filter((name) => !sold.has(name))).toEqual([]);
  });
});

describe("what happens", () => {
  const city: City = makeCity({ ...defaults(), ...PLAIN });
  const spot = testSpot(city);
  /** At a till that sells just this. */
  const buys = (g: Goods) => {
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const world = new World(flow, spot.x, spot.y, parkedIn);
    world.score = 100_000;
    world.vitals.health = 20;
    vi.spyOn(world, "offer").mockReturnValue({ shop: "", slogan: "", goods: [withUse(g)] });
    return { world, buy: () => world.buy(0) };
  };

  test("muffins are food, a scarf is clothing, and the words were right", () => {
    const muffins = all.find((g) => g.name === "48 muffins") as Goods;
    const { world, buy } = buys(muffins);
    const text = doesFor(muffins, world.buyer)?.text ?? "";
    expect(buy()).toBe(true);
    expect(`+${world.vitals.health - 20} health`).toBe(text);
    const scarf = buys(all.find((g) => g.name === "Scarf") as Goods);
    expect(scarf.world.style.top).toBeNull();
    expect(scarf.buy()).toBe(true);
    expect(scarf.world.fitting).toMatchObject({ name: "Scarf", worn: "top" });
  });

  test("of a shirt and of pants they pick the colour, and pay only then", () => {
    for (const does of ["clothes", "trousers"] as const) {
      const worn = does === "clothes" ? "top" : "legs";
      const thing = all.find((g) => g.does === does && g.price > 20) as Goods;
      const { world, buy } = buys(thing);
      const had = world.score;
      const dress = vi.spyOn(world.town, "dress");
      expect(world.fitting).toBeNull();
      expect(buy()).toBe(true);
      // Their own is what they have on, so that one is not for sale.
      expect(world.fitting).toMatchObject({ price: thing.price, worn, now: 0 });
      expect(world.wears(0)).toBe(false);
      expect(world.score).toBe(had);
      expect(world.style[worn]).toBeNull();
      const green = SHADES.findIndex((s) => s.name === "Green");
      expect(world.wears(green)).toBe(true);
      expect(world.style[worn]).toEqual(SHADES[green]?.rgb);
      expect(world.score).toBe(had - thing.price);
      expect(dress).toHaveBeenCalledTimes(1);
      expect(world.fitting).toBeNull();
      // And back to what they came with.
      expect(buy()).toBe(true);
      expect(world.fitting?.now).toBe(green);
      expect(world.wears(0)).toBe(true);
      expect(world.style[worn]).toBeNull();
      expect(world.style[worn === "top" ? "legs" : "top"]).toBeNull();
    }
  });

  test("whoever puts it back, walks away or has no money pays nothing", () => {
    const thing = all.find((g) => g.does === "clothes" && g.price > 20) as Goods;
    const { world, buy } = buys(thing);
    const had = world.score;
    buy();
    world.putsBack();
    expect(world.fitting).toBeNull();
    expect(world.wears(3)).toBe(false);
    buy();
    vi.spyOn(world, "offer").mockReturnValue(null);
    expect(world.fitting).toBeNull();
    expect(world.wears(3)).toBe(false);
    expect(world.score).toBe(had);
    const poor = buys(thing);
    poor.world.score = thing.price - 1;
    expect(poor.buy()).toBe(false);
    expect(poor.world.fitting).toBeNull();
  });

  test("no colour for sale is that of the police, and every one is different", () => {
    const { top } = lookOf(CREW.officer, 1);
    const apart = (a: readonly number[], b: readonly number[]) =>
      Math.hypot(...a.map((v, k) => v - (b[k] as number)));
    const all = SHADES.flatMap((s) => (s.rgb ? [s.rgb] : []));
    for (const rgb of all) expect(apart(rgb, top), rgb.join()).toBeGreaterThan(30);
    all.forEach((a, n) => {
      for (const b of all.slice(n + 1)) expect(apart(a, b), `${a} ${b}`).toBeGreaterThan(45);
    });
    expect(SHADES.map((s) => shadeOf(s.rgb))).toEqual(SHADES.map((_, n) => n));
  });

  test("other number plates: the same colour, and the police do not know the car any more", () => {
    const plates = all.find((g) => g.does === "plates") as Goods;
    const { world, buy } = buys(plates);
    // Without a car nobody pays for them.
    expect(buy()).toBe(false);
    const { town } = world;
    const car = town.free(vehicleOf("merrow"), [214, 70, 58], 0.4, spot.x + 1.5, spot.y, 0);
    [car.driven, world.hero.x, world.hero.y] = [false, spot.x, spot.y];
    world.step({ ...HANDS_OFF, run: false });
    expect(world.getIn()).toBe(true);
    expect(world.leave()).toBe(true);
    const forgets = vi.spyOn(town.police, "forgets");
    expect(world.buyer.car).toBe("Merrow");
    expect(buy()).toBe(true);
    expect(forgets).toHaveBeenCalledWith(car);
    expect(car.colour).toEqual([214, 70, 58]);
  });

  test("a gun and its bullets are as many as it says", () => {
    const pistol = all.find((g) => g.does === "pistol") as Goods;
    const { world, buy } = buys(pistol);
    expect(doesFor(pistol, world.buyer)?.text).toMatch(/48 bullets/);
    expect(buy()).toBe(true);
    expect(world.gear[numberOfArm("pistol")]).toBe(48);
  });
});
