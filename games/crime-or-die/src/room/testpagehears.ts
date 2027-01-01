/** For the tests of what a page does with a message, `pagehears*.test.ts`: the page of somebody out at sea, that hears what the test says. */
import { FLEET } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import type { Loose } from "../play/loose";
import { car, carLook, HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { type Near, packNear } from "./wire";

export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const numberOf = (name: string) => FLEET.findIndex((v) => v.name === name);

/** A sea with a page on it for one test file: call it once, at the top. */
export function onPage() {
  const city = withQuays(pierCity(HERE.x + 20, HERE.y));
  const [LORRY, CAB, YACHT, CRATE] = ["goliard", "cab", "tax-haven", "steelbox1"].map(numberOf) as [
    ...[number, number, number, number],
  ];

  /** The page of somebody out at sea at 100 seconds. From then on it hears exactly what a test says, without the rounding of the wire. */
  function open(first: Partial<Near> = {}) {
    const page = new Page("ann", city);
    page.hears(100, 100, packNear(quiet(first)).text, "", []);
    const { mirror, me, flow } = page;
    const shows = (now: number) =>
      flow.advance(now, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
    shows(100);
    const hears = (t: number, more: Partial<Near> = {}) => mirror.hear(t, quiet(more));
    const says = () => mirror.controls([60, 40]);
    const numbered = (id: number) => must(mirror.numbered(id));
    const knows = (c: Loose) => must(mirror.cars.get(c));
    /** One that this page took loose itself, so the town has no number for it yet. */
    const pulls = (vehicle = LORRY, from = "") =>
      mirror.free(must(FLEET[vehicle]), [1, 2, 3], 0.5, HERE.x + 5, HERE.y, 0, from);
    /** They get in, as `World` does that. */
    const drives = (c: Loose) => {
      mirror.board(me, c);
      me.hero.car = c;
    };
    return { page, mirror, me, flow, shows, hears, says, numbered, knows, pulls, drives };
  }
  type Own = ReturnType<typeof open>;
  /** Two cars, 7 and 8, with nobody in them. */
  const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0, mates: 0 }) }));
  /** What they said since, by its name. */
  const words = ({ says }: Own) => says().r.map(([k]) => k);
  return { city, LORRY, CAB, YACHT, CRATE, open, cars, words };
}
