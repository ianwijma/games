// Belongs to U8, past the barrel. A file that took one thing through `map/index.ts` got all of `map/` with it, and now only what
// it asks for. So nothing in `map/` may count on another file having loaded: no list that is filled from outside, nothing that
// adds itself, no table that somebody else builds.
//
//   node scripts/refactor/map-alone.mjs [<folder>/<file> ...]
//
// This does not reason about it, it looks. Every file of `map/` is really loaded in a fresh world of its own, with only what it
// asks for itself. Then everything at the top of it is written down, also what it does not export. That has to be the same as in
// a world where the whole barrel was loaded. It takes seconds, and changes nothing.
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { filesNow, GAME, isTest, ROOT } from "./shared/files.mjs";
import { namesOf, targetIn } from "./shared/tree.mjs";

const files = filesNow();
const names = new Map([...files].map(([name, { file }]) => [path.join(ROOT, GAME, file), name]));
const urlOf = (name, world) =>
  `${pathToFileURL(path.join(ROOT, GAME, files.get(name).file))}?world=${world}`;

/** The code as Node can run it, with a door to look at all that stands at its top. Once for all worlds. */
const ready = new Map();
function codeOf(name) {
  if (!ready.has(name)) {
    const { file, text } = files.get(name);
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    const isThere = (node) => !ts.isInterfaceDeclaration(node) && !ts.isTypeAliasDeclaration(node);
    const own = tree.statements
      .filter(isThere)
      .filter((node) => !ts.isImportDeclaration(node))
      .flatMap(namesOf);
    const look = `\nexport const __all = () => ({ ${[...new Set(own)].join(", ")} });\n`;
    const { ES2022 } = ts.ScriptTarget;
    const compilerOptions = {
      target: ES2022,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
    };
    ready.set(
      name,
      ts.transpileModule(text + look, { compilerOptions, fileName: file }).outputText,
    );
  }
  return ready.get(name);
}
registerHooks({
  resolve(specifier, context, next) {
    const [from, world] = (context.parentURL ?? "").split("?world=");
    if (!world) return next(specifier, context);
    const to = targetIn(files, names.get(fileURLToPath(from)), specifier);
    if (!to) throw new Error(`${context.parentURL} wants ${specifier}`);
    return { url: urlOf(to, world), format: "module", shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.includes("?world=")) return next(url, context);
    return {
      format: "module",
      source: codeOf(names.get(fileURLToPath(url.split("?")[0]))),
      shortCircuit: true,
    };
  },
});

/** Everything in a value as one text: also functions by their code, and what is in a map, a set or a private field. */
function written(value) {
  const seen = new Map();
  const walk = (one) => {
    if (typeof one === "function" || (typeof one === "object" && one !== null)) {
      if (seen.has(one)) return `@${seen.get(one)}`;
      seen.set(one, seen.size);
      const parts = Reflect.ownKeys(one)
        .filter((key) => !["prototype", "length", "name", "arguments", "caller"].includes(key))
        .map((key) => {
          const field = Object.getOwnPropertyDescriptor(one, key);
          return `${String(key)}:${"value" in field ? walk(field.value) : "get"}`;
        });
      if (typeof one === "function") return `ƒ${one}{${parts}}`;
      const kind = Object.getPrototypeOf(one)?.constructor?.name;
      if (one instanceof Map) parts.push(...[...one].map(([k, v]) => `${walk(k)}=>${walk(v)}`));
      if (one instanceof Set) parts.push(...[...one].map(walk));
      return `${kind}{${parts}}`;
    }
    return Object.is(one, -0) ? "-0" : typeof one === "string" ? JSON.stringify(one) : String(one);
  };
  return walk(value);
}

const asked = process.argv.slice(2);
const all = [...files.keys()].filter(
  (name) =>
    (asked.length > 0 ? asked.includes(name) : name.startsWith("src/map/")) && !isTest(name),
);
const barrel = "src/map/index";
await import(urlOf(barrel, "all"));
const differ = [];
let things = 0;
for (const [i, name] of all.entries()) {
  const alone = (await import(urlOf(name, i))).__all();
  const together = (await import(urlOf(name, "all"))).__all();
  for (const key of Object.keys(alone)) {
    things++;
    if (written(alone[key]) !== written(together[key])) differ.push(`${name} ${key}`);
  }
}
if (differ.length > 0) {
  console.error(`Not the same alone as with the whole of map/:\n${differ.join("\n")}`);
  process.exit(1);
}
console.log(
  `The same: ${things} things at the top of ${all.length} files of map/, alone and with everything else loaded.`,
);
