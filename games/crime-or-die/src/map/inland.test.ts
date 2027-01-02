/** What a town in the middle of a land has without water: places to go, and nothing that needs a sea. Its edge and gates: `fieldedge.test.ts`. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { dryWords, needsSea, zoneLabel } from "./inland";
import { hash } from "./num";
import { ZONE_LABELS, ZONES } from "./settings";
import { awkwardGates, evenGates, townSettings } from "./testing/testtown";
import { THEMES } from "./themes";
import type { TownGate } from "./towngate";
import { type Island, type PlaceKind, SPOT } from "./types";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const made = new Map<string, Island>();
/** A town is made once for this file. */
function townOf(km: number, seed: string, gates: TownGate[]): Island {
  const old = made.get(seed);
  if (old) return old;
  const [town] = makeCity(townSettings(km, seed, gates)).islands;
  if (!town) throw new Error("No town");
  made.set(seed, town);
  return town;
}
// The next test file runs in the same process.
afterAll(() => made.clear());

const towns = [
  ...[1, 2, 3, 4].map((k) => [3, `field-${k}`, evenGates(k, 3)] as const),
  ...[5, 6].map((k) => [5.5, `field-${k}`, evenGates(k, 5.5)] as const),
  ...[1, 2, 3, 4].map((k) => [3, `gates-${k}`, awkwardGates(hash(k, 1, 1, 1), 3)] as const),
];
const placesOf = (town: Island, kind: PlaceKind) => town.places.filter((p) => p.kind === kind);

describe.each(towns)("a town of %s km in the middle of a land, %s", (km, seed, gates) => {
  test("has two safehouses in a street, without a jetty", () => {
    const town = townOf(km, seed, [...gates]);
    const homes = placesOf(town, "safehouse");
    expect(homes).toHaveLength(2);
    expect(placesOf(town, "jetty")).toEqual([]);
    expect(town.spotKind).not.toContain(SPOT.waterdoor);
    // Not on top of each other, and both within reach of the middle.
    const [a, b] = homes as [(typeof homes)[0], (typeof homes)[0]];
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(500);
    for (const { x, y } of homes) expect(Math.hypot(x - town.x, y - town.y)).toBeLessThan(2500);
  });

  test("has a bank near every gate, as long as there are banks left", () => {
    const town = townOf(km, seed, [...gates]);
    const banks = placesOf(town, "bank");
    const near = gates.map((g) => Math.min(...banks.map((b) => Math.hypot(b.x - g.x, b.y - g.y))));
    // The first one is downtown.
    const many = Math.min(gates.length, banks.length - 1);
    expect(near.filter((far) => far < 900).length, near.join()).toBeGreaterThanOrEqual(many);
  });

  test("has no lighthouse, and nothing in it is called after the water", () => {
    const town = townOf(km, seed, [...gates]);
    expect(town.spotKind).not.toContain(SPOT.lighthouse);
    const themes = town.districts.flatMap((d) => THEMES[d.theme] ?? []);
    expect(themes.filter(needsSea)).toEqual([]);
    const words = town.labels.flatMap(({ text, sub = "" }) => [text, sub]).join("\n");
    expect(words).not.toMatch(
      /\b(Island|Point|Reach|Holm|Sound|Bay|Haven|Wharf|Quays|Landing|Slip|Docks?|Basin|port|waterfront)\b/,
    );
  });
});

describe("what needs a sea", () => {
  test("is every theme with a lighthouse, and four in all", () => {
    for (const t of THEMES) if (t.landmark === "lighthouse") expect(needsSea(t), t.name).toBe(true);
    // A theme that gets another name would come back in such a town.
    expect(THEMES.filter(needsSea)).toHaveLength(4);
  });

  test("leaves words for every theme that stays", () => {
    for (const t of THEMES) expect(dryWords(t.words.split(" ")).length, t.name).toBeGreaterThan(1);
    expect(dryWords(["Customs", "Wharf", "Quarter"])).toEqual(["Customs", "Quarter"]);
  });

  test("gives a zone another name only there", () => {
    for (const zone of ZONES) expect(zoneLabel(zone)).toBe(ZONE_LABELS[zone]);
    expect(zoneLabel("waterfront", true)).toBe("Old town");
    expect(zoneLabel("suburbs", true)).toBe("Suburbs");
    // On the map a district without a theme is called after its zone.
    const plain = { ...townSettings(3, "field-1", evenGates(1, 3)), "district-themes": 0 };
    const said = makeCity(plain).islands[0]?.labels.map(({ sub }) => sub);
    expect(said).toEqual(expect.arrayContaining(["Old town", "Industry"]));
    expect(said).not.toContain(ZONE_LABELS.waterfront);
  });
});
