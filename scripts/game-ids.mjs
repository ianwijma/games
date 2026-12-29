// Prints the ids of the games the site ships, sorted and comma-separated: the value of the relay's
// ALLOWED_GAMES. The Release workflow writes it to the homelab repository when it deploys, so a
// release that adds a game also lets the relay accept it (docs/releasing.md).
//
// The list is the catalog (apps/web/src/catalog.ts). The relay checks a game's `id`, not its
// slug, so this fails when a slug has no game with that id in the file its package exports as
// "./game". Without that export it is games/<slug>/src/game.ts.
//
// Usage: node scripts/game-ids.mjs
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The slugs in the source of catalog.ts, in file order. */
export function catalogSlugs(source) {
  return [...source.matchAll(/\bslug:\s*"([^"]*)"/g)].map((match) => match[1]);
}

/** True when the source of a game.ts defines a game with this id. */
export function definesGame(source, id) {
  return source.split("\n").some((line) => line.trim() === `id: "${id}",`);
}

/** The file in a game's folder that defines it. */
function gameFile(folder) {
  const manifest = path.join(folder, "package.json");
  const { exports = {} } = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")) : {};
  return path.join(folder, exports["./game"] ?? path.join("src", "game.ts"));
}

/** The ids of the games in the catalog under `root`, sorted. Throws when the catalog is not usable. */
export function gameIds(root) {
  const catalog = path.join(root, "apps", "web", "src", "catalog.ts");
  const slugs = catalogSlugs(readFileSync(catalog, "utf8"));
  if (slugs.length === 0) throw new Error(`no games found in ${catalog}`);
  for (const slug of slugs) {
    if (!ID.test(slug)) throw new Error(`"${slug}" in ${catalog} is not a valid game id`);
    if (slugs.indexOf(slug) !== slugs.lastIndexOf(slug)) {
      throw new Error(`"${slug}" is in ${catalog} more than once`);
    }
    const game = gameFile(path.join(root, "games", slug));
    if (!existsSync(game) || !definesGame(readFileSync(game, "utf8"), slug)) {
      throw new Error(
        `"${slug}" is in ${catalog}, but ${game} does not define a game with id "${slug}"`,
      );
    }
  }
  return slugs.toSorted();
}

// Run as a script (not when the tests import it).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(gameIds(path.resolve(import.meta.dirname, "..")).join(","));
  } catch (error) {
    console.error(`game-ids: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
