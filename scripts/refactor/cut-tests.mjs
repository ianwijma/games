// Cuts the two slowest test files of Crime or Die into smaller ones: part C2 of the refactor.
//
//   node scripts/refactor/cut-tests.mjs
//   npx biome check --write <the files it names>
//
// It reads the old file from git and as a tree, with TypeScript itself. Every statement is copied word for word, with
// the comment above it, and only to where it is used. What more than one new file uses goes to a file they share.
// The one thing it changes in a test: `makeCity` becomes `cityOf`, which makes a city with the same settings once for
// each file. One test was too slow for one file, and is cut in two. It stops when a test would get lost or would run
// twice.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** The last commit with the two files in one piece. */
const BEFORE = "038914f0";

/**
 * For each old file the new ones, with the first words of every test in it. `whole` takes all tests of a `describe`.
 * `builds` are the tests that keep `makeCity`: they have to make it again, or make many cities that nobody else needs.
 * A `part` is a test that is too slow for one file: each file has all of it, with a `title` of its own,
 * and its `for … of` over `loop` only goes over `only`.
 * With `inner`, what a `describe` declares for its tests is shared too. Without it every file has its own.
 */
const CUTS = [
  {
    from: "games/crime-or-die/src/map/map.test.ts",
    memo: true,
    builds: [
      "the same settings give the same city",
      "the lowest and the highest slider values",
      "every preset makes a city",
    ],
    // In a folder of its own: a test in `map.test.ts` reads all code beside it, and this is no code of the map.
    shared: { file: "testing/testmap.ts", doc: "What the tests of the map share." },
    into: [
      {
        file: "map.test.ts",
        doc: "The map: its numbers, its link, what is in a city, and how much of it differs.",
        whole: [
          "numbers",
          "settings and link",
          "cutting shapes along a line",
          "farmland",
          "loose trees",
          "cars and people",
          "variety",
          "street things",
        ],
        tests: [
          "the same settings give the same city",
          "the code of the default city",
          "a link of before the railway",
          "a new city of an older link",
          "every zone is there",
          "zones run into each other",
          "no land gets lost",
          "nearly every lot",
          "alleys run both ways",
          "all three kinds of park",
          "a sports park has as many fields",
          "the fields of one park",
        ],
      },
      {
        file: "lowsliders.test.ts",
        doc: "The map with every slider at its lowest. At its highest: `highsliders.test.ts`.",
        whole: [],
        tests: [],
        part: {
          of: "the lowest and the highest slider values",
          title: "the lowest slider values work",
          loop: ["low", "high"],
          only: "low",
        },
      },
      {
        file: "highsliders.test.ts",
        doc: "The map with every slider at its highest. At its lowest: `lowsliders.test.ts`.",
        whole: [],
        tests: [],
        part: {
          of: "the lowest and the highest slider values",
          title: "the highest slider values work",
          loop: ["low", "high"],
          only: "high",
        },
      },
      {
        file: "presets.test.ts",
        doc: "The map of every preset, with all of it where it belongs.",
        whole: [],
        tests: ["no building leaves its lot", "every preset makes a city", "islands do not touch"],
      },
      {
        file: "seeds.test.ts",
        doc: "What has to be right on the map of every seed. These tests share the maps of a few seeds.",
        whole: ["rivers and storm channels", "districts", "places"],
        tests: [
          "the main island has one, with runways",
          "no bridge road and no river",
          "the main roads of an island",
        ],
      },
      {
        file: "coast.test.ts",
        doc: "The coast, the bridges, and where downtown lies.",
        whole: ["the coast"],
        tests: ["behind every bridge", "downtown lies where you ask"],
      },
      {
        file: "airport.test.ts",
        doc: "The kinds of airport, and the hills.",
        whole: ["hills"],
        tests: [
          "you can choose the kind",
          "the bigger the city, the bigger its airport",
          "parked planes never touch",
        ],
      },
      {
        file: "transit.test.ts",
        doc: "Buses, trams and the metro, and a second city.",
        whole: ["towns and a second city"],
        tests: [
          "you choose which systems",
          "every stop has a name",
          "the board of a stop",
          "what runs on the street",
          "stairs and shelters",
          "nearly everyone lives near a stop",
          "under the ground every metro station",
          "without buses",
        ],
      },
    ],
  },
  {
    // The game makes the cities here, not the tests.
    from: "games/crime-or-die/src/room/runtime.test.ts",
    memo: false,
    builds: [],
    shared: {
      file: "testtable.ts",
      doc: "A table with the whole game on it, for the tests that play on the runtime.",
      inner: true,
    },
    into: [
      {
        file: "runtime.test.ts",
        doc: "The game on the whole runtime: lobby, relay, and everybody who comes and goes.",
        whole: ["the runtime", "what a page says"],
        tests: [],
      },
      {
        file: "quota.test.ts",
        doc: "The days on the whole runtime: how one begins and ends, and the night after it.",
        whole: [],
        tests: [
          "the day begins when the first one",
          "the team says where the day begins",
          "who roams free has none",
          "the first day begins in the morning",
          "cash counts once",
          "once the quota is there",
          "after a night everything is whole",
          "with Random they wake up",
          "nobody is ready before",
          "without the quota it ends",
          "whoever leaves in the middle",
        ],
      },
      {
        file: "workday.test.ts",
        doc: "What there is to do in a day on the whole runtime, and what a save keeps.",
        whole: ["a save"],
        tests: [
          "a friend who is new on a later day",
          "everybody hears of a job",
          "somebody wants a few cars",
          "everybody has three jobs",
          "a car somebody wants",
          "a car bought by day",
          "at night the team gets all",
          "a save goes on in the middle",
        ],
      },
    ],
  },
];

