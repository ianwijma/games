// A tiny test file is cut, and then somebody makes a mistake in the pieces: the proof has to see each of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cut, problems } from "./cut-by-subject.mjs";

const OLD = `/** All about boats and cars. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity, type City } from "../map";
import { sail } from "./sail";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity("small");
const SIZES = [1, 2];
const near = (n: number) => expect.closeTo(n, 6);
/** One for all tests. */
const street = { city, cars: 0 };
function start() {
  street.cars = 0;
  return street;
}
let turn = 0;
beforeEach(() => {
  turn = 1;
});
const turned = () => turn + 1;

// --- Boats ---

test("a boat sails", () => {
  // As fast as it can.
  expect(sail(start().city)).toEqual(near(3));
  expect(turned()).toBe(2);
});
test("a boat sinks", () => expect(start().cars).toBe(0));

describe("cars", () => {
  const wheels = 4;
  beforeEach(() => void start());
  test("a car drives", () => {
    for (const size of SIZES) expect(size * wheels).toBeGreaterThan(3);
  });
  test.each([1, 2])("car %i brakes", (n) => expect(n + turned()).toEqual(near(n + 2)));
});
describe("people", () => {
  test("somebody walks", () => {
    const own: City = start().city;
    expect(own.size + (SIZES[0] ?? 0)).toBe(1);
  });
});
`;
const PLAN = {
  from: "src/all.test.ts",
  shared: {
    file: "testall.ts",
    about: "/** What they share. */",
    make: "streets",
    says: "/** Once for each file. */",
    still: ["SIZES"],
  },
  into: [
    { file: "all.test.ts", about: "/** Boats. */", takes: [["a boat sails", "a boat sinks"]] },
    {
      file: "cars.test.ts",
      about: "/** Cars that drive. */",
      takes: [{ of: "cars", takes: ["a car drives"] }],
    },
    {
      file: "rest.test.ts",
      about: "/** The rest. */",
      takes: [{ of: "cars", takes: ["car %i"] }, "people"],
    },
  ],
};
/** The plan with another list of what each piece takes. */
const taking = (...takes) => ({
  ...PLAN,
  into: PLAN.into.map((p, k) => ({ ...p, takes: takes[k] ?? p.takes })),
});

