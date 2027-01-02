/**
 * How much work the map maker does, in steps and not in seconds: how often every function and every piece of a loop runs. That number is
 * the same on a quick machine and on a slow one, so this can say what a clock cannot: **this change makes the map maker work harder.** A
 * wild island of 12 km once took over a minute, because every plant looked at every path, and no test saw it.
 *
 * **Red?** It says which file does more, and which functions in there do the most. Look for something that goes over all there is, where it
 * could look at what is close by (`Kept` in `nature.ts`, `NearLine`), or for `holds` where `holder` fits. Is the work worth it, such as for
 * something new on the map? Then store the numbers again, and say so in the pull request:
 * `PINS=write npx vitest run src/map/work.test.ts`, and then `npx biome format --write src/map/work.json`.
 *
 * V8 counts this by itself (`Profiler.startPreciseCoverage`), so there is nothing of it in the code of the game. **It is exact, but only for
 * code that has never run before.** After a while V8 makes one function of two, and then it no longer counts the small one. So the map maker
 * is made into one program first, in memory, as the site does it, and every world loads that anew.
 *
 * **What it does not see:** work inside of something that the browser brings itself. `fill`, `sort` or `slice` is one step, however long the
 * list is. And only one test in a process can count like this, because V8 has one count for all who ask.
 *
 * **The numbers in `work.json` were made with the Node that stands in there.** Node 24 and 26 differ by less than a thousandth of a percent.
 * Does this go red because Node went up, and not because of the map? Store them again with the new one, in that same pull request.
 */
import { Session } from "node:inspector/promises";
import { runInThisContext } from "node:vm";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Hollows } from "../traffic/hollows";
import type { Works } from "../traffic/works";
import type { Finder } from "./finder";
import type { makeCity } from "./generate";
import type { withQuays } from "./quays";
import type { defaults } from "./settings";
import { pinsIn, WRITES } from "./testpins";
import pins from "./work.json";

/** A file may do so many times what is stored, and so many steps more: a small one doubles easily, and nobody notices. */
const [MORE, SLACK] = [1.25, 200_000] as const;

/** Each is there for something: an ordinary city, wild land much bigger than the slider goes, and a lot of sea with ferries. */
const WORLDS = {
  "Dusk City": {},
  "a wild island of 8 km": { "island-count": 1, "hub-size": 1.5, "nature-island-size": 8 },
  "seven islands": { "island-count": 7, "hub-size": 2, "island-size-min": 1.7, airports: 0 },
};

interface Program {
  makeCity: typeof makeCity;
  withQuays: typeof withQuays;
  defaults: typeof defaults;
  Finder: typeof Finder;
  Hollows: typeof Hollows;
  Works: typeof Works;
}
const ENTRY = `
  export { makeCity } from "/src/map/generate.ts";
  export { withQuays } from "/src/map/quays.ts";
  export { defaults } from "/src/map/settings.ts";
  export { Finder } from "/src/map/finder.ts";
  export { Hollows } from "/src/traffic/hollows.ts";
  export { Works } from "/src/traffic/works.ts";
`;
/** The map maker as one file of code. */
async function bundled(): Promise<string> {
  const own = {
    name: "the map maker",
    resolveId: (id: string) => (id === "virtual:map" ? "\0map" : null),
    load: (id: string) => (id === "\0map" ? ENTRY : null),
  };
  const made = await build({
    ...{ configFile: false, logLevel: "error", plugins: [own] },
    build: {
      ...{ write: false, minify: false, target: "esnext", ssr: true },
      rollupOptions: { input: "virtual:map", output: { format: "cjs" } },
    },
  });
  const [file, ...others] = [made].flat().flatMap((one) => ("output" in one ? one.output : []));
  if (file?.type !== "chunk" || others.length > 0) throw new Error("It is not one file");
  return file.code;
}

type Steps = Record<string, number>;
const session = new Session();
let code = "";
/** Where the code of each file begins in there: the bundler writes a line above it. */
let begins: { file: string; from: number }[] = [];

/** What making one world takes, with its harbours and all that is at work there: by file, and by function in a file. */
async function stepsOf(settings: object): Promise<{ files: Steps; functions: Steps }> {
  const url = `the map maker, for ${JSON.stringify(settings)}`;
  const out = {};
  runInThisContext(code, { filename: url })(out);
  const { makeCity, withQuays, defaults, Finder, Hollows, Works } = out as Program;
  // Loading it is no work of the map maker.
  await session.post("Profiler.takePreciseCoverage");
  const city = withQuays(makeCity({ ...defaults(), ...settings }));
  for (const _ of new Works(city, new Finder(city), new Hollows(city)).work());
  const { result } = await session.post("Profiler.takePreciseCoverage");
  const [files, functions]: [Steps, Steps] = [{}, {}];
  for (const { functionName, ranges } of result.find((one) => one.url === url)?.functions ?? []) {
    const from = ranges[0]?.startOffset ?? 0;
    const { file } = begins.filter((one) => one.from <= from).at(-1) ?? { file: "" };
    // The program round all of it.
    if (!file) continue;
    const steps = ranges.reduce((sum, { count }) => sum + count, 0);
    const name = `${functionName || "one without a name"} in ${file}`;
    files[file] = (files[file] ?? 0) + steps;
    functions[name] = (functions[name] ?? 0) + steps;
  }
  return { files, functions };
}
/** With points between the thousands. */
const said = (n: number) => n.toLocaleString("en");

beforeAll(async () => {
  code = `((exports) => {${await bundled()}\n})`;
  begins = [...code.matchAll(/^\s*\/\/(?:#region)? src\/(\S+\.ts)$/gm)].map((m) => ({
    file: m[1] as string,
    from: m.index,
  }));
  if (begins.length < 50) throw new Error("The bundler marks its files in another way now");
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
});
// The next test file runs in the same process.
afterAll(async () => {
  await session.post("Profiler.stopPreciseCoverage");
  session.disconnect();
});

describe("the map maker does not work harder than it did", () => {
  const store = pinsIn(new URL("./work.json", import.meta.url));

  test.each(Object.entries(WORLDS))("%s", async (name, settings) => {
    const { files, functions } = await stepsOf(settings);

    // Who does little is not stored: that would only be more lines to read.
    const big = Object.entries(files).filter(([, steps]) => steps > SLACK);
    expect(big.length).toBeGreaterThan(5);
    if (WRITES) {
      store("Node", process.version);
      store(name, Object.fromEntries(big.sort(([a], [b]) => (a < b ? -1 : 1))));
      return;
    }
    const stored = (pins as unknown as Record<string, Steps>)[name] ?? {};
    const tooMuch = big.flatMap(([file, steps]) => {
      const was = stored[file] ?? 0;
      if (steps <= was * MORE + SLACK) return [];
      const most = Object.entries(functions)
        .filter(([one]) => one.endsWith(` in ${file}`))
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([one, own]) => `${one.split(" in ")[0]} ${said(own)}`);
      return [`${file}: ${said(steps)} steps, and it was ${said(was)}. Most: ${most.join(", ")}`];
    });
    expect(tooMuch, `Stored with Node ${pins.Node}, and this is ${process.version}`).toEqual([]);
  });
});
