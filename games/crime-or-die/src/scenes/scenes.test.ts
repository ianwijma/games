/**
 * The kit itself: a scene is the same twice, what differs is told, and only the door knows the game. What a page has of it, also when its
 * connection breaks: `scenes-page.test.ts`. That nothing that changes stays hidden: `scenes-fingerprint.test.ts`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, test, vi } from "vitest";
import { ALL } from "./all";
import { compare, compareAll, fieldsOf, fromLines, isFine, tell, toLines } from "./compare";
import * as door from "./door";
import { EXAMPLE } from "./example";
import { INDOORS } from "./indoors";
import { type Film, play, type Scene, twice } from "./kit";
import { LAW } from "./law";
import { ROAD } from "./road";
import type { Plain } from "./snap";
import { WATER } from "./water";
import { WALK, type Read, read, heardBy } from "./testscenes";


vi.setConfig({ testTimeout: 60_000 });
const film = (...prints: Plain[]): Film => ({
  scene: "a/b",
  prints: prints.map((s, k) => JSON.stringify({ step: (k + 1) * 60, s })),
});

describe("a scene", () => {
  test("gives the same fingerprints again, also in another order", () => {
    expect(twice([EXAMPLE, WALK]).map(tell)).toEqual([
      expect.stringMatching(/^example\/crash: the same/),
      "example/walk: the same, 3 fingerprints",
    ]);
  });

  test("keeps what is in the town, who plays, and what every page hears, says and shows", () => {
    const own = play(EXAMPLE);
    expect(own.failed).toBeUndefined();
    const all = read(own);
    const last = all.at(-1) as Read;
    expect(Object.keys(last)).toEqual([
      ...["step", "city", "save", "town", "guests", "host"],
      ...["players", "says", "hears", "sees", "pages"],
    ]);
    for (const town of [last.town, last.sees?.p1] as Record<string, Record<string, object[]>>[]) {
      for (const what of ["cars", "traffic", "walkers"]) {
        expect(town.things?.[what]?.[0], what).toMatchObject({ x: expect.any(Number) });
      }
    }
    expect(last.players?.p1).toMatchObject({ actions: expect.arrayContaining(["Get out"]) });
    const events = all.flatMap((p) => heardBy("p0", p).deliveries.flatMap((d) => d.events));
    expect(events.map((e) => e.k)).toContain("gain");
  });

  test("in which something does not happen says so, and keeps what it has until then", () => {
    const own = play({
      ...WALK,
      play(on) {
        on.run(1);
        on.does(0, "Fly away");
      },
    });
    expect(own.failed).toMatch(/^After 2\.0 seconds this is not so: player 0 can do "Fly away"/);
    expect(own.prints).toHaveLength(2);
  });

  test("goes on with what the first page hears after it loads again", () => {
    const own = play({
      ...WALK,
      players: 2,
      play(on) {
        on.reload();
        on.run(1);
      },
    });
    expect(own.failed).toBeUndefined();
    for (const id of ["p0", "p1"]) {
      expect(heardBy(id, read(own)[1]).deliveries.length, id).toBeGreaterThan(5);
    }
  });
});

describe("a difference", () => {
  test("has the first moment and the first field, and says how many more there are", () => {
    const [was, is] = [
      film({ x: 1, y: [2, 3] }, { x: 1, y: [2, 3] }),
      film({ x: 1, y: [2, 3] }, { x: 1, y: [4, 5] }),
    ];
    const verdict = compare(was, is);
    const first = { field: "s.y.0", was: 2, is: 4 };
    expect(verdict).toEqual({ scene: "a/b", says: "differs", second: 2, first, more: 1 });
    expect(tell(verdict)).toBe(
      "a/b: DIFFERENT after 2 seconds, at s.y.0\n  was 2\n  is  4\n  and 1 more fields at that moment",
    );
    expect(compare(was, was)).toMatchObject({ says: "same", prints: 2 });
  });

  test("is also something that is not there, another kind of thing, or a scene that takes longer", () => {
    const all = (was: Plain, is: Plain) => [...fieldsOf(was, is)];
    expect(all({ a: 1 }, { a: 1, b: null })).toEqual([{ field: "b", was: undefined, is: null }]);
    expect(all({ a: [] }, { a: {} })).toHaveLength(1);
    expect(all([1, 2], [1])).toEqual([{ field: "1", was: 2, is: undefined }]);
    expect(compare(film(1), film(1, 1))).toMatchObject({ says: "differs", second: 2 });
    // The order of the names in the source is no difference.
    const [a, b] = ['{"x":1,"y":2}', '{"y":2,"x":1}'].map((p) => ({ scene: "a/b", prints: [p] }));
    expect(compare(a as Film, b as Film).says).toBe("same");
  });

  test("a scene is new only when it asked the door of the base for something that is not there", () => {
    const { hashText: _, ...smaller } = door;
    const asks: Scene = {
      ...WALK,
      play(_on, { hashText }) {
        hashText("a");
      },
    };
    const [base, head] = [play(asks, smaller), play(asks)];
    expect(base).toMatchObject({ lacks: "hashText", failed: "The door has no hashText" });
    expect(compareAll([base], [head])).toEqual([
      { scene: WALK.name, says: "new", lacks: "hashText" },
    ]);
    // The door of the base is smaller here too, but that is not why it stops.
    const stops = play({ ...WALK, play: (on) => on.sure("a fire", false) }, smaller);
    const [verdict] = compareAll([stops], [play(WALK)]);
    expect(verdict).toMatchObject({ says: "broken", side: "base" });
    expect(verdict && isFine(verdict)).toBe(false);
    expect(compareAll([head], [base])).toMatchObject([{ says: "broken", side: "head" }]);
  });

  test("a scene that one side did not play is missing, and not fine", () => {
    for (const [base, head, side] of [
      [[], [film(1)], "base"],
      [[film(1)], [], "head"],
    ] as const) {
      const all = compareAll(base, head);
      expect(all).toEqual([{ scene: "a/b", says: "missing", side }]);
      expect(all.every(isFine)).toBe(false);
    }
  });

  test("a film is the same after it was a file", () => {
    for (const own of [film(1, "a\nb"), { scene: "a/b", prints: [], failed: "no", lacks: "x" }]) {
      expect(fromLines(toLines(own))).toEqual(own);
    }
  });
});

describe("the files", () => {
  const root = import.meta.dirname;
  /** What the door is: the same list that the programs have who play another commit. Out of the text, because that is no TypeScript. */
  const [, list = ""] =
    /const DOOR = \[(.*)\]/.exec(readFileSync(join(root, "doorfiles.mjs"), "utf8")) ?? [];
  const DOOR = [...list.matchAll(/"([^"]+)"/g)].map(([, file = ""]) => file);
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    // The same pattern is in `LOOKS` of scripts/tests-to-run.mjs, or a pull request does not run this test.
    .filter((f) => /\.tsx?$/.test(f))
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));
  /** What a file takes from others. `type`: only the types, so nothing of it runs. */
  const takes = ({ file, text }: { file: string; text: string }) => {
    const out: { file: string; to: string; type: boolean }[] = [];
    const adds = (path: ts.Node | undefined, type: boolean) => {
      if (!path || !ts.isStringLiteral(path)) return;
      const near = path.text.startsWith(".");
      const to = near ? relative(root, join(root, dirname(file), path.text)) : path.text;
      out.push({ file, to, type });
    };
    const visit = (n: ts.Node) => {
      if (ts.isImportDeclaration(n)) {
        adds(n.moduleSpecifier, n.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword);
      }
      if (ts.isExportDeclaration(n)) adds(n.moduleSpecifier, n.isTypeOnly);
      if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument))
        adds(n.argument.literal, true);
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
        adds(n.arguments[0], false);
      }
      ts.forEachChild(n, visit);
    };
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
    return out;
  };
  /** Everything outside of this folder is the game, also a package. */
  const fromTheGame = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to }) => {
      if (DOOR.includes(file)) return false;
      if (file.endsWith(".test.ts") && /^(node:|vitest$|typescript$)/.test(to)) return false;
      return !files.some((f) => [`${to}.ts`, `${to}/index.ts`].includes(f.file));
    });
  const isScene = /^(example\.ts$|(road|water|law|indoors)\/)/;
  const runsTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to, type }) => isScene.test(file) && to === "door" && !type);

  /** Who takes something from a part of the door, past the door itself. The door of another commit may not have that part. */
  const pastTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(
      ({ file, to }) => !DOOR.includes(file) && DOOR.slice(1).includes(`${to}.ts`),
    );

  test("nobody goes past the door, to one of its parts", () => {
    expect(DOOR.slice(0, 2)).toEqual(["door.ts", "shape.ts"]);
    expect(files.flatMap(pastTheDoor)).toEqual([]);
    const line = (file: string) => ({ file, text: 'import type { SHAPE } from "./shape";' });
    expect([pastTheDoor(line("kit.ts")).length, pastTheDoor(line("door.ts"))]).toEqual([1, []]);
  });

  /**
   * What the door takes from this folder that is no part of it. Another commit gets that from the pull request, so a rule in there counts for
   * both sides, and whatever it hides is hidden on both. Only the walk itself may be one: `snap.ts` goes through everything that it is given, and
   * decides nothing.
   */
  const besideTheDoor = (given: { file: string; text: string }) =>
    takes(given).filter(({ file, to }) => {
      const isHere = !to.startsWith("..") && !to.startsWith("@") && !to.startsWith("node:");
      return DOOR.includes(file) && isHere && to !== "snap" && !DOOR.includes(`${to}.ts`);
    });

  test("the door takes nothing from this folder but its own parts and the walk", () => {
    expect(files.flatMap(besideTheDoor)).toEqual([]);
    for (const line of [
      'import { MORE } from "./hidden";',
      'import type { More } from "./hidden";',
      'export * from "./hidden";',
      'import more from "./hidden.json";',
      'import { MORE } from "./snap/hidden";',
      'const { MORE } = await import("./road/hidden");',
    ]) {
      expect(besideTheDoor({ file: "shape.ts", text: line }), line).toHaveLength(1);
      expect(besideTheDoor({ file: "kit.ts", text: line }), line).toEqual([]);
    }
  });

  test("only the door imports the game", () => {
    expect(files.flatMap(fromTheGame)).toEqual([]);
    // And this would find it, in any way to write it.
    for (const line of [
      'import { Town } from "../../play/town";',
      'import type { Town } from "../../play/town";',
      'export * from "../../play/town";',
      'import "../../play/town";',
      'const all = await import("../../play/town");',
      'type Town = import("../../play/town").Town;',
      'import { race } from "@games/race";',
    ]) {
      expect(fromTheGame({ file: "road/crash.ts", text: line }), line).toHaveLength(1);
    }
  });

  test("a scene asks the door that it is given, and imports only types from it", () => {
    expect(files.flatMap(runsTheDoor)).toEqual([]);
    const line = (what: string) => ({ file: "road/crash.ts", text: `${what} from "../door";` });
    expect(runsTheDoor(line("import { speedOf }"))).toHaveLength(1);
    expect(runsTheDoor(line("import type { Loose }"))).toEqual([]);
  });

  test("every scene has a name of its own, that begins with its list", () => {
    const names = ALL.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    const lists = { road: ROAD, water: WATER, law: LAW, indoors: INDOORS };
    for (const [list, all] of Object.entries(lists)) {
      for (const { name } of all) expect(name.startsWith(`${list}/`), name).toBe(true);
    }
  });
});
