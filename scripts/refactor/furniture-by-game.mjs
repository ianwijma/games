// Part F1b of the refactor of Crime or Die: cuts `draw/gamethings.ts` in files. What a game is played at goes to `draw/games/<game>.ts`, the rest
// by kind, and what more of them use to `draw/gameparts.ts`. It runs once, and goes away with the last push.
//
//   node scripts/refactor/furniture-by-game.mjs                 # the move
//   node scripts/refactor/furniture-by-game.mjs --verify <rev>  # every thing and every helper is there once, letter for letter
//
// It reads the file as a tree. A thing goes with the comments above it, and its text does not change, but for `GAMES.claw`, that is `CLAW.claw`
// then. A helper or a colour that only one of the files uses goes along to that one. `draw/gamethings.ts` itself is written by hand after it.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "../..");
const DRAW = "games/crime-or-die/src/draw";
const OLD = `${DRAW}/gamethings.ts`;
const PARTS = "gameparts.ts";

/** Each new file: what it calls its things, which those are in the order of the old file, and what stands at its top. */
const FILES = {
  "games/slots.ts": [
    "SLOTS",
    "slot bandit slotring",
    "The slot machines, as they stand in a room: one against a wall, one with an arm, and six in a ring.",
  ],
  "games/blackjack.ts": ["BLACKJACK", "blackjack", "The blackjack table, as it stands in a room."],
  "games/roulette.ts": [
    "ROULETTE",
    "roulette robotroulette",
    "Roulette, as it stands in a room: the long table, and a round one that runs by itself.",
  ],
  "games/baccarat.ts": ["BACCARAT", "baccarat", "The baccarat table, as it stands in a room."],
  "games/moneywheel.ts": ["MONEYWHEEL", "moneywheel", "The money wheel, as it stands in a room."],
  "games/dice.ts": ["DICE", "sicbo", "Three dice under a dome, as the table stands in a room."],
  "games/craps.ts": ["CRAPS", "craps", "The table for two dice, as it stands in a room."],
  "games/race.ts": [
    "RACE",
    "horserace derby",
    "Tin Crooks, as it stands in a room: a long track with six stools, and a cabinet for two.",
  ],
  "games/poker.ts": ["POKER", "poker", "The poker table, as it stands in a room."],
  "games/claw.ts": [
    "CLAW",
    "claw claws giantclaw evidence",
    "The claw machines, as they stand in a room.",
  ],
  "games/pusher.ts": [
    "PUSHER",
    "pusher roundpusher pennycarousel",
    "The coin pushers, as they stand in a room.",
  ],
  "games/brakes.ts": [
    "BRAKES",
    "racer racers moto",
    "No Brakes, as it stands in a room. `arcadegame` is one too, and is in `shopthings.ts`: a bar has it as well.",
  ],
  "games/bonk.ts": ["BONK", "hammer", "Bonk a Cop, as it stands in a room."],
  "games/cans.ts": ["CANS", "lightgun gunbooth", "Uncanny, the tin cans, as it stands in a room."],
  "arcadethings.ts": [
    "ARCADE",
    "fighter cocktail jetski dance drums photobooth roller hoops bigwheel stopper boxer capsules picklock changer prizewall hockey pinball pool foosball darts twoup",
    "What stands in an arcade, a bar or a casino and only plays for itself: nobody can sit down at it yet. What they can play is in `games/`.",
  ],
  "hallthings.ts": [
    "HALL",
    "podium pitrope roundbar taxman",
    "What stands between the tables of a casino: where the boss of a pit watches, a rope, a bar you can walk round, and the taxman.",
  ],
  "clubthings.ts": [
    "CLUB",
    "stage dancefloor djbooth velvet",
    "What stands in a club, with who dances there.",
  ],
};

const read = (text) => {
  const tree = ts.createSourceFile("gamethings.ts", text, ts.ScriptTarget.ESNext, true);
  const fail = (why) => {
    throw new Error(why);
  };
  /** With the comments above it, but not those that only say which section begins. */
  const whole = (node) => {
    const own = (ts.getLeadingCommentRanges(text, node.getFullStart()) ?? []).filter(
      (c) => !text.slice(c.pos, c.end).startsWith("// ---"),
    );
    const from = own[0]?.pos ?? node.getStart();
    return text.slice(from, node.end);
  };
  /** What it takes from outside: not what it makes itself, such as a parameter with the name of a helper, and not `o.box`. */
  const namesIn = (node) => {
    const [all, own] = [new Set(), new Set()];
    const walk = (n) => {
      if (ts.isIdentifier(n)) {
        if (n.parent.name !== n) all.add(n.text);
        else if (!ts.isPropertyAccessExpression(n.parent)) own.add(n.text);
      }
      ts.forEachChild(n, walk);
    };
    walk(node);
    return all.difference(own);
  };
  const things = new Map();
  /** In the order of the file: each top-level constant or function that is no import and no list of things. */
  const helpers = new Map();
  for (const s of tree.statements) {
    if (ts.isImportDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s))
      continue;
    if (ts.isFunctionDeclaration(s)) {
      helpers.set(s.name.text, { text: whole(s), uses: namesIn(s) });
      continue;
    }
    if (!ts.isVariableStatement(s)) fail(`What is this? ${s.getText().slice(0, 60)}`);
    const [d] = s.declarationList.declarations;
    if (d.name.text === "GAMES_STILL") continue;
    if (d.name.text !== "GAMES") {
      helpers.set(d.name.text, { text: whole(s), uses: namesIn(s) });
      continue;
    }
    for (const p of d.initializer.expression.properties) {
      things.set(p.name.text, { text: whole(p), uses: namesIn(p) });
    }
  }
  return { things, helpers };
};

