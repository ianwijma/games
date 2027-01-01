// Part N1 of the refactor of Crime or Die: `room/wire.ts` goes out in parts, to `room/wire/`. It hands every part on under the names
// that it had, so nobody who takes something from there changes.
//
//   node scripts/refactor/wire-parts.mjs <step>                       makes the move. A second time it writes nothing
//   node scripts/refactor/wire-parts.mjs <step> --dry                 only says what it would write
//   node scripts/refactor/wire-parts.mjs <step> --verify <ref> [ref]  proves that between that commit and now, or a second one, the
//                                                                     code only moved. Takes half a minute
//
// After the move: `npm run lint`, and only when that asks for it the formatter, as a commit of its own.
//
// The move is that of `shared/move.mjs`. That one lets everybody take what moved from its new file. Here only the files under `direct`
// do, and for all others `wire.ts` gets one `export { … } from` for each new file, by name.
//
// The proof, `compare`:
//   1. No file changed but `wire.ts`, the new files and those under `direct`. Not what is no code either, such as a list that a test
//      stored: `strays` asks git for that.
//   2. The lines that hand on are exactly those that the plan makes: all that moved and was exported, each name once, a type as a
//      type, no other name, and never `export *`. Their text is what the program writes, so there is no comment at them.
//   3. Without those lines, and with everybody else as the shared move writes them, it is a move by the shared proof (`proof.mjs`):
//      every statement word for word, and every name in it means the same thing. Who takes the whole of `wire.ts` is not looked at
//      here, when the plan says that there may be one (`handsOn`): for those 1 and 4 are enough.
//   4. What TypeScript says that `wire.ts` exports: the same names, each made where the plan says, and as a value or a type as before.
//   5. The order of loading (`order.mjs`), of the files as they really are, so with `wire.ts` handing on: its parts run before it now.
//      No file reads a value of one that did not run yet, nothing in a new file is read above the line that makes it, and there is no
//      new circle of values. What does something outside while it loads still does that in the same order: see `loudParts`.
//
// Its test is in `npm run check` for as long as the cuts of the network lean on it: part G3 takes it out again.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  bare,
  copyOf,
  fail,
  filesNow,
  filesOf,
  GAME,
  isOurs,
  ROOT,
  write,
} from "./shared/files.mjs";
import { byName, move } from "./shared/move.mjs";
import { atLoad, compareOrder, loadingOf, orderFrom } from "./shared/order.mjs";
import { isExported, planOf } from "./shared/plan.mjs";
import { compareCode } from "./shared/proof.mjs";
import { codeOf, isTypeOnly, isWay, namesOf, specifierOf, targetIn } from "./shared/tree.mjs";

/** The door of the scenes hands its part on too, so part X7 cut that one with this as well. In that step `WIRE` is the door. */
const DOOR = "src/scenes/door";
const WIRE = process.argv[2] === "shape" ? DOOR : "src/room/wire";
const WIDTH = 100;

