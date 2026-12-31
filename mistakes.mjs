// Mistakes for the list in draw/drawers.ts and for the ten pieces that came out of play.ts by hand. Planted in memory.
const NAMES = [
  ...["mess", "dealers", "waterdoors", "job", "givers", "wanted", "hits", "race", "loose", "trees", "jets", "trailers", "effects"],
  ...["halls", "raiders", "finds", "pools", "hoses", "till", "strips", "lasers", "chopper", "shells", "shots", "me", "others"],
];
/** The list, cut in its entries. */
function cut(code) {
  const head = "export const DRAWERS: readonly Drawer[] = [\n";
  const from = code.indexOf(head) + head.length;
  const end = code.indexOf("\n];", from) + 1;
  if (from < head.length || end < 1) throw new Error("no list");
  const entries = [];
  for (const line of code.slice(from, end).split("\n").slice(0, -1)) {
    const begins = /^ {2}(\{|\/\/)/.test(line) && !/^ {2}\/\//.test(entries.at(-1)?.at(-1) ?? "");
    if (begins) entries.push([line]);
    else entries.at(-1).push(line);
  }
  if (entries.length !== NAMES.length) throw new Error(`${entries.length} entries`);
  return { entries, put: (all) => code.slice(0, from) + all.map((e) => `${e.join("\n")}\n`).join("") + code.slice(end) };
}
/** [file, what it says now, what it says then]. */
const INSIDE = {
  "aim before the return": ["myself", "    if (leans === null) return;\n    drawAim(life, flow, world);", "    drawAim(life, flow, world);\n    if (leans === null) return;"],
  "leans out of a tank": ["myself", "    if (isTank(car)) return;\n", ""],
  "always the seat at the wheel": ["myself", "hero.rides ? seatOfMine(world, others, car) : 0", "0"],
  "on foot in a car too": ["myself", "armed, swingOf(world), clock, seat);\n    return;", "armed, swingOf(world), clock, seat);"],
  "on foot in the crane too": ["myself", "[255, 214, 120, 60 + 90 * life.dark]);\n    return;", "[255, 214, 120, 60 + 90 * life.dark]);"],
  "hook that holds is not wider": ["myself", "world.machines.holds ? 2.6 : 1.6", "1.6"],
  "on the street from the metro": ["myself", "if (metroOf(world) === null) drawMyself", "drawMyself"],
  "a cube is a car too": ["loose", "    if (isCube(world, c)) continue;\n", ""],
  "containers forgotten": ["loose", "UNLOADED.get(c) ?? 0", "0"],
  "ramps of a ferry up": ["loose", "down: town.ships.rampsOf(c)", "down: undefined"],
  "the law without lights": ["loose", "const law = town.hasSiren(c);", "const law = false;"],
  "who sits on a bike": ["loose", 'c.vehicle.family === "bike" ? sittersOf(world, others, c) : plain', "plain"],
  "nobody drives": ["loose", "town.driverOf(c) !== null || law", "law"],
  "a sunk trailer is dry": ["loose", "if (t.sunk !== undefined) {", "if (false) {"],
  "a car on fire is a tree": ["brigade", "if (f.tree) burningTree", "burningTree"],
  "no water of their own": ["brigade", "...(world.jet ? [world.jet] : [])", ""],
  "the metro in the street": ["halls", "if (!hall.deep) drawHall", "drawHall"],
  "the elevated in the metro": ["halls", "if (h.deep) drawHall", "drawHall"],
  "officers over your head": ["halls", "if (up > 2.4 || Math.hypot(w.x", "if (Math.hypot(w.x"],
  "officers a floor lower": ["halls", "up < -2.4 ? life.low : life.inner);", "life.inner);"],
  "helicopter when away too": ["drawers", "world.town.flying && !world.away", "world.town.flying"],
  "no hall, and still a bag": ["drawers", "  if (at.world.hall) draw(at);", "  draw(at);"],
  "not below while below": ["play", "  life.below = true;\n", ""],
  "below stays on": ["play", "  life.below = false;\n", ""],
  "a pole leans to 60 degrees": ["mess", "(part * Math.PI) / 2", "(part * Math.PI) / 3"],
  "below is not cleared":["play", "  life.clear();\n", ""],
};

/** Which file a mistake is in. */
export const fileOf = (name) => (name.startsWith("in > ") ? INSIDE[name.slice(5)][0] : "drawers");
export function planted(code, name) {
  if (name.startsWith("in > ")) {
    const [, was, is] = INSIDE[name.slice(5)];
    if (code.split(was).length !== 2) throw new Error(`${name}: there ${code.split(was).length - 1} times`);
    return code.replace(was, () => is);
  }
  const [what, which] = name.split(" > ");
  const { entries, put } = cut(code);
  const k = NAMES.indexOf(which);
  if (what === "swap") return put([...entries.slice(0, k), entries[k + 1], entries[k], ...entries.slice(k + 2)]);
  return put(entries.filter((_, n) => n !== k));
}
export const all = () => [
  "none",
  ...NAMES.slice(0, -1).map((n) => `swap > ${n}`),
  ...NAMES.map((n) => `skip > ${n}`),
  ...Object.keys(INSIDE).map((n) => `in > ${n}`),
];