const CITY_OF = `

const cities = new Map<string, City>();
/** A city with the same settings is made once for this file. A test that has to make its own uses \`makeCity\`. */
function cityOf(settings: Settings): City {
  const key = JSON.stringify(settings);
  const city = cities.get(key) ?? makeCity(settings);
  cities.set(key, city);
  return city;
}
// The next test file runs in the same process.
afterAll(() => cities.clear());`;

/** The file as a tree, and what every name in it stands for. */
function read(path) {
  const text = execFileSync("git", ["show", `${BEFORE}:${path}`], { cwd: ROOT, encoding: "utf8" });
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
  const host = {
    ...ts.createCompilerHost({}),
    getSourceFile: (name) => (name === path ? source : undefined),
  };
  const options = { noResolve: true, noLib: true, types: [] };
  const checker = ts.createProgram([path], options, host).getTypeChecker();
  return { text, source, checker };
}

/** The title of `test("…", …)`, or of `test.each(…)("…", …)`. Null for anything else. */
function titleOf(statement, called) {
  if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression))
    return null;
  let root = statement.expression.expression;
  while (ts.isCallExpression(root) || ts.isPropertyAccessExpression(root)) root = root.expression;
  const [title] = statement.expression.arguments;
  return root.getText() === called && ts.isStringLiteralLike(title) ? title.text : null;
}
const inside = (describe) => describe.expression.arguments[1].body;

/** The lists of exactly these words that a `for … of` in this code goes over. */
function loopsOver(node, words, found = []) {
  if (ts.isForOfStatement(node)) {
    const list = ts.isAsExpression(node.expression) ? node.expression.expression : node.expression;
    const same = (e, i) => ts.isStringLiteral(e) && e.text === words[i];
    if (ts.isArrayLiteralExpression(list) && list.elements.length === words.length)
      if (list.elements.every(same)) found.push(list);
  }
  ts.forEachChild(node, (child) => {
    loopsOver(child, words, found);
  });
  return found;
}

/** The one in the list, or it stops. */
function one(list, what) {
  if (list.length !== 1) throw new Error(`${what}: ${list.length} times`);
  return list[0];
}

