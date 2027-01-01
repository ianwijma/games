/**
 * What lies on the street as the page of a player has it: what somebody does with a bag goes up as a report, and what is to be seen of that
 * at once. Which news brings a bag back is in `room/pagepieces-sea.test.ts`, and two players in a real city are in `bags.test.ts`.
 */
import { expect, test } from "vitest";
import { withQuays } from "../../map/quays";
import type { Drop } from "../../play/drop";
import { HERE, near, pierCity, quiet } from "../../room/testnear";
import { Page } from "../../room/testroom";
import { packNear } from "../../room/wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));
const bag = (id: number) => ({ id, what: "cash" as const, ...near(id, 1), h: 0 });
/** Three things lie round them. */
function open() {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet()).text, "", []);
  const { mirror, me } = page;
  const hears = (ack: number) =>
    mirror.hear(100.1 + ack / 10, quiet({ ack, drops: [bag(4), bag(5), bag(6)] }));
  hears(0);
  const lies = () => mirror.systems.finds.all.map((d) => d.id);
  const says = () => mirror.controls([60, 40]).r;
  return { mirror, me, hears, lies, says };
}

test("a bag that they pick up is gone here at once, and everything else stays", () => {
  const { mirror, me, hears, lies, says } = open();
  expect(lies()).toEqual([4, 5, 6]);
  mirror.systems.finds.picksUp(me, mirror.systems.finds.all[1] as Drop);
  expect(lies()).toEqual([4, 6]);
  mirror.systems.finds.picksUp(me, mirror.systems.finds.all[0] as Drop);
  expect(lies()).toEqual([6]);
  expect(says()).toEqual([
    ["grab", 5],
    ["grab", 4],
  ]);
  // Each stays away until the town knows its own report. Then it is the town that says what lies there.
  hears(0);
  expect(lies()).toEqual([6]);
  hears(1);
  expect(lies()).toEqual([5, 6]);
  hears(2);
  expect(lies()).toEqual([4, 5, 6]);
});

test("a bag that they put down themselves is not lost, and it only lies there when the town says so", () => {
  const { mirror, me, lies, says } = open();
  mirror.systems.finds.leaveBag(me, 70, 1, 2);
  expect(mirror.paid).toBe(1);
  mirror.systems.finds.leaveBag(me, 70, 3, 4, true);
  // News about their money from before this one is old.
  expect(mirror.paid).toBe(2);
  mirror.systems.finds.rob("bo");
  expect(mirror.paid).toBe(2);
  expect(says()).toEqual([
    ["bag", 1, 2, false],
    ["bag", 3, 4, true],
    ["rob", "bo"],
  ]);
  expect(lies()).toEqual([4, 5, 6]);
});

test("where the bags lie is what the town said, and not what lies close by", () => {
  const { mirror, lies } = open();
  expect(mirror.systems.finds.marks).toEqual([]);
  const marks = [
    { id: 9, x: 1, y: 2, much: 30, mine: true },
    { id: 8, x: 3, y: 4, much: 50, mine: false },
  ];
  mirror.hear(100.2, quiet({ bags: marks }));
  expect(mirror.systems.finds.marks).toEqual(marks);
  expect(lies()).toEqual([]);
});
