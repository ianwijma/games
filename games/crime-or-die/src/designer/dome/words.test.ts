/** What the tables with a dome say: always the truth, short enough for a phone, and every tip only when it is there to do. */
import { chanceOn, FIELDS, gives } from "@games/tumble/sicbo";
import { describe, expect, test } from "vitest";
import { FIELD, GO } from "../../casino/board";
import {
  BELIEVE,
  DOUBT,
  type DomeTable,
  HIGHER,
  HOLD,
  IN,
  LIFT,
  LOWER,
  SHAKE,
  sum,
  TAKE,
  timed,
} from "../../casino/dome";
import { Liar, sayOf } from "../../casino/domeliar";
import type { LiarView } from "../../casino/domeliarview";
import { OpenUp } from "../../casino/domeopen";
import type { OpenView } from "../../casino/domeopenview";
import { Streak } from "../../casino/domestreak";
import type { StreakView } from "../../casino/domestreakview";
import { FREE, House } from "../../casino/house";
import type { DomeTableView } from "../../casino/table";
import { Rng } from "../../map/num";
import { NEWS, type News, newsNow, newsText, placeOf } from "./news";
import { canBe, fieldName, fieldSays, liarText, openText, paysText, streakText } from "./words";

const nameAt = (seat: number) => ["You", "Samantha", "Jo"][seat] ?? "?";
/** So many letters fit on a phone, and beside the clock. */
const [FITS, BESIDE] = [43, 36] as const;

/** Everything that three people hear and see in a long evening, whatever they do. */
function evening(way: "open" | "streak" | "liar", many: number, seed: number) {
  const house = new House(way === "open" ? 2 : way === "streak" ? 1 : 0, FREE);
  const Kind = { open: OpenUp, streak: Streak, liar: Liar }[way];
  const table = new Kind(house, new Rng(seed, 2)) as DomeTable;
  const rng = new Rng(seed, 9);
  for (let s = 0; s < many; s++) table.sit(s);
  const seen: { view: DomeTableView; looked: boolean }[] = [];
  const view = (s: number) => ({ ...table.view(s), sum: 0, mates: [] }) as DomeTableView;
  for (let k = 0; k < 2500; k++) {
    const s = rng.int(many);
    const v = view(s);
    const ask = (what: number, much = 0) => table.ask(s, what, much, 1e5);
    const now = (what: number) => ask(timed(what, v));
    if (rng.int(3) > 0) now([SHAKE, HOLD, LIFT][rng.int(3)] as number);
    else if (v.way === "open") {
      ask(FIELD + rng.int(FIELDS), rng.int(2) ? (v.chips[0] as number) : 0);
      if (rng.int(4) === 0) now(TAKE);
      ask(GO);
    } else if (v.way === "streak") {
      if (v.pot === 0) ask(FIELD, v.chips[1] as number);
      else now([HIGHER, LOWER, TAKE][rng.int(3)] as number);
      ask(GO);
    } else if (v.phase === "bet") ask(IN, v.stake || 25);
    else if (v.mine) now(sayOf(Math.min(18, v.bar + 1 + rng.int(4)), rng.int(3)));
    else now(rng.int(2) ? BELIEVE : DOUBT);
    table.step(0.1 + rng.int(15) / 10);
    const looked = rng.int(2) === 0;
    for (let at = 0; at < many; at++) seen.push({ view: view(at), looked });
  }
  return seen;
}
const textOf = (t: DomeTableView, looked: boolean, ready: boolean): string => {
  if (t.way === "open") return openText(t, { nameAt, ready });
  if (t.way === "streak") return streakText(t, { nameAt, ready });
  return liarText(t, { nameAt, ready, looked });
};