export const STEPS = {
  shape: {
    direct: [],
    plan: planOf({
      name: "X7, what is in a fingerprint and what is not",
      // `cli/speed-step.ts` and a test take the whole of the door.
      handsOn: true,
      moves: [
        {
          from: DOOR,
          to: "src/scenes/shape",
          about:
            "What is in the fingerprint of a town and what is not, and what of it had another name. These are the rules of the lock: README.md.\n *\n * It is a part of the door, so the scenes of a pull request are held against a base with the rules of that base. And everybody but the door\n * takes them from `door.ts`: see `doorfiles.mjs`.",
          names: [
            ...["Moves", "MOVED", "Kind", "Fields", "WITHOUT", "UNORDERED", "fieldsFor", "MAP"],
            ...["Any", "THINGS", "withoutIn", "OUT", "saysLane", "KEEPS_NOTHING", "keepsNothing"],
            ...["SHAPE", "newsIn", "linesWith", "arePiersWhole", "aboutPiers", "busyYards"],
            ...["madeBy", "workedOut", "circlesIn"],
          ],
        },
      ],
    }),
  },
  leaf: {
    // These two are loaded by `wire.ts`, so as long as they take their types from there it is a circle.
    direct: ["src/room/part", "src/room/parts"],
    plan: planOf({
      name: "N1, the types of the message, its writer and its reader",
      moves: [
        {
          from: WIRE,
          to: "src/room/wire/near",
          about:
            "What is close to one player, as the town tells it 15 times a second, and what writes and reads such a message.",
          names: [
            ...["FolkState", "CarLook", "NearBody", "NearWalker", "HELD", "Held", "NearCar"],
            ...["NearTrailer", "NearRaft", "NearOil", "NearCrane", "Near", "UNIT", "Packed"],
            ...["NearWriter", "NearReader"],
          ],
        },
        {
          from: WIRE,
          to: "src/room/wire/report",
          about: "What a player did to the town, as their own device says it.",
          names: ["Moving", "Report", "MOST_LINES"],
        },
        {
          from: WIRE,
          to: "src/room/wire/events",
          about: "What happened, for every page at once.",
          names: ["Mood", "PlayerLook", "Dressed", "TownEvent", "Whereabouts"],
        },
      ],
      exports: [
        {
          file: "src/room/wire/near",
          name: "HELD",
          why: "It was private, and `wire.ts` still packs cars with it.",
        },
      ],
      edits: [
        {
          file: "src/room/wire/events",
          in: "Mood",
          was: "// --- Down: what happened ---\n\n",
          is: "",
          why: "A heading in the old file. The new one says it at its top.",
        },
        {
          file: WIRE,
          in: "top",
          was: "Everything that comes in is checked here before anybody uses it.",
          is: "Everything that comes in is checked here before anybody uses it.\n *\n * Its parts are in `wire/`, and everybody but those takes them from here.",
          why: "Where the rest went.",
        },
      ],
    }),
  },
  says: {
    direct: [],
    plan: planOf({
      name: "N1, where a player is and what a page says, with the checks of it",
      moves: [
        {
          from: WIRE,
          to: "src/room/wire/pose",
          about: "How a player looks from outside, and where all of them are.",
          names: [
            ...["POSES", "PoseState", "Pose", "soundOfCar", "soundsOf"],
            ...["Snapshot", "Seen", "packSeats", "readSeats"],
          ],
        },
        {
          from: WIRE,
          to: "src/room/wire/checks",
          about: "Whether one thing that a page sent can be true: a number, a text, a colour.",
          names: [
            ...["Bag", "isBag", "FAR", "FAST", "num", "word", "flag", "part", "byte"],
            ...["isGear", "isRgb", "readTilt"],
          ],
        },
        {
          from: WIRE,
          to: "src/room/wire/controls",
          about:
            "What a page says 30 times a second: where its player is, what they drive and work with, and what they did.",
          names: [
            ...["Wheels", "Rig", "Controls", "NEUTRAL", "MOST_REPORTS", "fine", "packControls"],
            ...["readPose", "readWheels", "readRig", "parseControls"],
          ],
        },
        {
          // It is there already, with the type of a report. Its check comes below that.
          from: WIRE,
          to: "src/room/wire/report",
          names: [
            ...["at", "speed", "turn", "MOVING", "handle", "money", "paint", "text", "SHAPES"],
            "isReport",
          ],
        },
      ],
      exports: [
        ...["isBag", "FAR", "num", "word", "flag", "part", "byte", "isRgb", "readTilt"].map(
          (name) => ({
            file: "src/room/wire/checks",
            name,
            why: "It was private. The checks of a report and of the controls use it, and `readTilt` the cars too.",
          }),
        ),
        {
          file: "src/room/wire/report",
          name: "isReport",
          why: "It was private, and `parseControls` is in another file now.",
        },
      ],
      edits: [
        {
          file: WIRE,
          in: "top",
          was: "Everything that comes in is checked here before anybody uses it.",
          is: "Everything that comes in is checked before anybody uses it: see `wire/controls.ts`.",
          why: "The checks went there.",
        },
      ],
    }),
  },
  // What a stretch of the message is goes to the leaf. In `part.ts` every file with a stretch would be in a circle of types with the
  // whole room, because that one also says what a feature may ask of the city.
  stretch: {
    direct: ["src/room/part", "src/room/parts", "src/room/parts.test"],
    plan: planOf({
      name: "N1, the type of a stretch",
      moves: [{ from: "src/room/part", to: "src/room/wire/near", names: ["Packs"] }],
    }),
  },
  central: {
    direct: [],
    plan: planOf({
      name: "N1, the stretches that belong to everybody: the player, cars, the traffic and people",
      moves: [
        {
          from: WIRE,
          to: "src/room/wire/looks",
          about:
            "How a car and a person look, in as few bytes as they need. The order of the lists in here is part of the wire.",
          names: [
            ...["FLEET_AT", "TRAILER_NAMES", "KINDS", "HEADS", "carLook", "readCarLook", "kindAt"],
            ...["folkLook", "ITEMS", "readFolkLook", "fleetAt", "dressedAs", "lookFrom"],
          ],
        },
        {
          from: WIRE,
          to: "src/room/wire/player",
          about: "The first stretch of the message: the player who hears it.",
          names: ["Player", "packPlayer", "readPlayer"],
        },
        {
          from: WIRE,
          to: "src/room/wire/cars",
          about: "The loose cars and boats that are close to a player, and the trailers.",
          names: ["packCars", "packTrailers", "ofOne", "readCars", "readTrailers"],
        },
        {
          from: WIRE,
          to: "src/room/wire/traffic",
          about: "What drives by itself, and the buses that somebody drove off with.",
          names: ["packMissing", "packBodies", "readMissing", "readBodies"],
        },
        {
          from: WIRE,
          to: "src/room/wire/people",
          about: "Everybody on the street who does not play.",
          names: ["STATES", "packWalkers", "readWalkers"],
        },
      ],
      exports: [
        ...["TRAILER_NAMES", "carLook", "readCarLook", "folkLook", "readFolkLook"].map((name) => ({
          file: "src/room/wire/looks",
          name,
          why: "It was private, and who packs a car or a person is in another file now.",
        })),
        ...[
          ...["player packPlayer", "player readPlayer", "cars packCars", "cars readCars"],
          ...["cars packTrailers", "cars readTrailers", "traffic packMissing"],
          ...["traffic readMissing", "traffic packBodies", "traffic readBodies"],
          ...["people packWalkers", "people readWalkers"],
        ].map((one) => ({
          file: `src/room/wire/${one.split(" ")[0]}`,
          name: one.split(" ")[1],
          why: "It was private, and `wire.ts` still has the list by name. The next commit makes one thing of the two.",
        })),
      ],
    }),
  },
  streets: stretches("N1, the stretches of the police, the helicopter and the fire", [
    [
      "law",
      "What the police know of a player, and what they put on the road.",
      "Law Strips Closed",
    ],
    ["air", "The police helicopter, when it is close enough to see or hear.", "Air"],
    ["fire", "Fire, and the water on its way to it.", "Fires Jets Pools Hoses", ["MOST_BENDS"]],
  ]),
  places: stretches(
    "N1, the stretches of the casino, a job, the water, cranes and what lies about",
    [
      [
        "casino",
        "What somebody in a casino sees: their table, who watches them, and the doors that stay closed to them.",
        "Table Barred Watched",
      ],
      [
        "job",
        "The job that a player is in, and the car that is locked because of it.",
        "Job Locked",
        ["short"],
      ],
      [
        "afloat",
        "Pieces of a pier that float, and oil on the sea. They share a byte, so they are one stretch.",
        "Afloat",
        ["packPlanks", "readPlanks"],
      ],
      ["cranes", "The cranes that somebody works by hand.", "Cranes"],
      ["finds", "What lies about: things to pick up, and bags with cash.", "Drops Bags"],
    ],
  ),
};