test("what the pieces share is made once for each file, and what does something is in every piece", () => {
  const files = cut(OLD, PLAN);
  assert.deepEqual(
    [...files.keys()],
    ["src/all.test.ts", "src/cars.test.ts", "src/rest.test.ts", "src/testall.ts"],
  );
  assert.deepEqual(problems(OLD, files, PLAN), []);
  const shared = files.get("src/testall.ts");
  assert.match(shared, /^\/\*\* What they share\. \*\/\nimport \{ expect \} from "vitest";/);
  assert.match(shared, /\nexport const SIZES = \[1, 2\];\nexport const near = /);
  assert.match(shared, /export function streets\(\) \{\nconst city = makeCity\("small"\);/);
  assert.match(shared, /\nreturn \{ start \};\n\}\n$/);
  for (const name of ["all", "cars", "rest"]) {
    const text = files.get(`src/${name}.test.ts`);
    assert.match(
      text,
      /vi\.setConfig[\s\S]*const \{ start \} = streets\(\);[\s\S]*let turn = 0;\nbeforeEach/,
      name,
    );
  }
  assert.match(
    files.get("src/cars.test.ts"),
    /const wheels = 4;\n {2}beforeEach\(\(\) => void start\(\)\);\n {2}test\("a car drives"/,
  );
  assert.doesNotMatch(files.get("src/rest.test.ts"), /wheels|a car drives|sail/);
});

test("without a shared file each piece has its own, and a list that nobody vouched for is made for each file", () => {
  const { shared, ...alone } = PLAN;
  const files = cut(OLD, alone);
  assert.equal(files.size, 3);
  assert.deepEqual(problems(OLD, files, alone), []);
  const careful = { ...PLAN, shared: { ...shared, still: [] } };
  const made = cut(OLD, careful);
  assert.deepEqual(problems(OLD, made, careful), []);
  assert.match(
    made.get("src/testall.ts"),
    /export function streets\(\) \{[\s\S]*const SIZES = \[1, 2\];/,
  );
});

test("it stops when a test is nowhere, twice, or not there", () => {
  assert.throws(() => cut(OLD, taking(["a boat sails"])), /In 0 files: a boat sinks/);
  assert.throws(
    () => cut(OLD, taking(undefined, undefined, ["people"])),
    /In 0 files: cars > car %i brakes/,
  );
  assert.throws(
    () => cut(OLD, taking(undefined, undefined, [["cars", "people"]])),
    /In 1 files: cars|In 2 files: cars/,
  );
  assert.throws(() => cut(OLD, taking(["a boat"])), /2 times there, and not once: a boat/);
  assert.throws(() => cut(OLD, taking(["a plane"])), /0 times there/);
  const noMaker = { ...PLAN, shared: { ...PLAN.shared, make: undefined } };
  assert.throws(() => cut(OLD, noMaker), /needs `make`: city, street, start/);
});

test("the proof sees every mistake that somebody makes in the pieces", () => {
  const files = cut(OLD, PLAN);
  const mistakes = [
    ["all", "toEqual(near(3))", "toEqual(near(4))", /a boat sails/],
    [
      "all",
      'test("a boat sinks", () => expect(start().cars).toBe(0));',
      "",
      /0 times there: a boat sinks/,
    ],
    ["all", 'test("a boat sinks"', 'test.skip("a boat sinks"', /a boat sinks/],
    ["all", 'from "./sail"', 'from "./row"', /sail comes from src\/row/],
    ["all", "turn = 1", "turn = 2", /./],
    ["all", "vi.setConfig({ testTimeout: 60_000 });", "", /does not do this: vi\.setConfig/],
    ["all", "// As fast as it can.", "", /A comment is gone: \/\/ As fast/],
    ["cars", "beforeEach(() => void start());", "", /cars does not do this: beforeEach/],
    ["cars", "const wheels = 4", "const wheels = 5", /in wheels/],
    ["cars", "const wheels = 4", "let wheels = 4", /in wheels/],
    ["cars", 'describe("cars"', 'describe.skip("cars"', /another describe/],
    ["rest", "test.each([1, 2])", "test.each([1])", /car %i brakes/],
    ["rest", 'test("somebody walks"', 'test("somebody runs"', /new test: people > somebody runs/],
    [
      "rest",
      "let turn = 0;",
      "let turn = 0;\nconst extra = start();",
      /something new: const extra/,
    ],
    ["testall", "street.cars = 0", "street.cars = 1", /in start/],
    ["testall", 'makeCity("small")', 'makeCity("big")', /in city/],
    ["testall", "[1, 2]", "[1, 3]", /in SIZES/],
    [
      "testall",
      "export const SIZES",
      "vi.setConfig({});\nexport const SIZES",
      /does something by itself|something new/,
    ],
  ];
  for (const [file, old, fresh, says] of mistakes) {
    const name = file === "testall" ? "src/testall.ts" : `src/${file}.test.ts`;
    const text = files.get(name);
    assert.ok(text.includes(old), `${file} has no ${old}`);
    const found = problems(OLD, new Map(files).set(name, text.replace(old, fresh)), PLAN);
    assert.match(found.join("\n"), says, `${file}: ${fresh || `without ${old}`}`);
  }
});

test("a thing that is made once for all files, and not for each, is seen", () => {
  const files = cut(OLD, PLAN);
  const shared = files.get("src/testall.ts");
  const city = 'const city = makeCity("small");';
  const moved = shared
    .replace(city, "")
    .replace("export const SIZES", `${city}\nexport const SIZES`);
  const found = problems(OLD, new Map(files).set("src/testall.ts", moved), PLAN);
  assert.match(found.join("\n"), /makes it once for all files: city/);
});