describe("the line below the dome", () => {
  test("fits on a phone and has no holes in it, whatever happens", () => {
    for (const way of ["open", "streak", "liar"] as const) {
      const said = new Set<string>();
      for (const many of [1, 3]) {
        for (const { view, looked } of evening(way, many, 5 + many)) {
          const text = textOf(view, looked, "ready" in view && view.ready === true);
          said.add(text);
          expect(text).not.toMatch(/NaN|undefined|null|Infinity|\?\?/);
          expect(text.length, text).toBeLessThanOrEqual(view.left === null ? FITS : BESIDE);
        }
      }
      expect(said.size, way).toBeGreaterThan(25);
    }
  });

  test("a view never holds a number that lies under a closed dome", () => {
    for (const way of ["open", "streak"] as const) {
      for (const { view } of evening(way, 2, 3)) {
        if (view.phase === "bet" || view.phase === "guess") expect(view.next).toBeNull();
        expect(view.mine).toBeNull();
      }
    }
    for (const { view } of evening("liar", 3, 3)) {
      const t = view as LiarView;
      if (t.mine) expect(t.turn).toBe(t.seat);
    }
  });
});

describe("a field", () => {
  test("says what it brings at least, before every die", () => {
    const every = [1, 2, 3, 4, 5, 6];
    for (let field = 0; field < FIELDS; field++) {
      for (const opened of [[], [4], [6, 1]]) {
        const { worth, part } = chanceOn(field, opened);
        if (part === 0) continue;
        const rest = 3 - opened.length;
        const ends = Array.from({ length: 6 ** rest }, (_, k) => [
          ...opened,
          ...Array.from({ length: rest }, (_, d) => every[Math.floor(k / 6 ** d) % 6] as number),
        ]);
        const wins = ends.map((d) => gives(field, d) / worth).filter((n) => n > 0);
        const text = paysText(field, opened);
        const least = Math.min(...wins);
        expect(Number(text.replace(/[×+]/g, "")), text).toBeCloseTo(least, least < 9.95 ? 0.9 : 0);
        expect(text.endsWith("+"), text).toBe(Math.max(...wins) > least + 1e-9);
        expect(canBe(field, opened, 100)).toContain(
          `$${Math.round(100 * least).toLocaleString("en")}`,
        );
      }
    }
  });
  test("has a name of its own, and says what lies there", () => {
    const names = Array.from({ length: FIELDS }, (_, f) => fieldName(f));
    expect(new Set(names).size).toBe(FIELDS);
    const [view] = evening("open", 2, 1);
    const t: OpenView = {
      ...(view?.view as OpenView),
      ...{ opened: [], field: 0, pot: 50 },
      others: [{ seat: 1, field: 0, pot: 25, ready: false, gain: 0 }],
    };
    expect(fieldSays(0, t, nameAt)).toBe(
      "Small, 3 to 10, 2 times your money, $50 of yours, $25 of Samantha",
    );
    expect(fieldSays(2, { ...t, opened: [6] }, nameAt)).toBe("3 in all, cannot come any more");
  });
});

describe("somebody new", () => {
  test("hears everything once, and only when it is there to do", () => {
    const heard = new Set<News>();
    for (const way of ["open", "streak", "liar"] as const) {
      const knows: News[] = [];
      for (const { view: t, looked } of evening(way, 1, 4)) {
        const mine = (t.judge ?? t.turn) === t.seat;
        const shakes = t.phase === "shake" && t.turn === t.seat;
        const lifts = (t.phase === "open" && mine) || (t.phase === "look" && mine && !looked);
        const news = newsNow(knows, t, { shakes, lifts, looked });
        if (!news) continue;
        expect(knows).not.toContain(news);
        if (news === "shake") expect(shakes).toBe(true);
        if (news === "lift") expect(lifts).toBe(true);
        if (news === "take") expect((t as StreakView).pot).toBeGreaterThan(0);
        if (news === "move") expect((t as OpenView).pot).toBeGreaterThan(0);
        if (news === "say") expect(sum((t as LiarView).mine ?? [])).toBeGreaterThan(2);
        for (const text of newsText(news, t)) expect(text).not.toMatch(/NaN|undefined|null/);
        expect(placeOf(news)).toBeTruthy();
        knows.push(news);
        heard.add(news);
      }
      expect(
        newsNow(NEWS, evening(way, 1, 4)[0]?.view as DomeTableView, {
          ...{ shakes: true, lifts: true, looked: true },
        }),
      ).toBeNull();
    }
    expect([...heard].sort()).toEqual([...NEWS].sort());
  });
});