/**
 * A step in which stretches go to files of their own: `[file, about, pieces, what goes along]`, where `Law` is `packLaw` and `readLaw`.
 * `wire.ts` still has those by name after the move, so they are exported until the commit by hand after it makes one thing of the two.
 */
function stretches(name, files) {
  const pairOf = (one) => [`pack${one}`, `read${one}`];
  return {
    direct: [],
    plan: planOf({
      name,
      moves: files.map(([file, about, pieces, more = []]) => ({
        ...{ from: WIRE, to: `src/room/wire/${file}`, about },
        names: [...more, ...pieces.split(" ").flatMap(pairOf)],
      })),
      exports: files.flatMap(([file, , pieces]) =>
        pieces
          .split(" ")
          .flatMap(pairOf)
          .map((one) => ({
            file: `src/room/wire/${file}`,
            name: one,
            why: "It was private, and `wire.ts` still has the list by name.",
          })),
      ),
    }),
  };
}

// --- The move ---

const goalsOf = ({ moves }) => [...new Set(moves.map(({ to }) => to))];

/** What `wire.ts` has to hand on, for each new file: `[{ to, names: [{ name, type }] }]`. */
function handsOn(files, plan) {
  const { statements } = codeOf(files).sources.get(WIRE);
  return goalsOf(plan).flatMap((to) => {
    const gone = new Set(plan.moves.filter((one) => one.to === to).flatMap(({ names }) => names));
    const names = statements
      .filter((node) => !isWay(node) && isExported(node))
      .flatMap((node) => namesOf(node).map((name) => ({ name, type: isTypeOnly(node) })))
      .filter(({ name }) => gone.has(name))
      .sort((a, b) => byName(a.name, b.name));
    if (names.length > 0 && files.has(to))
      fail(`${to} is there already, and ${WIRE} exports ${names[0].name}: give that a new file`);
    return names.length > 0 ? [{ to, names }] : [];
  });
}

