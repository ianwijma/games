import { it } from "vitest";
import { buildStep2 } from "./saves.fixtures";

/** `PRINT_SAVE=1 npx vitest run src/saves.print.test.ts` prints the step 2 fixture (`test/saves/step2.json`). */
it.skipIf(!process.env.PRINT_SAVE)("prints step2", () => {
  process.stdout.write(`@@step2.json\n${JSON.stringify(buildStep2())}\n@@end\n`);
});