/** All helpers that these names need, also by way of each other. */
function needs(names, helpers) {
  const all = new Set();
  const add = (name) => {
    if (all.has(name) || !helpers.has(name)) return;
    all.add(name);
    for (const n of helpers.get(name).uses) if (n !== name) add(n);
  };
  for (const n of names) add(n);
  return all;
}

const unexported = (text) => text.replace(/^export (?=const|function)/m, "");
const exported = (text) => text.replace(/^(?=(const|function) )/m, "export ");

function plan(text) {
  const { things, helpers } = read(text);
  const taken = Object.values(FILES).flatMap(([, names]) => names.split(" "));
  const wrong = [...things.keys()].filter((n) => taken.filter((t) => t === n).length !== 1);
  if (wrong.length > 0 || taken.length !== things.size) {
    throw new Error(`Each thing goes to one file: ${wrong.join(", ")}`);
  }
  const uses = new Map(
    Object.entries(FILES).map(([file, [, names]]) => {
      const all = names.split(" ").flatMap((n) => [...things.get(n).uses]);
      return [file, needs(all, helpers)];
    }),
  );
  /** Where a helper goes: to the only file that needs it, or to the shared one. */
  const home = new Map(
    [...helpers.keys()].map((h) => {
      const by = [...uses].filter(([, all]) => all.has(h)).map(([file]) => file);
      if (by.length === 0) throw new Error(`Nobody uses ${h}`);
      return [h, by.length === 1 ? by[0] : PARTS];
    }),
  );
  return { things, helpers, home };
}

const list = (names) => [...names].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
/** The imports that a text needs. */
function importsOf(body, home, file) {
  const up = file.startsWith("games/") ? "../" : "./";
  const has = (name) => new RegExp(`\\b${name}\\b`).test(body);
  const out = [];
  if (has("Rgb"))
    out.push(`import type { Rgb } from "${up}../shops/kind";`.replace("./../", "../"));
  const parts = [...home]
    .filter(([h, to]) => to === PARTS && file !== PARTS && has(h))
    .map(([h]) => h);
  if (parts.length > 0) out.push(`import { ${list(parts).join(", ")} } from "${up}gameparts";`);
  const solids = [
    ...(has("Colour") ? ["type Colour"] : []),
    ...(has("PATTERN") ? ["PATTERN"] : []),
    ...(has("Solids") ? ["type Solids"] : []),
  ];
  if (solids.length > 0) out.push(`import { ${solids.join(", ")} } from "${up}solids";`);
  const types = ["Ask", "Things"].filter(has);
  if (types.length > 0) out.push(`import type { ${types.join(", ")} } from "${up}thing";`);
  return out.join("\n");
}

/** The name of each new file, and its text. */
function filesOf(text) {
  const { things, helpers, home } = plan(text);
  const at = (file) => [...home].filter(([, to]) => to === file).map(([h]) => h);
  const out = new Map();
  const shared = at(PARTS)
    .map((h) => exported(helpers.get(h).text))
    .join("\n");
  const top =
    "/** What the drawings of more than one casino or arcade game have in common: colours, a cabinet, a stool, and what turns or goes to and fro. */";
  out.set(PARTS, `${top}\n${importsOf(shared, home, PARTS)}\n\n${shared}\n`);
  for (const [file, [name, names, about]] of Object.entries(FILES)) {
    const own = at(file).map((h) => unexported(helpers.get(h).text));
    const all = names.split(" ").map((n) => things.get(n).text.replaceAll("GAMES.", `${name}.`));
    const body = [
      ...(own.length > 0 ? [own.join("\n"), ""] : []),
      `export const ${name} = {`,
      ...all.map((t) => `  ${t.replace(/,$/, "")},`),
      "} satisfies Things;",
    ].join("\n");
    out.set(file, `/** ${about} */\n${importsOf(body, home, file)}\n\n${body}\n`);
  }
  return out;
}

const before = (rev) =>
  execFileSync("git", ["show", `${rev}:${OLD}`], { cwd: ROOT, encoding: "utf8" });

const at = process.argv.indexOf("--verify");
if (at < 0) {
  const files = filesOf(readFileSync(join(ROOT, OLD), "utf8"));
  for (const [file, text] of files) {
    const path = join(ROOT, DRAW, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    console.log(`${file}: ${text.split("\n").length - 1} lines`);
  }
} else {
  // Shares nothing with the move but the reading of a tree: it takes every thing and helper of the old file, and looks for it in the new ones.
  const rev = process.argv[at + 1];
  const old = read(before(rev));
  const files = [PARTS, ...Object.keys(FILES)].map((file) => [
    file,
    readFileSync(join(ROOT, DRAW, file), "utf8"),
  ]);
  let wrong = 0;
  const seen = (what, text) => {
    const by = files.filter(([, t]) => t.includes(text)).map(([file]) => file);
    if (by.length === 1) return;
    wrong++;
    console.log(`${what} is in ${by.length} files: ${by.join(", ")}`);
  };
  let letters = 0;
  for (const [name, { text }] of old.things) {
    letters += text.length;
    seen(name, `  ${text.replace("GAMES.claw", "CLAW.claw")},\n`);
  }
  for (const [name, { text }] of old.helpers) {
    letters += unexported(text).length;
    seen(name, unexported(text).replace(/^(\/\*\*[\s\S]*?\*\/\n)?/, ""));
  }
  const count = `${old.things.size} things and ${old.helpers.size} helpers, ${letters} letters`;
  console.log(
    wrong === 0 ? `The same: ${count}, each in one file.` : `NOT the same: ${wrong} of ${count}`,
  );
  if (wrong > 0) process.exitCode = 1;
}
