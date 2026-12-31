// Part S4 of the refactor of Crime or Die: cuts `designer.css` in slices, and leaves an index in its place that imports them in
// the order of the old file. It ran once, kept to read. To run it again, first put the whole sheet back in `designer.css`.
//
//   node scripts/refactor/css-slices.mjs
//
// It reads the sheet as rules, with `rulesOf` of `css-same.mjs`: a slice begins right behind the last rule of the one before it,
// so with the comment above its own first rule, and never inside an `@media` block. No byte of a rule, a comment or white space
// changes, and before it writes anything it checks that with the same `compare` that proves it afterwards:
//
//   node scripts/css-same.mjs <commit before the cut>:games/crime-or-die/src/designer/designer.css \
//     games/crime-or-die/src/designer/designer.css
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare, rulesOf, slicesOf } from "../css-same.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SHEET = "games/crime-or-die/src/designer/designer.css";
const FOLDER = "sheet";

/**
 * In the order of the sheet. `first`: how the first rule of the slice begins. It is looked for behind the slice before it.
 *
 * No slice begins behind an empty line: that line would be at the edge of a file, where the formatter does not allow it, and
 * without it the bytes are not the same. So `map` begins at the board of a stop.
 */
const SLICES = [
  {
    name: "page",
    first: ".cod-designer {",
    about: "The map maker's page: its bar, menus and pop-ups, the settings, the score, a building",
  },
  {
    name: "hud",
    first: ".cod-designer:has(.cod-play) {",
    about: "While you play: the whole screen, cash, minimap, clock, and who is after you",
  },
  { name: "phone", first: ".cod-phone-back {", about: "The phone and its apps" },
  {
    name: "street",
    first: ".cod-play .cod-play-enter {",
    about: "What comes up by itself: the name of a shop, a shut door, what the police do",
  },
  {
    name: "shop",
    first: ".cod-play footer {",
    about: "The foot of the screen, the sign at a stop, and what a shop sells",
  },
  {
    name: "weapons",
    first: ".cod-designer .cod-play button {",
    about: "The buttons to act and to hit, what is in your hands, and the wheel to choose from",
  },
  {
    name: "health",
    first: ".cod-play .cod-play-found {",
    about: "What you picked up, helping somebody, health, and what you see when it goes wrong",
  },
  {
    name: "trips",
    first: ".cod-follow {",
    about: "Following a vehicle, and planning a trip",
  },
  {
    name: "map",
    first: ".cod-board-ends {",
    about: "The board of a stop, and the map itself with its names, buttons and status",
  },
  {
    name: "narrow",
    first: ".cod-narrow-only {",
    about: "All of the above on a narrow screen and a phone, and with less movement",
  },
];

const fail = (why) => {
  throw new Error(why);
};

const file = path.join(ROOT, SHEET);
const css = readFileSync(file, "utf8");
if (isIndex()) {
  console.log(`${SHEET} is already cut, nothing to do.`);
  process.exit(0);
}
const lines = css.split("\n");
const rules = rulesOf(css, SHEET);

/** With nothing but imports in it the sheet was cut before. */
function isIndex() {
  try {
    return slicesOf(css).length > 0;
  } catch {
    return false;
  }
}

/** The last line of the rule that begins at `from`. Until then it is not a whole rule, and `rulesOf` says so. */
function endOf(from) {
  for (let to = from; to <= lines.length; to++) {
    try {
      if (rulesOf(lines.slice(from - 1, to).join("\n")).length === 1) return to;
    } catch {
      // Not whole yet.
    }
  }
  return fail(`${SHEET}:${from} has no end`);
}

// Where every slice begins: its first rule, by its place in the list of rules.
let after = -1;
const starts = SLICES.map(({ name, first }) => {
  after = rules.findIndex((rule, k) => k > after && rule.text.startsWith(first));
  if (after < 0) fail(`${name}: no rule begins with ${first}`);
  return after;
});
if (starts[0] !== 0) fail(`The first slice does not begin with the first rule of ${SHEET}`);

const froms = starts.map((k) => (k === 0 ? 1 : endOf(rules[k - 1].line) + 1));
const slices = SLICES.map(({ name, about }, k) => {
  const [from, next] = [froms[k], froms[k + 1]];
  const own = lines.slice(from - 1, next === undefined ? undefined : next - 1).join("\n");
  const text = next === undefined ? own : `${own}\n`;
  return { name: `${FOLDER}/${name}.css`, css: text, about, from, to: (next ?? lines.length) - 1 };
});

const index = `/*
 * The map maker's page, and the screen while you play. Whoever needs one slice loads this file, so all of them.
 * The order counts: a later rule wins from an earlier one that is as strong. So a slice keeps its place in this list.
 */
${slices.map((s) => `\n/* ${s.about}. */\n@import "./${s.name}";\n`).join("")}`;

const named = slicesOf(index);
if (named.join() !== slices.map((s) => `./${s.name}`).join()) fail("The index has another order");
const many = compare({ name: SHEET, css }, slices);

mkdirSync(path.join(path.dirname(file), FOLDER), { recursive: true });
for (const s of slices) writeFileSync(path.join(path.dirname(file), s.name), s.css);
writeFileSync(file, index);
for (const s of slices) console.log(`${s.name}  ${s.from}-${s.to}  ${s.about}`);
console.log(`${many} rules in ${slices.length} slices.`);
