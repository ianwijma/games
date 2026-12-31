// Starts Vitest for the planter, and stops all that it started: when it hangs, and when the planter itself is stopped. A process with a
// mistake in it can go on for ever, also when Vitest is gone, so each start is a group of its own.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [groups, folders] = [new Set(), new Set()];
const stops = (pid) => {
  try {
    process.kill(-pid, "SIGKILL");
  } catch (error) {
    // It was just gone.
    if (error.code !== "ESRCH") throw error;
  }
};
const cleans = () => {
  for (const pid of groups) stops(pid);
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
};
let isWatching = false;
/** Only from the first start on: whoever just reads this file keeps their own way to stop. */
function watches() {
  if (isWatching) return;
  isWatching = true;
  process.on("exit", cleans);
  // 128 and the number of the signal, as a shell says it.
  for (const [signal, code] of [
    ["SIGINT", 130],
    ["SIGTERM", 143],
    ["SIGHUP", 129],
  ])
    process.on(signal, () => process.exit(code));
}

/** A folder for one run, that also goes when the planter is stopped. `drops` takes it away. */
export function makesFolder() {
  watches();
  const folder = mkdtempSync(join(tmpdir(), "plant-"));
  folders.add(folder);
  const drops = () => {
    rmSync(folder, { recursive: true, force: true });
    folders.delete(folder);
  };
  return { folder, drops };
}

/** Runs this. `isStuck`: asked every second, and then all of it is stopped. */
export function starts(command, args, { cwd, env, isStuck }) {
  watches();
  return new Promise((done, fails) => {
    const ran = spawn(command, args, { cwd, env: { ...process.env, ...env }, detached: true });
    groups.add(ran.pid);
    let said = "";
    for (const pipe of [ran.stdout, ran.stderr]) pipe.on("data", (more) => (said += more));
    let wasStuck = false;
    const watch = setInterval(() => {
      if (wasStuck || !isStuck()) return;
      wasStuck = true;
      stops(ran.pid);
    }, 1000);
    const ends = () => {
      clearInterval(watch);
      groups.delete(ran.pid);
    };
    ran.on("error", (error) => {
      ends();
      fails(error);
    });
    ran.on("close", (status, signal) => {
      ends();
      done({ status: status ?? signal, wasStuck, said: said.slice(-3000) });
    });
  });
}

/** Vitest with these tests, and with `plant-tests.config.mjs`. */
export const playsTests = (root, tests, env, isStuck, more = []) =>
  starts(
    "npx",
    [
      ...["vitest", "run", "--config", join(import.meta.dirname, "../plant-tests.config.mjs")],
      ...["--root", root, ...more, ...tests],
    ],
    { cwd: root, env, isStuck },
  );
