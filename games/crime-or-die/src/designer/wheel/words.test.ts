/** What the money wheel says, what is on its wedges, and what somebody who is new is told. */
import { describe, expect, test } from "vitest";
import { AGAIN, FIELD, GO } from "../../casino/board";
import type { View } from "../../casino/gameview";
import { FREE, House } from "../../casino/house";
import { handOf, TAKE, WEDGES, type WheelTable } from "../../casino/wheel";
import { COLOURS, FiveColours, RING } from "../../casino/wheelcolours";
import type { ColoursView } from "../../casino/wheelcoloursview";
import { redsOf, StayOn } from "../../casino/wheelstay";
import type { StayView } from "../../casino/wheelstayview";
import { Rng } from "../../map/num";
import { faceOf, PAINTS, SIGNS, shortly, timesShort } from "./look";
import { NEWS, type News, newsNow, newsText } from "./news";
import { cameOf, colourSays, coloursText, stayText } from "./words";

const nameAt = (seat: number) => ["Ann", "Bob", "Cat"][seat] ?? "Somebody";
const NOW = { nameAt, ready: false, turns: false };
const sits = { sum: 0, mates: [] };

function at<V extends ColoursView | StayView>(table: WheelTable, many: number) {
  for (let k = 0; k < many; k++) table.sit(k);
  return {
    table,
    view: (seat = 0) => ({ ...sits, ...table.view(seat) }) as unknown as V & View,
    ask: (seat: number, what: number, much = 0) => table.ask(seat, what, much, 1e5),
    swing(seat: number) {
      const { n, hangs } = table.view(seat) as unknown as V;
      table.throws(seat, n + 1, handOf(1.3, hangs));
    },
    ends() {
      for (let k = 0; k < 900 && (table.view(0) as unknown as V).phase === "turns"; k++) {
        table.step(0.02);
      }
    },
  };
}
const colours = (many: number, seed = 5) =>
  at<ColoursView>(new FiveColours(new House(1, FREE), new Rng(seed, 2)) as never, many);
const stay = (many: number, seed = 5) =>
  at<StayView>(new StayOn(new House(2, FREE), new Rng(seed, 2), "casino") as never, many);

describe("on a wedge", () => {
  test("money fits in hardly any room, and is never more than it is", () => {
    const all = [0.4, 55, 137.5, 999.99, 1000, 1290, 9999, 12_345, 100_000].map(shortly);
    expect(all).toEqual(["$0", "$55", "$137", "$999", "$1K", "$1.2K", "$9.9K", "$12K", "$100K"]);
    expect([1.1, 1.499, 2, 9.94, 9.96, 24].map(timesShort)).toEqual([
      ...["×1.1", "×1.5", "×2", "×9.9", "×10", "×24"],
    ]);
  });
  test("five colours: each has its own number and its own sign", () => {
    const face = faceOf(colours(1).view(), 0);
    expect(face).toHaveLength(WEDGES);
    expect(PAINTS.length).toBeGreaterThanOrEqual(COLOURS.length);
    for (const [k, { text, sign, colour }] of face.entries()) {
      const c = RING[k] as number;
      expect([text, sign, colour]).toEqual([`×${COLOURS[c]?.times}`, c, PAINTS[c]?.[0]]);
    }
    expect(new Set(SIGNS).size).toBe(COLOURS.length);
  });
  test("stay on: what your money becomes, or how many times as much when you have nothing on it", () => {
    const { view } = stay(1);
    const [plain, own] = [faceOf(view(), 0), faceOf(view(), 100)];
    expect(plain.filter((w) => w.text === "✕")).toHaveLength(redsOf(view().wedges));
    expect(new Set(plain.map((w) => w.text))).toEqual(new Set(["✕", "×1.1", "×1.5", "×2", "×2.8"]));
    expect(new Set(own.map((w) => w.text))).toEqual(new Set(["✕", "$110", "$150", "$200", "$280"]));
    // Every kind has a colour of its own.
    expect(new Set(own.map((w) => w.colour)).size).toBe(5);
  });
});

