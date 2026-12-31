// Only for `plant/alone.test.mjs`: starts a process that starts another one, and that one goes on for ever. It writes its number to the
// file that this gets. With `stuck` behind it all of it is stopped as soon as that number is there.
import { existsSync } from "node:fs";
import { starts } from "../plant/group.mjs";

const [to, how] = process.argv.slice(2);
const ever = `
  require("node:fs").writeFileSync(${JSON.stringify(to)}, String(process.pid));
  setInterval(() => {}, 1000);`;
const between = `
  require("node:child_process").spawnSync(process.execPath, ["-e", ${JSON.stringify(ever)}]);`;
const { wasStuck } = await starts(process.execPath, ["-e", between], {
  ...{ cwd: import.meta.dirname, env: {} },
  isStuck: () => how === "stuck" && existsSync(to),
});
process.exitCode = wasStuck ? 7 : 1;