/** Which new files every test goes to: one, or two when it is cut in parts. */
function placed(tests, into) {
  const files = new Map(tests.map((t) => [t, []]));
  const parts = new Map();
  for (const { file, part } of into) {
    if (!part) continue;
    const { node } = named(tests, part.of);
    parts.set(node, [...(parts.get(node) ?? []), file]);
  }
  for (const { file, whole, tests: some } of into) {
    for (const group of whole) {
      const own = tests.filter((t) => t.group === group);
      if (own.length === 0) throw new Error(`No tests in ${group}`);
      for (const t of own) files.get(t).push(file);
    }
    for (const words of some) files.get(named(tests, words)).push(file);
  }
  return new Map(
    [...files].map(([{ node, title }, list]) => {
      const cut = parts.get(node);
      if (cut && (cut.length !== 2 || list.length > 0)) throw new Error(`${title}: not two parts`);
      return [node, cut ?? [one(list, title)]];
    }),
  );
}
const named = (tests, words) =>
  one(
    tests.filter((t) => t.title.startsWith(words)),
    words,
  );

function cut({ from, memo, builds, shared, into }) {
  const { text, source, checker } = read(from);
  /** Every name in a piece of code, with what it stands for. */
  const names = (node, found = []) => {
    if (ts.isIdentifier(node)) {
      const short = ts.isShorthandPropertyAssignment(node.parent);
      const symbol = short
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      found.push({ id: node, symbol });
    }
    ts.forEachChild(node, (child) => {
      names(child, found);
    });
    return found;
  };

  const imports = source.statements.filter(ts.isImportDeclaration);
  const describes = source.statements.filter((s) => titleOf(s, "describe") !== null);
  const rest = source.statements.filter((s) => !imports.includes(s) && !describes.includes(s));
  /** What names nothing, but does something for the whole file. */
  const always = rest.filter(ts.isExpressionStatement);
  const tests = describes.flatMap((d) =>
    inside(d).statements.flatMap((node) => {
      const title = titleOf(node, "test");
      return title === null ? [] : [{ node, title, group: titleOf(d, "describe") }];
    }),
  );
  const home = placed(tests, into);
  const fresh = new Set(builds.map((words) => named(tests, words).node));

  /** The statements beside the tests, in this file or in a `describe`, by what they declare. */
  const declares = new Map();
  for (const s of [...rest, ...describes.flatMap((d) => [...inside(d).statements])]) {
    const all = ts.isVariableStatement(s) ? s.declarationList.declarations : s.name ? [s] : [];
    for (const d of all) declares.set(checker.getSymbolAtLocation(d.name), s);
  }
  /** Tests with all they use, and all that uses. */
  const withAll = (nodes) => {
    const kept = new Set(nodes);
    for (const node of kept) {
      for (const { symbol } of names(node))
        if (declares.has(symbol)) kept.add(declares.get(symbol));
      if (node.getText().includes("import.meta.glob"))
        for (const s of rest.filter(ts.isModuleDeclaration)) kept.add(s);
    }
    return kept;
  };
  const plans = into.map(({ file, doc, part }) => {
    const mine = tests.map((t) => t.node).filter((node) => home.get(node).includes(file));
    return { file, doc, part, mine, kept: withAll([...mine, ...always]) };
  });
  const common = new Set(
    [...new Set(declares.values())]
      .filter((s) => shared.inner || rest.includes(s))
      .filter((s) => plans.filter((p) => p.kept.has(s)).length > 1),
  );

  const isMakeCity = (symbol) =>
    symbol?.declarations?.some((d) => ts.isImportSpecifier(d) && d.name.text === "makeCity");
  /** A statement word for word, with the comment above it. Only the names and values in `edits` are others. */
  const copy = (node, part) => {
    const edits = [];
    const put = (start, end, words) => edits.push({ start, end, words });
    if (memo && !fresh.has(node))
      for (const { id, symbol } of names(node))
        if (isMakeCity(symbol)) put(id.getStart(), id.getEnd(), "cityOf");
    if (common.has(node)) put(node.getStart(), node.getStart(), "export ");
    if (part && node === named(tests, part.of).node) {
      const [title] = node.expression.arguments;
      put(title.getStart(), title.getEnd(), JSON.stringify(part.title));
      const list = one(loopsOver(node, part.loop), `A loop over ${part.loop}`);
      const own = list.elements.filter((e) => e.text === part.only);
      put(list.getStart(), list.getEnd(), `[${one(own, part.only).getText()}]`);
    }
    // From the end to the start, so the places before an edit stay right.
    edits.sort((a, b) => b.start - a.start);
    const top = node.getFullStart();
    return edits.reduce(
      (out, { start, end, words }) => out.slice(0, start - top) + words + out.slice(end - top),
      node.getFullText(),
    );
  };
  /** The same import, seen from the folder of a new file. */
  const seenFrom = (file, to) => {
    if (!to.startsWith(".")) return to;
    const path = posix.relative(posix.dirname(file), to);
    return path.startsWith(".") ? path : `./${path}`;
  };
  /** The imports that these statements of a new file use, and those that are asked for by name. */
  const importsFor = (file, nodes, extra) => {
    const used = new Set(nodes.flatMap((n) => names(n)).map((n) => n.symbol));
    const lines = imports.flatMap((i) => {
      const own = i.importClause.namedBindings.elements.filter(
        (e) => used.has(checker.getSymbolAtLocation(e.name)) || extra.has(e.name.text),
      );
      if (own.length === 0) return [];
      const type = i.importClause.isTypeOnly || own.every((e) => e.isTypeOnly);
      const list = own.map((e) => (type ? e.name.text : e.getText()));
      if (extra.has("cityOf") && i.moduleSpecifier.text === "vitest") list.unshift("afterAll");
      const what = `${type ? "type " : ""}{ ${list.join(", ")} }`;
      return [`import ${what} from "${seenFrom(file, i.moduleSpecifier.text)}";`];
    });
    const ours = [...declares].filter(
      ([symbol, s]) => used.has(symbol) && common.has(s) && !nodes.includes(s),
    );
    if (ours.length > 0) {
      const list = ours.map(([symbol, s]) =>
        ts.isTypeAliasDeclaration(s) ? `type ${symbol.name}` : symbol.name,
      );
      lines.push(`import { ${list.join(", ")} } from "./${shared.file.replace(/\.ts$/, "")}";`);
    }
    return lines.join("\n");
  };
  const write = (file, doc, lines, body) => {
    const path = from.replace(/[^/]+$/, file);
    mkdirSync(dirname(`${ROOT}/${path}`), { recursive: true });
    writeFileSync(`${ROOT}/${path}`, `/** ${doc} */\n${lines}\n${body}\n`);
    return path;
  };

  const list = [...common].sort((a, b) => a.pos - b.pos);
  const used = importsFor(shared.file, list, new Set());
  console.log(write(shared.file, shared.doc, used, list.map((s) => copy(s)).join("")));
  for (const { file, doc, part, mine, kept } of plans) {
    const own = [...kept].filter((s) => !common.has(s));
    const once =
      memo && own.some((s) => !fresh.has(s) && names(s).some((n) => isMakeCity(n.symbol)));
    const top = rest.filter((s) => own.includes(s)).map((s) => copy(s));
    const groups = describes.flatMap((d) => {
      const statements = inside(d).statements.filter((s) => own.includes(s));
      if (!statements.some((s) => mine.includes(s))) return [];
      const open = text.slice(d.getFullStart(), inside(d).getStart() + 1);
      return [`${open}${statements.map((s) => copy(s, part)).join("")}\n});`];
    });
    const extra = new Set(["describe"]);
    if (once) for (const name of ["City", "Settings", "makeCity", "cityOf"]) extra.add(name);
    const body = [...top, once ? CITY_OF : "", ...groups].join("");
    console.log(`${write(file, doc, importsFor(file, own, extra), body)}: ${mine.length} tests`);
  }
  console.log(`${from} had ${tests.length} tests. None is lost, and none runs twice.\n`);
}

for (const each of CUTS) cut(each);
