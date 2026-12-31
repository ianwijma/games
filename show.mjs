// node show.mjs <results.json> [all]: what was not noticed, and what only the world `everything` noticed.
import { readFileSync } from "node:fs";

const [file, more] = process.argv.slice(2);
const all = Object.entries(JSON.parse(readFileSync(file, "utf8")));
const most = Math.max(...all.map(([, r]) => r.ran));
const kinds = { broken: [], green: [], fresh: [], old: [] };
for (const [name, r] of all) {
  const old = r.failed.filter((f) => !f.startsWith("everything"));
  if (r.failed[0]?.startsWith("CAPPED")) kinds.old.push(`${name}: ${r.failed[0]}`);
  else if (r.ran !== most || !r.planted) kinds.broken.push(`${name}: ${r.failed[0]?.slice(0, 300)}`);
  else if (r.failed.length === 0) kinds.green.push(name);
  else if (old.length === 0) kinds.fresh.push(name);
  else kinds.old.push(`${name}: ${[...new Set(old.map((f) => f.split(":")[0]))].join(" ")}`);
}
console.log(`${all.length} done, ${kinds.old.length} seen by an older world`);
console.log(`\nDID NOT RUN (${kinds.broken.length})\n${kinds.broken.join("\n")}`);
console.log(`\nNOT NOTICED (${kinds.green.length})\n${kinds.green.join("\n")}`);
console.log(`\nONLY BY everything (${kinds.fresh.length})\n${kinds.fresh.join("\n")}`);
if (more) console.log(`\nBY AN OLDER WORLD\n${kinds.old.join("\n")}`);
