// Puts one page with all it needs in a folder, for `pa publish`.
// Usage: node publish.mjs <custom|real> <folder with live.js and maps/> <folder to make>
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [name, engine, out] = process.argv.slice(2);
if (!["custom", "real"].includes(name) || !engine || !out) {
  throw new Error("Usage: node publish.mjs <custom|real> <engine folder> <out folder>");
}
const pages = dirname(dirname(fileURLToPath(import.meta.url)));
mkdirSync(join(out, "img"), { recursive: true });
cpSync(join(pages, `${name}.html`), join(out, "index.html"));
for (const file of ["page.css", "page.js", `${name}.js`])
  cpSync(join(pages, file), join(out, file));
cpSync(join(engine, "live.js"), join(out, "live.js"));

const html = readFileSync(join(pages, `${name}.html`), "utf8");
const used = new Set([...html.matchAll(/img\/([\w-]+)\.webp/g)].map((m) => m[1]));
for (const [, poster] of html.matchAll(/data-poster="([\w-]+)"/g)) used.add(poster);
// The sliders of this page show a zone by its name.
if (name === "real") {
  const names = /NAMES = \{([^}]+)\}/.exec(readFileSync(join(pages, "real.js"), "utf8"))?.[1] ?? "";
  for (const [, zone] of names.matchAll(/^\s*"?([\w-]+)"?:/gm)) used.add(`zone-${zone}`);
  cpSync(join(engine, "maps"), join(out, "maps"), { recursive: true });
}
for (const image of used) cpSync(join(pages, `img/${image}.webp`), join(out, `img/${image}.webp`));
console.log(`${out}: ${used.size} pictures`);
