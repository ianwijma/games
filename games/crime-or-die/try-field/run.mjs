// TRY-OUT for task 12, never merged. Makes one program of a file here, as the site does it, and runs that:
//   node try-field/run.mjs measure ring,open 3
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const [, , name = "measure", ...rest] = process.argv;
const outDir = join(here, "out");
mkdirSync(outDir, { recursive: true });
await build({
  configFile: false,
  logLevel: "error",
  root: here,
  build: {
    ...{ ssr: join(here, `${name}.ts`), outDir, emptyOutDir: false, minify: false, target: "node24" },
    rollupOptions: { output: { entryFileNames: `${name}.mjs`, inlineDynamicImports: true } },
  },
});
const { status } = spawnSync(process.execPath, [join(outDir, `${name}.mjs`), ...rest], { stdio: "inherit" });
process.exit(status ?? 1);
