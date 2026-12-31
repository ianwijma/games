// Whether each inline piece of the old drawPlay and drawBelow stands in its new file, word for word (only the indent may differ).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ROOT = "/tmp/s2-base";
const D = "games/crime-or-die/src/draw/";
const old = execFileSync("git", ["show", `t3/cod-refactor-s2-files:${D}play.ts`], { cwd: ROOT, encoding: "utf8" });
const flat = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
const [play, below] = [old.slice(old.indexOf("export function drawPlay"), old.indexOf("/**\n * The floor")), old.slice(old.indexOf("export function drawBelow"))];
const piece = (text, from, to) => {
  const [a, b] = [text.indexOf(from), text.indexOf(to)];
  if (a < 0 || b < a) throw new Error(`no ${from}`);
  return flat(text.slice(a, b));
};
const all = [
  ["the loop over loose cars", "loose", piece(play, "  const [ship, off]", "  for (const f of world.fires)")],
  ["trees on fire", "brigade", piece(play, "  for (const f of world.fires)", "  for (const j of [")],
  ["jets of water", "brigade", piece(play, "  for (const j of [", "  for (const t of world.trailers)")],
  ["the trailers", "loose", piece(play, "  for (const t of world.trailers)", "  drawEffects(")],
  ["halls of the elevated", "halls", piece(play, "  for (const hall of world.halls)", "  drawFinds(")],
  ["halls of the metro", "halls", piece(below, "  for (const h of world.halls)", "  // Officers")],
  ["the officers", "halls", piece(below, "  for (const w of hall?.deep", "  const at =")],
  ["the spikes", "drawers", piece(play, "  for (const o of world.town.strips)", "  drawLasers(")],
  ["the helicopter", "drawers", piece(play, "  if (world.town.flying", "  drawShells(")],
  ["the tail", "myself", piece(play, "  // The camera stays", "\n}\n")],
];
for (const [name, file, text] of all) {
  const now = flat(readFileSync(`${ROOT}/${D}${file}.ts`, "utf8"));
  console.log(`${now.split(text).length === 2 ? "same, once" : "NOT THE SAME"}: ${name} (${text.split("\n").length} lines) in ${file}.ts`);
}
