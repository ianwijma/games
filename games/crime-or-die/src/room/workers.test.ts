/**
 * Every worker of the game is started by its path, and that is only a text: with a wrong one no type is red, and the page waits for ever.
 * So here is who starts which file, and that it is there.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const files: Readonly<Record<string, string>> = import.meta.glob(
  ["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);

test("every path of a worker is that of a file", () => {
  const paths = Object.entries(files).flatMap(([from, text]) =>
    [...text.matchAll(/new Worker\(\s*new URL\(\s*"([^"]+)"/g)].map(([, to = ""]) => ({
      from: join("room", from),
      to: join("room", from, "..", to),
    })),
  );
  for (const { from, to } of paths)
    expect(existsSync(join(import.meta.dirname, "..", to)), `${to}, for ${from}`).toBe(true);
  expect(paths.map(({ from, to }) => `${from} starts ${to}`).sort()).toEqual([
    "designer/Designer.tsx starts designer/worker.ts",
    "room/Board.tsx starts designer/worker.ts",
    "room/module.ts starts room/worker.ts",
    "room/worldmap.tsx starts designer/worker.ts",
    "sound/mixer.ts starts sound/baker.ts",
  ]);
});