/** One of those lines, laid out as Biome does. */
function lineOf({ to, names }) {
  const all = names.every(({ type }) => type);
  const each = names.map(({ name, type }) => (type && !all ? `type ${name}` : name));
  const start = `export ${all ? "type " : ""}{`;
  const end = `} from "${specifierOf(WIRE, to)}";`;
  const line = `${start} ${each.join(", ")} ${end}`;
  return line.length <= WIDTH
    ? line
    : `${start}\n${each.map((one) => `  ${one},\n`).join("")}${end}`;
}

/** Those lines in `wire.ts`: below its imports, by the name of the file, with those of an earlier step. Not between its code further down. */
function withLines(text, lines) {
  let now = text;
  for (const line of lines) {
    const tree = ts.createSourceFile("wire.ts", now, ts.ScriptTarget.ES2022, true);
    const code = tree.statements.findIndex((node) => !isWay(node));
    const ways = tree.statements.slice(0, code < 0 ? undefined : code).filter(isWay);
    const own = ways.filter(ts.isExportDeclaration);
    const next = own.find(
      (one) => byName(one.moduleSpecifier.text, specifierOf(WIRE, line.to)) > 0,
    );
    const at = next ? next.getStart() : (own.at(-1) ?? ways.at(-1) ?? fail("No imports")).end;
    const piece = lineOf(line);
    const more = next ? `${piece}\n` : own.length > 0 ? `\n${piece}` : `\n\n${piece}`;
    now = now.slice(0, at) + more + now.slice(at);
  }
  return now;
}

/** The files after the step. */
export function cut(files, { plan, direct }) {
  const goals = goalsOf(plan);
  const made = goals.filter((to) => plan.aboutOf(to));
  if (made.length > 0 && made.every((to) => files.has(to))) return files;
  const lines = handsOn(files, plan);
  const all = move(files, plan).files;
  const out = copyOf(files);
  for (const name of [WIRE, ...goals, ...direct]) out.set(name, all.get(name));
  const wire = out.get(WIRE);
  return out.set(WIRE, { ...wire, text: withLines(wire.text, lines) });
}

// --- The proof ---

const treeOf = ({ file, text }) => ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
/** The `export … from` of a file, each as `{ node, says }`. */
const waysOut = (known) =>
  treeOf(known)
    .statements.filter((node) => isWay(node) && ts.isExportDeclaration(node))
    .map((node) => {
      const { exportClause: clause, isTypeOnly: all, moduleSpecifier } = node;
      const each =
        clause && ts.isNamedExports(clause)
          ? clause.elements.map(
              (one) =>
                `${all || one.isTypeOnly ? "type " : ""}${one.getText().replace(/^type /, "")}`,
            )
          : ["*"];
      return { node, says: `${each.sort().join(", ")} from ${moduleSpecifier.text}` };
    });

