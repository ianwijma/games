/**
 * Every worker of the game is started by its path, and that is only a text: with a wrong one no type is red, and the page waits for ever.
 * So here is who starts which file, and that it is there.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const SRC = join(import.meta.dirname, "..");

test("every path of a worker is that of a file", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
  const starts = files
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .flatMap((from) => {
      const text = readFileSync(join(SRC, from), "utf8");
      const all = text.matchAll(/new Worker\(\s*new URL\(\s*"([^"]+)"/g);
      return Array.from(all, ([, to = ""]) => ({ from, to: join(from, "..", to) }));
    });
  for (const { from, to } of starts)
    expect(existsSync(join(SRC, to)), `${to}, for ${from}`).toBe(true);
  expect(starts.map(({ from, to }) => `${from} starts ${to}`).sort()).toEqual([
    "designer/Designer.tsx starts designer/worker.ts",
    "room/Board.tsx starts designer/worker.ts",
    "room/module.ts starts room/worker.ts",
    "room/worldmap.tsx starts designer/worker.ts",
    "sound/mixer.ts starts sound/baker.ts",
  ]);
});