test("five colours: from the first chip to what it brought", () => {
  const t = colours(2);
  const says = (seat = 0, more = {}) => {
    const v = t.view(seat);
    const sum = v.mine.reduce((all, [, much]) => all + much, 0);
    return coloursText(v, { ...NOW, sum, ...more });
  };
  expect(says()).toBe("Tap a colour to bet");
  t.ask(0, FIELD, 50);
  expect(says()).toBe("$50 on it");
  expect(coloursText({ ...t.view(), others: [] }, { ...NOW, sum: 50 })).toBe("$50 on it. Swing!");
  expect(colourSays(0, 50, t.view(1), nameAt)).toBe(
    "Coin, 2 times your money, on 12 of 24, you have $50 on it, Ann has $50",
  );
  t.ask(0, GO);
  expect(says(0, { ready: true })).toBe("Waiting for Bob");
  t.ask(1, GO);
  t.table.step(0.02);
  expect([says(0), says(1)]).toEqual(["It's yours. Swing it!", "Ann swings it"]);
  t.swing(0);
  expect([says(0), cameOf(t.view())]).toEqual(["No more bets", null]);
  t.ends();
  const came = cameOf(t.view()) as number;
  expect(came).toBe(RING[t.view().roll?.drawn?.wedge ?? 0]);
  const { name } = COLOURS[came] as (typeof COLOURS)[number];
  expect(says(0)).toBe(came === 0 ? "Coin! You win $50" : `${name}. You lose $50`);
  // Who had nothing on it only hears what came.
  expect(says(1)).toBe(`${name}!`);
  // Nothing about the end before everybody can see it, also when the page knows it already.
  expect(says(0, { turns: true })).toBe("No more bets");
});

test("stay on: every line of it, for who is on and for who looks", () => {
  const said = new Set<string>();
  for (let seed = 1; seed <= 14; seed++) {
    const t = stay(2, seed);
    const says = (seat: number, more = {}) => {
      const text = stayText(t.view(seat), { ...NOW, ...more });
      expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
      // It has to fit on one line of a phone.
      expect(text.length, text).toBeLessThan(42);
      said.add(text.replace(/\$[\d,.]+/g, "$"));
      return text;
    };
    expect(says(0)).toBe("How much do you put on it?");
    t.ask(0, FIELD, 100);
    says(0);
    t.ask(0, GO);
    says(0, { ready: true });
    t.ask(1, GO);
    t.table.step(0.02);
    for (let n = 0; n < 30 && t.view().phase !== "bet"; n++) {
      says(0);
      says(1);
      if (t.view().phase === "swing") t.swing(0);
      says(0, { turns: true });
      says(1, { turns: true });
      t.ends();
      says(0);
      says(1);
      if (t.view().phase === "told") break;
      t.ask(0, t.view().run > 2 ? TAKE : GO);
      says(0, { ready: true });
      t.table.step(0.02);
    }
    if (t.view().phase === "bet") {
      says(0);
      expect(t.ask(0, AGAIN, 100)).toBe(100);
    }
  }
  for (const line of [
    ...["$ on it", "Waiting for Bob", "It's yours. Swing it!", "Anything but red", "Red!"],
    ...["You just look now", "Ann is still on", "You have $ now. Once more?", "Once more!"],
    ...["Red! You lose $", "You take $: +$"],
  ]) {
    expect([...said], line).toContain(line);
  }
});

test("who is new: one thing at a time, only when it is there to do, and never again", () => {
  const knows: News[] = [];
  const now = (t: ReturnType<typeof stay> | ReturnType<typeof colours>) => {
    const v = t.view();
    const news = newsNow(knows, v, v.swings);
    if (news) {
      const [first, rest] = newsText(news, v);
      expect(first.length + rest.length).toBeLessThan(90);
      knows.push(news);
    }
    return news;
  };
  const t = colours(1);
  expect(now(t)).toBe("colour");
  expect(now(t)).toBeNull();
  t.ask(0, FIELD, 10);
  expect(now(t)).toBe("swing");
  t.swing(0);
  expect(now(t)).toBeNull();
  for (let seed = 1; !knows.includes("choose"); seed++) {
    const s = stay(1, seed);
    if (seed === 1) expect(now(s)).toBe("bet");
    s.ask(0, FIELD, 50);
    expect(now(s)).toBeNull();
    s.swing(0);
    s.ends();
    if (s.view().phase === "choose") expect(now(s)).toBe("choose");
  }
  expect([...knows].sort()).toEqual([...NEWS].sort());
});
