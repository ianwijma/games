/** Who is in a shop when something happens there that nobody looks at, in real buildings. */
import { expect, test, vi } from "vitest";
import type { House } from "../map/finder";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { civicsOf } from "../shops/civic";
import { type Company, shopId } from "../shops/company";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import { unitsOf } from "../shops/units";
import { companyOf } from "./companyof";
import type { Guest } from "./guest";
import { policeTown } from "./testpolice";
import { PLAIN } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const TOWN = policeTown(city);

/** A town where nothing is gone, and nobody who plays in it. */
function real() {
  vi.restoreAllMocks();
  const { town, flow } = TOWN;
  town.guests.length = 0;
  town.stands.taken.clear();
  const own = (u: Unit) => companyOf(town, u, shopId(hashText(u.key)));
  return { town, flow, own };
}
/** All that there is to know of them, as text: where they stand, what they wait for, and what they do there. */
const spots = ({ people }: Company) => people.map((p) => JSON.stringify(p));

test("who is in a shop, the first page that knows it says", () => {
  const { town, own } = real();
  const [u] = civicsOf(city) as [Unit];
  const id = shopId(hashText(u.key));
  const place = {} as Company;
  const asked: [string, number][] = [];
  const guest = (name: string, knows: Company | null) =>
    ({
      knows(n: number) {
        asked.push([name, n]);
        return knows;
      },
    }) as unknown as Guest;
  // One has no page at all, such as somebody of the army.
  town.guests.push({} as Guest, guest("ann", null), guest("bob", place), guest("cat", null));
  expect(own(u)).toBe(place);
  expect(asked).toEqual([
    ["ann", id],
    ["bob", id],
  ]);
});

test("when no page knows it, they are where everybody finds them who comes in first", () => {
  const { town, own } = real();
  const [house] = [...town.flow.finder.everyHouse()].filter((h) =>
    unitsOf(city, h).some((u) => !u.mall),
  );
  const [u] = unitsOf(city, house as House).filter((o) => !o.mall) as [Unit];
  const steps = vi.spyOn(Inside.prototype, "step");
  const place = own(u) as Inside;
  expect(steps).not.toHaveBeenCalled();
  expect(place.taken).toBe(town.stands.taken);
  expect(place.people.length).toBeGreaterThan(0);
  expect(spots(place)).toEqual(spots(new Inside(u, roomOf(u))));
});

test("who has a round is somewhere on it, by the clock", () => {
  const { flow, own } = real();
  const u = civicsOf(city).find((o) => (roomOf(o).halls?.crew ?? []).length > 0) as Unit;
  const seen = new Set<string>();
  const { hour, now } = flow;
  for (const at of [3, 11]) {
    Object.assign(flow, { hour: at, now: now + at * 100 });
    const first = new Inside(u, roomOf(u));
    first.step(0, null, flow.now, flow.hour);
    expect(spots(own(u))).toEqual(spots(first));
    seen.add(JSON.stringify(spots(first)));
  }
  seen.add(JSON.stringify(spots(new Inside(u, roomOf(u)))));
  Object.assign(flow, { hour, now });
  expect(seen.size).toBe(3);
});
