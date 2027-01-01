/** For the tests of what a page holds of single features, `pagepieces*.test.ts`: the page of somebody out at sea, that hears what the test says. */
import { withQuays } from "../map/quays";
import { HERE, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { type Near, packNear } from "./wire";

export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** A sea with a page on it for one test file: call it once, at the top. */
export function onPage() {
  const city = withQuays(pierCity(HERE.x + 20, HERE.y));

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
    return { page, mirror, me, flow, shows, hears, says, numbered };
  }
  return { open };
}
