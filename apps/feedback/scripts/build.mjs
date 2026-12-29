// Bundles the server into dist/main.js. The version of this release and the games in it go in as constants: labels on GitHub are
// made only from those, so nobody can make up new ones.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { catalogSlugs } from "../../../scripts/game-ids.mjs";

const at = (path) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const { version } = JSON.parse(readFileSync(at("package.json"), "utf8"));
// Games with a room, and those without one when the site has them.
const lists = ["apps/web/src/catalog.ts", "apps/web/src/solo.ts"].map(at).filter(existsSync);
const games = lists.flatMap((list) => catalogSlugs(readFileSync(list, "utf8")));
await build({
  absWorkingDir: at("apps/feedback"),
  ...{ entryPoints: ["src/main.ts"], outfile: "dist/main.js" },
  ...{ bundle: true, platform: "node", format: "esm", target: "node22" },
  define: { "process.env.BUILT": JSON.stringify(JSON.stringify({ version, games })) },
});
// Without them it still runs, and every report would lose its labels without a word.
const made = readFileSync(at("apps/feedback/dist/main.js"), "utf8");
if (games.length === 0 || !games.every((id) => made.includes(id)) || !made.includes(version)) {
  throw new Error("dist/main.js does not know its version and games: see `known` in src/main.ts");
}
console.log(`dist/main.js: version ${version}, games ${games.join(", ")}`);
