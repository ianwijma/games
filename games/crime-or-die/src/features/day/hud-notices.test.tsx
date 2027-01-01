// @vitest-environment jsdom
/**
 * What the day says by itself at the top of the screen, and when: one line at a time, and each of them once. What the other parts say of
 * something that happened: `room/notices.test.tsx`.
 */
import { beforeEach, describe, expect, test } from "vitest";
import type { Run } from "../../play/run";
import type { Says } from "../../room/boardpart";
import type { RoomPage } from "../../room/page";
import type { TownEvent } from "../../room/wire";
import { useNotices } from "./hud-notices";
import { nameOf, onScreen, runOf } from "./testscreen";

const screen = onScreen();
const { draws, wait } = screen;

/** Of a page how late it is, who it is, and whether everybody sees their cash. */
const page = { me: "ann" } as unknown as {
  now: number;
  world: { loaded: boolean } | null;
  onNews: RoomPage["onNews"];
};
beforeEach(() => {
  Object.assign(page, { now: 1000, world: { loaded: false }, onNews: null });
});
const SAYS: Says = {
  left: ({ id }, { name, run, page }) => ({
    ...{ key: `left ${id}`, title: `${name(id)} left` },
    about: `on day ${run?.day ?? "none"} at ${page.now}`,
  }),
  // Of this one there is something to say only now and then.
  banked: ({ by, much }, { name }) =>
    much > 0 ? { key: `bank ${by} ${much}`, title: name(by), about: "" } : null,
};
let shown: ReturnType<typeof useNotices> = null;
type Given = { on?: typeof page | null; names?: (id: string) => string; says?: Says };
function Shows({ run, on = page, names = nameOf, says = SAYS }: Given & { run: Run | null }) {
  shown = useNotices(on as unknown as RoomPage | null, run, names, says);
  return null;
}
const shows = (run: Run | null, more: Given = {}) => {
  draws(<Shows run={run} {...more} />);
  return shown;
};
const tells = (e: TownEvent) => {
  screen.does(() => page.onNews?.(e));
  return shown;
};
const title = () => shown?.title ?? null;
/** So many looks at the clock later, with the clock of the city at `now`. */
const looks = (now: number, much = 1) => {
  page.now = now;
  wait(400 * much);
  return title();
};

describe("a day begins", () => {
  test("first they are inside, and then the clock starts: with what to bring, each day anew", () => {
    expect(shows(runOf({ until: 0 }))).toEqual({
      ...{ key: "morning 2", title: "Day 2" },
      about: "The clock starts when the first of you goes out",
    });
    expect(shows(runOf())).toEqual({
      ...{ key: "day 2", title: "Day 2 begins" },
      about: "Bring $7,500 to the bank before 23:00",
    });
    // What else of the run changes is no news.
    const before = shown;
    expect(shows(runOf({ banked: 400, yes: ["bo"] }))).toBe(before);
    expect(shows(runOf({ day: 3, until: 0, crew: 1 }))).toEqual({
      ...{ key: "morning 3", title: "Day 3", about: "The clock starts when you go out" },
    });
    expect(shows(runOf({ day: 3, quota: 10_000 }))).toMatchObject({
      ...{ key: "day 3", about: "Bring $10,000 to the bank before 23:00" },
    });
  });

  test("a friend comes in while they are inside: then it is another one who goes first, or more to bring", () => {
    shows(runOf({ until: 0, crew: 1 }));
    expect(shows(runOf({ until: 0, crew: 2 }))?.about).toMatch(/the first of you/);
    shows(runOf());
    expect(shows(runOf({ quota: 9000 }))?.about).toMatch(/\$9,000/);
  });
});

test("it is night: how much there is, of that day", () => {
  const report = (banked: number) => ({ banked }) as Run["report"];
  shows(runOf());
  expect(shows(runOf({ phase: "night", report: report(8100) }))).toEqual({
    ...{ key: "night 2", title: "Day 2 done", about: "$8,100 in the bank. Go shopping!" },
  });
  shows(runOf({ day: 3, report: report(8100) }));
  expect(shows(runOf({ day: 3, phase: "night", report: report(9200) }))).toEqual({
    ...{ key: "night 3", title: "Day 3 done", about: "$9,200 in the bank. Go shopping!" },
  });
  expect(shows(runOf({ day: 4, phase: "night" }))?.about).toMatch(/^\$0 in/);
});

test("while they vote and when it is over nothing stands there", () => {
  shows(runOf());
  for (const phase of ["wait", "over"] as const) {
    expect(shows(runOf({ phase, until: 0 })), phase).toBeNull();
  }
  // Without days it is only what happens in the city.
  expect(shows(null)?.key).toBe("day 2");
});

