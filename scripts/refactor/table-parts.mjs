// Part Q4 of the refactor of Crime or Die: one big table becomes a few lists with a name, in the same file, and the table joins them by
// hand-written order. After that the lists are statements, and the move of `shared/` takes them to files of their own.
//
// An entry goes along letter for letter, with the comment above it. `split` refuses a name that is in no list, in two, or not in the table.
// `sameEntries` is its proof: every entry of the old table is there once, in the same words, and nothing else is.
import fs from "node:fs";
import ts from "typescript";

const parse = (text) => ts.createSourceFile("table.ts", text, ts.ScriptTarget.ES2022, true);

/** The declaration of a table, and its literal: also behind `satisfies` or `as`. */
function tableIn(source, table) {
  for (const node of source.statements) {
    if (!ts.isVariableStatement(node)) continue;
    const [one] = node.declarationList.declarations;
    if (one?.name.getText(source) !== table) continue;
    let literal = one.initializer;
    while (ts.isSatisfiesExpression(literal) || ts.isAsExpression(literal))
      literal = literal.expression;
    if (!ts.isObjectLiteralExpression(literal)) throw new Error(`${table} is no table`);
    return { node, one, literal };
  }
  return undefined;
}
const keyOf = (entry, source) =>
  ts.isSpreadAssignment(entry)
    ? `...${entry.expression.getText(source)}`
    : ts.isStringLiteral(entry.name)
      ? entry.name.text
      : entry.name.getText(source);

/**
 * `lists` are `{ name, about, keys }`. `type` is the type of such a list, and without it each says `satisfies` what `fits` says.
 * With `rest: true` a list gets all that no other names. What is in `stay` stays in the table, before the lists.
 */
export function split(file, table, lists, { type, fits, stay = [] } = {}) {
  const text = fs.readFileSync(file, "utf8");
  const source = parse(text);
  const { node, literal } = tableIn(source, table) ?? fail(`No ${table} in ${file}`);
  const entries = new Map();
  let from = literal.properties.pos;
  for (const entry of literal.properties) {
    const comma = text.indexOf(",", entry.end);
    const key = keyOf(entry, source);
    if (entries.has(key)) fail(`${key} is twice in ${table}`);
    entries.set(key, text.slice(from, entry.end));
    from = comma + 1;
  }
  const named = [...stay, ...lists.flatMap(({ keys = [] }) => keys)];
  // A name that is in two of them is worth what the last one says, so these have to be the first ones already.
  if ([...entries.keys()].slice(0, stay.length).join() !== stay.join())
    fail(`Not the first ones of ${table}: ${stay}`);
  for (const key of named) if (!entries.has(key)) fail(`${table} has no ${key}`);
  if (new Set(named).size !== named.length) fail("A name is in two lists");
  const left = [...entries.keys()].filter((key) => !named.includes(key));
  if (left.length > 0 && !lists.some(({ rest }) => rest)) fail(`In no list: ${left.join(", ")}`);
  const made = lists.map(({ name, about, keys = [], rest }) => {
    const all = [...entries.keys()].filter(
      (key) => keys.includes(key) || (rest && left.includes(key)),
    );
    const body = all.map((key) => `${entries.get(key)},`).join("");
    const head = `${about ? `/** ${about} */\n` : ""}const ${name}${type ? `: ${type}` : ""} = {`;
    return `${head}${body}\n}${type ? "" : ` satisfies ${fits}`};\n`;
  });
  const order = [...entries.keys()].join();
  const now = [
    ...stay,
    ...lists.flatMap(({ keys = [], rest }) =>
      [...entries.keys()].filter((key) => keys.includes(key) || (rest && left.includes(key))),
    ),
  ].join();
  const start = node.getStart(source, true);
  const joined =
    stay.map((key) => `${entries.get(key)},`).join("") +
    lists.map(({ name }) => `\n  ...${name},`).join("");
  fs.writeFileSync(
    file,
    `${text.slice(0, start)}${made.join("")}${text.slice(start, literal.getStart(source))}{${joined}\n}${text.slice(literal.end)}`,
  );
  console.log(
    `${table}: ${entries.size} entries in ${lists.length} lists. ${order === now ? "The order is the same." : "THE ORDER IS ANOTHER ONE."}`,
  );
}

/** Words of a piece of code, without comments and without what the formatter moves. */
function wordsOf(text) {
  const scanner = ts.createScanner(ts.ScriptTarget.ES2022, true, ts.LanguageVariant.Standard, text);
  const words = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan())
    words.push(scanner.getTokenText());
  return words.join(" ").replaceAll(/, ([}\])])/g, " $1");
}

/** `old` is the text before, `news` are the texts of the files where the lists are now, and `lists` their names. */
export function sameEntries(old, table, news, lists, stay = []) {
  const was = parse(old);
  const before = new Map(
    tableIn(was, table).literal.properties.map((p) => [keyOf(p, was), wordsOf(p.getText(was))]),
  );
  const wrong = [];
  const seen = new Set();
  for (const name of lists) {
    const source = news.map(parse).find((one) => tableIn(one, name));
    if (!source) fail(`Nobody has ${name}`);
    for (const entry of tableIn(source, name).literal.properties) {
      const key = keyOf(entry, source);
      if (seen.has(key)) wrong.push(`${key} is there twice`);
      seen.add(key);
      if (before.get(key) !== wordsOf(entry.getText(source))) wrong.push(`${key} is not the same`);
    }
  }
  for (const key of before.keys())
    if (!seen.has(key) && !stay.includes(key)) wrong.push(`${key} is gone`);
  if (wrong.length > 0) fail(`Not the same: ${wrong.join(", ")}`);
  console.log(
    `The same: ${seen.size} entries of ${table}, word for word, in ${lists.length} lists.`,
  );
}

function fail(why) {
  throw new Error(why);
}
