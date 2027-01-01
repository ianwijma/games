/**
 * Who only plays never loads the style sheets of the map maker. So a screen of the game that uses one of its classes has no style there, and
 * nobody sees that on the map maker's page, where both are loaded. When this is red: move that rule to `designer/sheet/`, or give the screen
 * a class of its own.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

const SRC = join(import.meta.dirname, "..");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
const textOf = (file: string) => readFileSync(join(SRC, file), "utf8");
const classesIn = (sheets: string[]) =>
  new Set(
    sheets.flatMap((file) =>
      Array.from(
        textOf(file)
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .matchAll(/\.(cod-[\w-]+)/g),
        ([, name = ""]) => name,
      ),
    ),
  );
const isMaker = (file: string) => file.startsWith("maker/");
const sheets = files.filter((file) => file.endsWith(".css"));
const ofGame = classesIn(sheets.filter((file) => !isMaker(file)));
const own = [...classesIn(sheets.filter(isMaker))].filter((name) => !ofGame.has(name));
/** The code of the game, without the names of fields: those are no classes. */
const screens = files
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file) && !isMaker(file))
  .map((file) => ({ file, text: textOf(file).replace(/\b(id|htmlFor)="[^"]*"/g, "") }));

/** A comment may speak of the map maker. */
const withoutComments = (file: string, text: string) =>
  ts
    .createPrinter({ removeComments: true })
    .printFile(ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true));

test("a comment does not count, and the code beside it does", () => {
  const text = `
    /** As high as .cod-zoom. */
    // And cod-lift.
    const address = "https://cod-top"; // cod-field
    export const A = () => <p className="cod-note">{/* cod-board */}cod-tour</p>;`;
  const all = withoutComments("a.tsx", text).match(/cod-\w+/g);
  expect(all).toEqual(["cod-top", "cod-note", "cod-tour"]);
});
test("no screen of the game uses a class that only the map maker has a style for", () => {
  expect(own.length).toBeGreaterThan(50);
  const word = new RegExp(`(?<![\\w-])(${own.join("|")})(?![\\w-])`, "g");
  const uses = (text: string) => Array.from(text.matchAll(word), ([, name = ""]) => name);
  expect(
    screens
      // Reading the code takes long, so only where the word is somewhere.
      .filter(({ text }) => uses(text).length > 0)
      .flatMap(({ file, text }) =>
        uses(withoutComments(file, text)).map((name) => `${file} uses ${name}`),
      ),
  ).toEqual([]);
});
test("nor one that it puts together", () => {
  const begins = screens.flatMap(({ file, text }) =>
    Array.from(text.matchAll(/(?<![\w-])(cod-[\w-]*)\$\{/g), ([, start = ""]) => ({ file, start })),
  );
  // Such as `cod-steers-${what}`.
  expect(begins.length).toBeGreaterThan(0);
  for (const { file, start } of begins)
    expect(
      own.filter((name) => name.startsWith(start)),
      `${file}: ${start}…`,
    ).toEqual([]);
});