describe("the day is almost over", () => {
  test("everybody hears that two minutes before, once, and the next day again", () => {
    shows(runOf());
    expect(looks(1479.9)).toBe("Day 2 begins");
    page.now = 1480;
    wait(399);
    expect(title()).toBe("Day 2 begins");
    wait(1);
    expect(shown).toEqual({
      ...{ key: "late 2", title: "Two minutes left" },
      about: "What is not in the bank by then is lost",
    });
    // What comes after it stays.
    tells({ k: "left", id: "bo" });
    expect(looks(1500, 5)).toBe("Bo left");
    shows(runOf({ phase: "night" }));
    shows(runOf({ day: 3, since: 2000, until: 2600 }));
    expect(looks(2479)).toBe("Day 3 begins");
    expect(looks(2481)).toBe("Two minutes left");
    expect(shown?.key).toBe("late 3");
  });

  test("who comes in for the last minute and a half does not", () => {
    page.now = 1510.1;
    shows(runOf());
    expect(looks(1510.1)).toBe("Day 2 begins");
    expect(looks(1511, 9)).toBe("Day 2 begins");
    screen.gone();
    page.now = 1510;
    shows(runOf());
    expect(looks(1510)).toBe("Two minutes left");
  });

  test("as long as the clock stands still there is no such moment, and it goes by the day as it is now", () => {
    shows(runOf({ until: 0 }));
    expect(looks(1590)).toBe("Day 2");
    page.now = 1600;
    shows(runOf({ until: 2200 }));
    expect(looks(1600)).toBe("Day 2 begins");
    // A cheat puts the end closer.
    shows(runOf({ until: 1715 }));
    expect(looks(1600)).toBe("Two minutes left");
  });
});

describe("everybody sees their cash", () => {
  const full = (is: boolean, now: number) => {
    page.world = { loaded: is };
    return looks(now);
  };
  test("once their bag is too full, and not again for a minute", () => {
    shows(runOf());
    page.world = { loaded: true };
    wait(399);
    expect(title()).toBe("Day 2 begins");
    wait(1);
    expect(shown).toEqual({
      ...{ key: "full 1000", title: "Everybody sees your cash" },
      about: "On foot the police see you sooner. Drive, or go to a bank",
    });
    const first = shown;
    // A few dollars less, and more again.
    full(false, 1030);
    full(true, 1060);
    expect(shown).toBe(first);
    full(false, 1060.3);
    full(true, 1060.6);
    expect(shown?.key).toBe("full 1061");
    // It stays full, and that is no news.
    tells({ k: "left", id: "bo" });
    expect(full(true, 1300)).toBe("Bo left");
  });

  test("not when it was full already, when they came in or when the day began", () => {
    page.world = { loaded: true };
    shows(runOf());
    expect(looks(1100, 3)).toBe("Day 2 begins");
    page.world = null;
    expect(looks(1200)).toBe("Day 2 begins");
    expect(full(true, 1201)).toBe("Everybody sees your cash");
  });

  test("only by day", () => {
    shows(runOf({ phase: "night" }));
    expect(full(true, 1001)).toBe("Day 2 done");
  });
});

describe("what happened in the city", () => {
  test("stands there until the next one, whoever of the two said it", () => {
    shows(runOf());
    expect(tells({ k: "left", id: "bo" })).toEqual({
      ...{ key: "left bo", title: "Bo left", about: "on day 2 at 1000" },
    });
    expect(tells({ k: "left", id: "ann" })?.title).toBe("You left");
    expect(tells({ k: "banked", by: "bo", much: 5 })?.title).toBe("Bo");
    // Nothing to say, and nobody who says it: the last one stays.
    expect(tells({ k: "banked", by: "bo", much: 0 })?.key).toBe("bank bo 5");
    expect(tells({ k: "constructor" } as unknown as TownEvent)?.key).toBe("bank bo 5");
    shows(runOf({ phase: "night" }));
    expect(title()).toBe("Day 2 done");
  });

  test("with the day and the names of that moment", () => {
    shows(runOf());
    page.now = 1234;
    shows(runOf({ day: 3 }), { names: () => "Robert" });
    expect(tells({ k: "left", id: "bo" })).toMatchObject({
      ...{ title: "Robert left", about: "on day 3 at 1234" },
    });
    shows(null);
    expect(tells({ k: "left", id: "cy" })?.about).toMatch(/^on day none/);
  });

  test("nobody listens before there is a page, nor after the screen is gone", () => {
    shows(runOf(), { on: null });
    expect([page.onNews, title()]).toEqual([null, "Day 2 begins"]);
    wait(5000);
    shows(runOf());
    expect(page.onNews).not.toBeNull();
    const other = { ...page, onNews: null };
    shows(runOf(), { on: other });
    expect([page.onNews, other.onNews === null]).toEqual([null, false]);
    screen.gone();
    expect(other.onNews).toBeNull();
  });
});
