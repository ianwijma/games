/// <reference types="node" />
/**
 * Prints the checked-in save fixtures to stdout, one JSON line each (`PRINT_SAVE=1 npx vitest run
 * src/saves.print.test.ts`). The lines are pasted into `test/saves/*.json` with the file tools; this
 * test never writes a file. Skipped in every normal run.
 */
import { describe, it } from "vitest";
import { buildD4, buildD4AtLimit } from "./saves.fixtures";

describe("print the save fixtures", () => {
  it.skipIf(!process.env.PRINT_SAVE)("prints d4 and d4-at-limit", () => {
    process.stdout.write(`@@d4.json\n${JSON.stringify(buildD4())}\n@@end\n`);
    process.stdout.write(`@@d4-at-limit.json\n${JSON.stringify(buildD4AtLimit())}\n@@end\n`);
  });
});
