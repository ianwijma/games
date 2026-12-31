// node rest.mjs <results.json>: as a list, what nobody noticed there, and what was not planted yet. With the control first.
import { readFileSync } from "node:fs";
import { all } from "./mistakes.mjs";

const done = JSON.parse(readFileSync(process.argv[2], "utf8"));
const bad = (r) => !r || r.failed.length === 0 || r.failed[0].startsWith("NO RESULT");
console.log(JSON.stringify(["none", ...all().filter((n) => n !== "none" && bad(done[n]))]));