/** Everything that a file exports, by TypeScript itself: `name`, and whether it is a value, and where that is made. */
function exportsOf(files, file, placeOf = (at) => at) {
  const { checker, sources, nameOf } = codeOf(files);
  const all = new Map();
  for (const one of checker.getExportsOfModule(checker.getSymbolAtLocation(sources.get(file)))) {
    const isAlias = (one.flags & ts.SymbolFlags.Alias) > 0;
    const real = isAlias ? checker.getAliasedSymbol(one) : one;
    const node = real.valueDeclaration ?? real.declarations?.[0];
    const isType =
      !(real.flags & ts.SymbolFlags.Value) || one.declarations.some(ts.isTypeOnlyExportDeclaration);
    const made = node ? `${placeOf(nameOf(node), real.name)} ${real.name}` : "nowhere";
    all.set(one.name, `${isType ? "a type" : "a value"}, made in ${made}`);
  }
  return all;
}

/** What moved and does something while its file loads: a table, a number that is worked out, and so on. */
export function atLoadIn(files, plan) {
  const { statements } = codeOf(files).sources.get(WIRE);
  const names = new Set(plan.moves.flatMap((one) => one.names));
  const isQuiet = (node) =>
    isTypeOnly(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isClassDeclaration(node) ||
    (ts.isVariableStatement(node) &&
      node.declarationList.declarations.every(({ initializer }) =>
        ts.isArrowFunction(initializer),
      ));
  return statements
    .filter((node) => !isWay(node) && !isQuiet(node))
    .flatMap(namesOf)
    .filter((name) => names.has(name));
}

/** The files that a step may write, by their names without an ending. */
const touchedBy = ({ plan, direct }) => new Set([WIRE, ...goalsOf(plan), ...direct]);

/** Of these paths in the repository those that the step has nothing to do with. */
export function strays(paths, step) {
  const own = touchedBy(step);
  return paths.filter((at) => !own.has(bare(path.posix.relative(GAME, at))));
}
/** What git says that changed in the game and the packages, code or not. Without a second commit also what git does not know yet. */
function pathsChanged(ref, other) {
  const git = (...what) =>
    execFileSync("git", what, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const places = ["--", `${GAME}/src`, `${GAME}/cli`, "packages"];
  const known = git(
    "diff",
    "--name-only",
    "--no-renames",
    ref,
    ...(other ? [other] : []),
    ...places,
  );
  return other ? known : [...known, ...git("ls-files", "-o", "--exclude-standard", ...places)];
}

/** Everything that is not as the step says, and how many statements were compared. */
export function compare(before, now, step) {
  const { plan } = step;
  const wrong = [];
  const [goals, wire] = [goalsOf(plan), now.get(WIRE)];
  const touched = touchedBy(step);
  for (const name of new Set([...before.keys(), ...now.keys()])) {
    if (!touched.has(name) && before.get(name)?.text !== now.get(name)?.text)
      wrong.push(`${name}: is another text, and this step does not touch it`);
  }
  for (const to of goals) if (!now.has(to)) wrong.push(`${to}: is not there`);
  if (wrong.length > 0) return { wrong, count: 0 };

  // The lines that hand on.
  const old = new Set(waysOut(before.get(WIRE)).map(({ says }) => says));
  const fresh = waysOut(wire).filter(({ says }) => !old.has(says));
  const lines = handsOn(before, plan);
  const due = lines.map(({ to, names }) => {
    const each = names.map(({ name, type }) => `${type ? "type " : ""}${name}`).sort();
    return `${each.join(", ")} from ${specifierOf(WIRE, to)}`;
  });
  const has = fresh.map(({ says }) => says);
  for (const one of due) if (!has.includes(one)) wrong.push(`${WIRE}: does not hand on ${one}`);
  for (const one of has) if (!due.includes(one)) wrong.push(`${WIRE}: hands on ${one}`);
  if (new Set(has).size !== has.length) wrong.push(`${WIRE}: hands on something twice`);

  // Without them, as a move of the shared proof.
  let { text } = wire;
  for (const { node } of fresh.toReversed())
    text = text.slice(0, node.getFullStart()) + text.slice(node.end);
  // What went out with them has to come back when they are written again. Empty lines are not compared.
  const dense = (one) => one.replace(/\n+/g, "\n");
  if (dense(withLines(text, lines)) !== dense(wire.text))
    wrong.push(`${WIRE}: the lines that hand on are not as the program writes them`);
  const alone = copyOf(move(before, plan).files);
  for (const name of touched) alone.set(name, now.get(name));
  alone.set(WIRE, { ...wire, text });
  // Without those lines, who takes the whole of it would miss what moved. Its text is the same, see above, and below it finds the same names.
  const isWhole = (file) =>
    !touched.has(file) &&
    treeOf(before.get(file)).statements.some(
      (node) =>
        ts.isImportDeclaration(node) &&
        node.importClause?.namedBindings?.kind === ts.SyntaxKind.NamespaceImport &&
        targetIn(before, file, node.moduleSpecifier.text) === WIRE,
    );
  const wholes = plan.handsOn ? [...before.keys()].filter(isOurs).filter(isWhole) : [];
  const less = (files) => {
    const others = copyOf(files);
    for (const file of wholes) others.delete(file);
    return others;
  };
  const { wrong: others, count } = compareCode(less(before), less(alone), plan);
  wrong.push(...others);

  // What everybody can take.
  const [was, is] = [exportsOf(before, WIRE, plan.placeOf), exportsOf(now, WIRE)];
  for (const name of new Set([...was.keys(), ...is.keys()])) {
    if (was.get(name) !== is.get(name))
      wrong.push(
        `${WIRE}: ${name} should be ${was.get(name) ?? "nothing"}, but is ${is.get(name) ?? "nothing"}`,
      );
  }
  return { wrong, count, names: is.size, lines: fresh.length };
}

/** The same files, in which no class of these extends another one. */
function withoutParents(files, names) {
  const out = copyOf(files);
  for (const name of names) {
    const known = files.get(name);
    const clauses = treeOf(known)
      .statements.filter(ts.isClassDeclaration)
      .flatMap(({ heritageClauses }) => heritageClauses ?? []);
    let { text } = known;
    for (const one of clauses.toReversed()) text = text.slice(0, one.pos) + text.slice(one.end);
    out.set(name, { ...known, text });
  }
  return out;
}

/**
 * For `order.mjs` a file is loud when a class in it extends one whose methods do something outside, such as `btoa`, though no method runs
 * while it loads. Such a class can go from `wire.ts` to a part, and then that is another file in another place. **Only that is looked at
 * here:** a part that is quiet when its classes extend nothing. All else that is loud stays loud, so a call that runs while a file loads
 * keeps its place among the others. The part may be loud for nothing that `wire.ts` was not loud for, and between the two no other loud
 * file may run, whichever file is first. Gives those parts, and what is wrong.
 */
function loudParts(was, is, now, plan) {
  const own = was.loud.get(WIRE) ?? [];
  const some = goalsOf(plan).filter((to) => is.loud.get(to)?.every((why) => own.includes(why)));
  const wrong = [];
  if (some.length === 0) return { parts: new Set(), wrong };
  const alone = atLoad(codeOf(withoutParents(now, some)));
  const parts = new Set(some.filter((to) => alone.get(to).loud.length === 0));
  const isLoud = (file) => file.endsWith(".css") || (is.loud.has(file) && !parts.has(file));
  for (const first of was.loads.keys()) {
    if (!isOurs(first)) continue;
    const order = orderFrom(first, is.loads);
    const from = order.findIndex((file) => parts.has(file));
    if (from < 0) continue;
    const to = order.indexOf(WIRE);
    if (to < 0) {
      wrong.push(`With ${first} first ${order[from]} runs, and ${WIRE} does not`);
      continue;
    }
    const between = order.slice(from, to).filter(isLoud);
    if (between.length > 0)
      wrong.push(
        `With ${first} first ${between.join(", ")} runs between ${order[from]} and ${WIRE}`,
      );
  }
  return { parts, wrong };
}

/**
 * When all that `wire.ts` was loud for went to one part, that part has to run exactly where `wire.ts` did among the loud files, whichever
 * file is first. Gives that part, and what is wrong.
 */
function heirOf(was, is, plan) {
  const [heir, ...others] = goalsOf(plan);
  const why = was.loud.get(WIRE);
  const isOne = others.length === 0 && !!why && !is.loud.has(WIRE);
  if (!isOne || !is.loud.get(heir)?.every((one) => why.includes(one))) return { wrong: [] };
  const isLoud = (file) => file.endsWith(".css") || was.loud.has(file) || is.loud.has(file);
  const wrong = [];
  for (const first of was.loads.keys()) {
    if (!isOurs(first)) continue;
    const old = orderFrom(first, was.loads).map((file) => (file === WIRE ? heir : file));
    const now = orderFrom(first, is.loads).filter((file) => file !== WIRE);
    if (old.filter(isLoud).join() !== now.filter(isLoud).join())
      wrong.push(`With ${first} first ${heir} does not run where ${WIRE} did`);
  }
  return { heir, wrong };
}

/** The order in which files run, of both sides. */
export function compareLoading(before, now, { plan }) {
  const [a, b] = [loadingOf(before), loadingOf(now, true)];
  const { parts, wrong } = loudParts(a, b, now, plan);
  const { heir, wrong: misplaced } = heirOf(a, b, plan);
  wrong.push(...misplaced);
  // `wire.ts` stays loud in the old side, so its own place among the loud files is still compared. Not when it has an heir: that was looked
  // at just now.
  const loud = new Map([...b.loud].filter(([file]) => !parts.has(file) && file !== heir));
  const old = new Map([...a.loud].filter(([file]) => !heir || file !== WIRE));
  const order = compareOrder({ ...a, loud: old }, { ...b, loud }, plan);
  const [was, is] = order.circles;
  wrong.push(...order.wrong);
  if (is.length > was.length || is.flat().length > was.flat().length)
    wrong.push(`A circle of values: ${is.map((all) => all.join(", ")).join("; ")}`);
  return { ...order, wrong };
}

// --- By hand ---

function main([name, how, ref, other]) {
  const step = STEPS[name] ?? fail(`Which one? There is: ${Object.keys(STEPS).join(", ")}`);
  if (how === "--verify") {
    const before = filesOf(ref ?? fail("Of which commit?"));
    const now = other ? filesOf(other) : filesNow();
    const { wrong, count, names, lines } = compare(before, now, step);
    for (const at of strays(pathsChanged(ref, other), step))
      wrong.push(`${at}: changed, and this step does not touch it`);
    const order = wrong.length > 0 ? { wrong } : compareLoading(before, now, step);
    if (order.wrong.length > 0) {
      console.error(
        [`Not the same: ${order.wrong.length} things.`, ...order.wrong.slice(0, 60)].join("\n"),
      );
      process.exit(1);
    }
    const runs = atLoadIn(before, step.plan);
    console.log(
      [
        `The same: ${count} statements. ${WIRE} still exports ${names} names, in ${lines} new lines to its parts.`,
        `Moved, and runs while its file loads: ${runs.join(", ") || "nothing"}.`,
        `No file reads a value of a file that did not run yet: ${order.count.toLocaleString("en")} times held against the order, with each of ${order.entries.length} files first.`,
        `Circles of values: ${order.circles[0].length}, now ${order.circles[1].length}.`,
      ].join("\n"),
    );
    return;
  }
  if (how !== undefined && how !== "--dry") fail(`What is ${how}?`);
  const before = filesNow();
  const now = cut(before, step);
  const changed = [...now].filter(([file, { text }]) => before.get(file)?.text !== text);
  if (!how) write(before, now);
  for (const [file, { text }] of changed)
    console.log(`${file}: ${text.split("\n").length - 1} lines`);
  console.log(`${step.plan.name}: ${how ? "would write" : "wrote"} ${changed.length} files.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
