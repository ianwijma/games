/**
 * The page that every picture command of `map.mjs` opens: does it start? It gets the code of the game without a build of the site, so what
 * only the site has is not there (issue 764). No browser here, so a graphics card that draws nothing takes its place.
 */
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { Card, canvasOn, plainCanvas } from "../src/draw/testcard";

/** Written like this, `scripts/tests-to-run.mjs` finds all that the page uses. */
const PAGE = fileURLToPath(new URL("./page.ts", import.meta.url));

test("starts in a browser, where there is no `process`", async () => {
  const made = await build({
    ...{ configFile: false, logLevel: "error", ssr: { noExternal: true } },
    build: {
      // As the server of the command does it. So as for Node, because a build for a browser fills in `process.env` by itself, and with all
      // code, also what the page never uses: a file that stops while it loads stops the page.
      ...{ write: false, minify: false, target: "esnext", ssr: PAGE },
      rollupOptions: { treeshake: false, output: { format: "cjs" } },
    },
  });
  const [file, ...others] = [made].flat().flatMap((one) => ("output" in one ? one.output : []));
  if (file?.type !== "chunk" || others.length > 0) throw new Error("It is not one file");
  const window: { cod?: Record<string, unknown> } = {};
  const document = {
    querySelector: () => canvasOn(new Card(), 800, 600),
    createElement: plainCanvas,
  };
  new Function("window", "document", "process", "exports", file.code)(
    window,
    document,
    undefined,
    {},
  );
  // The command waits for this one, and then asks for its map and its pictures.
  expect(window.cod).toMatchObject({ load: expect.any(Function), single: expect.any(Function) });
});
