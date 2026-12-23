import { it } from "vitest";
import { buildChecks } from "./saves.checks";
import { buildDemo, buildStep2, buildTools } from "./saves.fixtures";

/** `PRINT_SAVE=1 npx vitest run src/saves.print.test.ts` prints the step 2 fixture (`test/saves/step2.json`). */
it.skipIf(!process.env.PRINT_SAVE)("prints step2", () => {
  process.stdout.write(`@@step2.json\n${JSON.stringify(buildStep2())}\n@@end\n`);
});

/** The same for the tools fixture (`test/saves/tools.json`, version 19). */
it.skipIf(!process.env.PRINT_SAVE)("prints tools", () => {
  process.stdout.write(`@@tools.json\n${JSON.stringify(buildTools())}\n@@end\n`);
});

/** The demo world for the designer's video (3A): a save to import, read from the printed text. */
it.skipIf(!process.env.PRINT_SAVE)("prints demo", () => {
  process.stdout.write(`@@demo.json\n${JSON.stringify(buildDemo())}\n@@end\n`);
});

/** The checks world for browser checks (`saves.checks.ts`): the same, printed as `@@checks.json`. */
it.skipIf(!process.env.PRINT_SAVE)("prints checks", () => {
  process.stdout.write(`@@checks.json\n${JSON.stringify(buildChecks())}\n@@end\n`);
});
