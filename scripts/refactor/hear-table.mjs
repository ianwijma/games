// Part N2 of the refactor of Crime or Die: the switch in `LiveCity.hear`, in `room/city.ts`, becomes one method for each kind of report,
// in a file per subject in `room/hear/`. The table that has all of them is `room/handlers.ts`, and that one is written by hand.
//
//   node scripts/refactor/hear-table.mjs files                    makes the files in `room/hear/`. The switch is still there
//   node scripts/refactor/hear-table.mjs city                     takes the switch out of `city.ts`, once the table is there
//   node scripts/refactor/hear-table.mjs --verify <ref> [ref]     proves that between that commit and now, or a second one, what each case
//                                                                 did only moved. Also after the formatter and what was done by hand
//
// What the move does with a clause of the switch, and nothing else:
//   - its text goes along as it stands there, with the comment above it. Of a clause in braces what is in the braces
//   - `this` becomes `host`
//   - the `return;` at its end goes: behind the switch there was nothing. One that is anywhere else stays
//   - `const { town } = this` and `const { hero } = v` stood above the switch for all of them. Each gets its own, when it uses it
//   - kinds that had one clause together get one function together, with the name under `shared`
//   - a constant of `city.ts` that nobody but these clauses uses goes along
//
// The proof shares only the plan with the move. It takes the old switch and the new files apart by itself:
//   1. Every kind of the old switch is in one file, once, and there is no other one.
//   2. The words of each clause are the words of its method, one by one, with only the differences above.
//   3. Every name in there means what it meant: made in the same file, under the same name. So no import is that of another thing.
//   4. A shared function is one function, for the same kinds as the clause was.
//   5. What is left of `city.ts` is as it was, statement by statement and member by member, but for `hear`. And in `hear` what stood in
//      front of the switch is still there, word for word.
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { copyOf, fail, filesNow, filesOf, write } from "./shared/files.mjs";
import { byName } from "./shared/move.mjs";
import { codeOf, eachName, isInType, isWay, namesOf, specifierOf } from "./shared/tree.mjs";

const { SyntaxKind } = ts;
const CITY = "src/room/city";
const TABLE = "src/room/handlers";
const HANDLER = "src/room/handler";
const HEAR = "src/room/hear";

export const PLAN = [
  {
    file: "driving",
    name: "DRIVING",
    about: "What they do with a car: in and out of it, and what it runs into.",
    kinds: [
      ...["in", "along", "off", "out", "pull", "hit", "ram", "shove", "batter", "run", "push"],
      ...["drop", "hook", "jump"],
    ],
    shared: { knocks: ["run", "push"] },
  },
  {
    file: "boats",
    name: "BOATS",
    about: "What they do with a boat.",
    kinds: ["moor", "boards", "unbox", "race"],
  },
  {
    file: "breaking",
    name: "BREAKING",
    about: "What breaks on the street and in a building.",
    kinds: ["smash", "cart", "panel", "glass"],
  },
  {
    file: "fight",
    name: "FIGHT",
    about: "Blows, shots and fire: on people, on cars, on each other and on whoever is in a shop.",
    kinds: [
      ...["punch", "dent", "seat", "air", "strike", "scald", "launch", "inside", "torch"],
      ...["light", "kindle"],
    ],
  },
  {
    file: "money",
    name: "MONEY",
    about: "What they earn, pay, lose and leave behind, and what they have done to a car for it.",
    kinds: [
      ...["sell", "pay", "lose", "spend", "better", "garage", "bank", "bag", "grab", "rob"],
      ...["mend", "paint"],
    ],
    shared: { pays: ["pay", "lose"] },
  },
  {
    file: "crime",
    name: "CRIME",
    about: "The jobs of the group, warehouses, hotels and the tills of shops.",
    kinds: ["job", "gate", "stock", "door", "search", "holdup", "till", "leaves"],
    shared: { hotelRoom: ["door", "search"] },
  },
  {
    file: "police",
    name: "POLICE",
    about: "What goes on between them and the police, where only their own page sees it.",
    kinds: ["yield", "wanted", "caught"],
  },
  {
    file: "casino",
    name: "CASINO",
    about: "At a table or a machine in a casino.",
    kinds: ["sit", "rise", "bet", "dice", "cough"],
  },
  {
    file: "life",
    name: "LIFE",
    about:
      "How a life ends and what is known of it, how they look, and a friend who helps them up.",
    kinds: ["end", "stats", "look", "help"],
  },
];
const fileOf = ({ file }) => `${HEAR}/${file}`;

// --- The switch, as both the move and the proof read it ---

const isReturn = (node) => ts.isReturnStatement(node) && !node.expression;
const some = (node, is) =>
  is(node) || (ts.forEachChild(node, (n) => some(n, is) || undefined) ?? false);
const isThis = (node) => node.kind === SyntaxKind.ThisKeyword;
/** In there `this` is something else. An arrow has the one from outside. */
const isScope = (node) =>
  ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isClassLike(node);

const classOf = (source) =>
  source.statements.find((one) => ts.isClassDeclaration(one) && one.name.text === "LiveCity") ??
  fail("There is no LiveCity");
const hearOf = (source) =>
  classOf(source).members.find((one) => ts.isMethodDeclaration(one) && one.name.text === "hear") ??
  fail("There is no hear");

/**
 * The clauses, each as `{ kinds, statements, first }`: which kinds it is for, what it does without its last `return;`, and the clause
 * that its comment stands above. Stops at everything that a method of its own would do in another way.
 */
function clausesOf(source) {
  const [town, hero, cuffs, all, ...more] = hearOf(source).body.statements;
  const isAs = (node, text) => node?.getText() === text;
  if (!isAs(town, "const { town } = this;") || !isAs(hero, "const { hero } = v;"))
    fail("What stands above the switch is not what it was");
  if (!cuffs || !ts.isIfStatement(cuffs) || !isReturn(cuffs.thenStatement))
    fail("The handcuffs do not stand in front of the switch");
  if (!all || !ts.isSwitchStatement(all) || all.expression.getText() !== "r[0]" || more.length > 0)
    fail("Behind the handcuffs there is more than the switch, or less");
  const out = [];
  let [kinds, first] = [[], undefined];
  for (const clause of all.caseBlock.clauses) {
    if (!ts.isCaseClause(clause) || !ts.isStringLiteral(clause.expression))
      fail(`Another clause: ${clause.getText().slice(0, 40)}`);
    kinds.push(clause.expression.text);
    first ??= clause;
    if (clause.statements.length === 0) continue;
    const [block] = clause.statements;
    const isBlock = clause.statements.length === 1 && ts.isBlock(block);
    const statements = [...(isBlock ? block.statements : clause.statements)];
    const ends = isReturn(statements.at(-1));
    // Without one it would go on into the next clause.
    if (!ends && clause !== all.caseBlock.clauses.at(-1))
      fail(`${kinds} goes on into the next one`);
    if (ends) {
      const last = statements.pop();
      if (last.getFullText().trim() !== "return;") fail(`A comment at the end of ${kinds}`);
    }
    if (some(clause, isScope)) fail(`${kinds} has a \`this\` of its own in there`);
    if (some(clause, (n) => ts.isBreakOrContinueStatement(n) && !n.label && isOfSwitch(n, clause)))
      fail(`${kinds} has a break of the switch`);
    out.push({ kinds, statements, first });
    [kinds, first] = [[], undefined];
  }
  if (kinds.length > 0) fail(`${kinds} does nothing`);
  return out;
}
function isOfSwitch(node, clause) {
  if (ts.isContinueStatement(node)) return false;
  for (let at = node.parent; at !== clause; at = at.parent)
    if (ts.isIterationStatement(at, false) || ts.isSwitchStatement(at)) return false;
  return true;
}

/** What `town` and `hero` above the switch are, for TypeScript. */
function sharedSymbols({ checker }, source) {
  const [town, hero] = hearOf(source).body.statements;
  const of = (statement) =>
    checker.getSymbolAtLocation(statement.declarationList.declarations[0].name.elements[0].name);
  return { town: of(town), hero: of(hero) };
}
const symbolAt = ({ checker }, node) =>
  ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
    ? checker.getShorthandAssignmentValueSymbol(node.parent)
    : checker.getSymbolAtLocation(node);

// --- The move ---

/** One import as text, laid out as Biome does. */
function printed(from, names) {
  const sorted = [...names].sort((a, b) => byName(a.as, b.as));
  const all = sorted.every(({ type }) => type);
  const each = sorted.map(
    ({ name, as, type }) =>
      `${type && !all ? "type " : ""}${name === as ? as : `${name} as ${as}`}`,
  );
  const start = `import ${all ? "type " : ""}{`;
  const line = `${start} ${each.join(", ")} } from "${from}";`;
  return line.length <= 100
    ? line
    : `${start}\n${each.map((one) => `  ${one},\n`).join("")}} from "${from}";`;
}
const dedented = (text, by) => text.replace(new RegExp(`^ {${by}}`, "gm"), "");

/** Which constants of `city.ts` only these clauses use: those go along. */
function goesAlong(code, source, clauses) {
  const inside = new Set();
  const outside = new Set();
  const parts = new Set(clauses.flatMap(({ statements }) => statements));
  const visit = (node, isIn) => {
    if (ts.isIdentifier(node)) {
      const what = code.meaningOf(node);
      if (what?.kind === "own") (isIn ? inside : outside).add(what.real);
    }
    ts.forEachChild(node, (one) => visit(one, isIn || parts.has(one)));
  };
  for (const statement of source.statements) {
    if (isWay(statement)) continue;
    // Its own name is no use of it.
    const own = new Set(namesOf(statement));
    if (ts.isVariableStatement(statement)) {
      for (const { initializer, type } of statement.declarationList.declarations)
        for (const one of [initializer, type]) if (one) visit(one, false);
    } else if (
      own.size === 0 ||
      ts.isClassDeclaration(statement) ||
      ts.isFunctionDeclaration(statement)
    ) {
      ts.forEachChild(statement, (one) => one !== statement.name && visit(one, false));
    } else visit(statement, false);
  }
  const alone = [...inside].filter((name) => !outside.has(name));
  const shared = [...inside].filter((name) => outside.has(name));
  if (shared.length > 0) fail(`The city still uses ${shared}: they need a file of their own first`);
  return alone;
}

/** The files with those of `room/hear/` in it. */
export function makeFiles(files) {
  if (PLAN.every((one) => files.has(fileOf(one)))) return files;
  const code = codeOf(files);
  const source = code.sources.get(CITY);
  const clauses = clausesOf(source);
  const above = sharedSymbols(code, source);
  const alone = goesAlong(code, source, clauses);
  const planned = PLAN.flatMap(({ kinds }) => kinds);
  const known = clauses.flatMap(({ kinds }) => kinds);
  const [lost, odd] = [
    known.filter((k) => !planned.includes(k)),
    planned.filter((k) => !known.includes(k)),
  ];
  if (lost.length > 0 || odd.length > 0)
    fail(`Not in the plan: ${lost}. Not in the switch: ${odd}`);
  if (new Set(planned).size !== planned.length) fail("The plan has a kind twice");

  /** A clause as a function: what it takes, and its text, so many columns to the left. */
  const written = ({ statements, first }, by) => {
    const [start, end] = [statements[0].getFullStart(), statements.at(-1).end];
    const uses = { town: false, hero: false, v: false, r: false, host: false };
    const cuts = [];
    const names = [];
    const visit = (node) => {
      if (isThis(node)) {
        uses.host = true;
        cuts.push([node.getStart(), node.end]);
      }
      if (ts.isIdentifier(node)) {
        if (node.text === "host") fail(`${node.getText()} has a host already`);
        const symbol = symbolAt(code, node);
        if (symbol && symbol === above.town) uses.town = true;
        else if (symbol && symbol === above.hero) uses.hero = true;
        else {
          const what = code.meaningOf(node);
          const isParameter = symbol?.valueDeclaration && ts.isParameter(symbol.valueDeclaration);
          if (isParameter && symbol.valueDeclaration.parent === hearOf(source))
            uses[node.text] = true;
          else if (what?.kind === "own" || (what?.kind === "brought" && !what.isPart))
            names.push([node, what]);
        }
      }
      ts.forEachChild(node, visit);
    };
    for (const one of statements) visit(one);
    let text = source.text.slice(start, end);
    for (const [from, to] of cuts.sort(([a], [b]) => b - a))
      text = `${text.slice(0, from - start)}host${text.slice(to - start)}`;
    const pad = " ".repeat(8 - by);
    const lines = [
      ...(uses.town ? [`${pad}const { town } = host;`] : []),
      ...(uses.hero ? [`${pad}const { hero } = v;`] : []),
      dedented(text.replace(/^\n+/, ""), by),
    ];
    const takes = [
      uses.host || uses.town ? "host" : "_host",
      uses.v || uses.hero ? "v" : "_v",
      "r",
    ];
    const many = uses.r ? 3 : uses.v || uses.hero ? 2 : 1;
    const comment = source.text.slice(first.getFullStart(), first.getStart()).trim();
    return { takes: takes.slice(0, many).join(", "), body: lines.join("\n"), names, comment };
  };

  const after = copyOf(files);
  for (const one of PLAN) {
    const own = clauses.filter(({ kinds }) => kinds.some((kind) => one.kinds.includes(kind)));
    const used = new Map();
    const constants = new Set();
    const takes = (names) => {
      for (const [node, what] of names) {
        if (what.kind === "own") {
          if (!alone.includes(what.real)) fail(`${what.real} would have to come out of the city`);
          constants.add(what.real);
          continue;
        }
        const { as, via, name } = what;
        const known = used.get(as) ?? { as, via, name, type: true };
        if (known.via !== via || known.name !== name)
          fail(`${one.file} has two things called ${as}`);
        used.set(as, { ...known, type: known.type && (what.type || isInType(node)) });
      }
    };
    const [functions, methods] = [[], new Map()];
    for (const clause of own) {
      if (clause.kinds.length === 1) {
        const { takes: given, body, names, comment } = written(clause, 4);
        takes(names);
        const said = comment ? `${dedented(comment, 4).replace(/^(?=\S)/gm, "  ")}\n` : "";
        methods.set(clause.kinds[0], `${said}  ${clause.kinds[0]}(${given}) {\n${body}\n  },`);
        continue;
      }
      const [name] =
        Object.entries(one.shared ?? {}).find(([, all]) => `${all}` === `${clause.kinds}`) ??
        fail(`${clause.kinds} share a clause, and the plan has no name for that`);
      const { takes: given, body, names, comment } = written(clause, 6);
      takes(names);
      const kinds = clause.kinds.map((kind) => `"${kind}"`).join(" | ");
      const said = comment ? `${dedented(comment, 6)}\n` : "";
      functions.push(`${said}const ${name}: Hears<${kinds}> = (${given}) => {\n${body}\n};`);
      for (const kind of clause.kinds) methods.set(kind, `  ${kind}: ${name},`);
    }
    const from = fileOf(one);
    const handler = ["Handlers", ...(functions.length > 0 ? ["Hears"] : [])];
    for (const as of handler) used.set(as, { as, via: HANDLER, name: as, type: true });
    const ways = [...new Set([...used.values()].map(({ via }) => via))]
      .map((via) => [specifierOf(from, via), [...used.values()].filter((n) => n.via === via)])
      .sort(([a], [b]) => byName(a, b))
      .map(([way, names]) => printed(way, names));
    const along = source.statements
      .filter((node) => !isWay(node) && namesOf(node).some((name) => constants.has(name)))
      .map((node) => node.getFullText().trim());
    const table = `export const ${one.name} = {\n${one.kinds.map((kind) => methods.get(kind)).join("\n")}\n} satisfies Partial<Handlers>;`;
    const text = `/** ${one.about} */\n${ways.join("\n")}\n\n${[...along, ...functions, table].join("\n\n")}\n`;
    after.set(from, { file: `${from}.ts`, text });
  }
  return after;
}

/** The city without the switch, without what went along, and without the imports that only those needed. */
export function cutCity(files) {
  const code = codeOf(files);
  const source = code.sources.get(CITY);
  if (!files.has(TABLE)) fail("The table is not there yet");
  if (!hearOf(source).body.statements.some(ts.isSwitchStatement)) return files;
  const clauses = clausesOf(source);
  const alone = new Set(goesAlong(code, source, clauses));
  const [town, hero, , all] = hearOf(source).body.statements;
  const cuts = [
    [town.getFullStart(), hero.end, ""],
    [all.getStart(), all.end, "handle(this, v, r);"],
  ];
  const gone = (at) => cuts.some(([from, to]) => from <= at && at < to);
  for (const node of source.statements) {
    if (isWay(node) || !namesOf(node).some((name) => alone.has(name))) continue;
    if (!namesOf(node).every((name) => alone.has(name)))
      fail(`Only a part would go: ${namesOf(node)}`);
    cuts.push([node.getFullStart(), node.end, ""]);
  }
  // What is still used, and whether as more than a type.
  const used = new Map();
  for (const statement of source.statements) {
    if (isWay(statement)) continue;
    eachName(statement, (node) => {
      const what = code.meaningOf(node);
      if (what?.kind !== "brought" || what.isPart || gone(node.getStart())) return;
      used.set(what.as, (used.get(what.as) ?? true) && isInType(node));
    });
  }
  const ways = source.statements.filter(isWay);
  const lines = ways.flatMap((way) => {
    const { importClause: clause, moduleSpecifier } = way;
    const all = clause.namedBindings.elements.map((one) => ({
      name: (one.propertyName ?? one.name).text,
      as: one.name.text,
      type: clause.isTypeOnly || one.isTypeOnly,
    }));
    const left = all
      .filter(({ as }) => used.has(as))
      .map((one) => ({ ...one, type: one.type || used.get(one.as) }));
    const isSame = left.length === all.length && left.every((one, k) => one.type === all[k].type);
    if (isSame) return [[moduleSpecifier.text, way.getText()]];
    return left.length > 0 ? [[moduleSpecifier.text, printed(moduleSpecifier.text, left)]] : [];
  });
  const way = specifierOf(CITY, TABLE);
  const at = lines.findIndex(([from]) => from.startsWith("./") && byName(from, way) > 0);
  lines.splice(at, 0, [way, `import { handle } from "${way}";`]);
  cuts.push([ways[0].getStart(), ways.at(-1).end, lines.map(([, text]) => text).join("\n")]);
  let { text } = source;
  for (const [from, to, is] of cuts.sort(([a], [b]) => b - a))
    text = text.slice(0, from) + is + text.slice(to);
  return copyOf(files).set(CITY, { ...files.get(CITY), text });
}

// --- The proof ---

/**
 * A piece of code word by word, each with what it means when it is a name from outside. No comments, and no comma that only the formatter
 * put behind the last of a list.
 */
function wordsOf(code, nodes) {
  const out = [];
  const visit = (node) => {
    if (ts.isJSDoc(node)) return;
    const parts = node.getChildren();
    if (parts.length === 0) {
      const text = node.getText();
      if (text === "") return;
      const what = ts.isIdentifier(node) ? code.meaningOf(node) : undefined;
      const isOutside = what?.kind === "own" || what?.kind === "brought" || what?.kind === "global";
      const from = isOutside && what.kind !== "global" ? `${what.file} ${what.real}` : what?.kind;
      out.push({ text, means: isOutside ? from : undefined, node });
      return;
    }
    for (const part of parts) visit(part);
  };
  for (const node of nodes) visit(node);
  return out.filter(({ text }, k) => text !== "," || !/^[)\]}]$/.test(out[k + 1]?.text ?? ""));
}
const commentsOf = (text) =>
  [...text.matchAll(/^\s*(\/\/.*|\/?\*.*)$/gm)].map(([, one]) => one.trim());

/** Every handler in the new files: `{ kind, node, name, file }`, where `name` is there for a shared one. */
function handlersIn(code, one) {
  const from = fileOf(one);
  const source = code.sources.get(from) ?? fail(`There is no ${from}`);
  const table = source.statements.find((node) => namesOf(node).includes(one.name));
  if (!table) fail(`${from} has no ${one.name}`);
  const { initializer } = table.declarationList.declarations[0];
  if (!ts.isSatisfiesExpression(initializer) || initializer.type.getText() !== "Partial<Handlers>")
    fail(`${one.name} does not say that it is a part of the table`);
  return initializer.expression.properties.map((node) => {
    const kind = node.name.getText();
    if (ts.isMethodDeclaration(node)) return { kind, node, file: from };
    if (!ts.isPropertyAssignment(node) || !ts.isIdentifier(node.initializer))
      return fail(`${kind} in ${from} is no method and no name`);
    const name = node.initializer.text;
    const made = source.statements.find((n) => namesOf(n).includes(name));
    const own = made?.declarationList?.declarations[0].initializer;
    if (!own || !ts.isArrowFunction(own)) fail(`${name} in ${from} is no function`);
    return { kind, node: own, name, file: from };
  });
}

/** Everything that is not as the plan says. */
export function compare(before, now) {
  const wrong = [];
  const [old, code] = [codeOf(before), codeOf(now)];
  const source = old.sources.get(CITY);
  const clauses = clausesOf(source);
  const above = sharedSymbols(old, source);
  const handlers = PLAN.flatMap((one) => handlersIn(code, one));
  const along = new Set();
  let count = 0;

  for (const { kinds, statements, first } of clauses) {
    const mine = kinds.map((kind) => handlers.filter((one) => one.kind === kind));
    for (const [k, all] of mine.entries())
      if (all.length !== 1) wrong.push(`${kinds[k]} is there ${all.length} times`);
    const [[handler] = []] = mine;
    if (!handler) continue;
    if (mine.some(([one]) => one?.node !== handler.node))
      wrong.push(`${kinds} had one clause, and are not one function`);
    if (kinds.length === 1 && handler.name) wrong.push(`${kinds} had a clause of its own`);

    // What the old clause used of what stood above the switch.
    const uses = new Set();
    for (const one of statements)
      eachName(one, (node) => {
        const symbol = symbolAt(old, node);
        if (symbol && symbol === above.town) uses.add("const { town } = host;");
        if (symbol && symbol === above.hero) uses.add("const { hero } = v;");
      });
    const own = [...handler.node.body.statements];
    for (const line of ["const { town } = host;", "const { hero } = v;"]) {
      if (!uses.has(line)) continue;
      if (own[0]?.getText() === line) own.shift();
      else wrong.push(`${kinds}: does not begin with ${line}`);
    }
    // Who is who: the names count, so they have to be in this order.
    const given = handler.node.parameters.map((p) => p.getText());
    for (const [k, name] of ["host", "v", "r"].entries())
      if (given[k] !== undefined && given[k] !== name && given[k] !== `_${name}`)
        wrong.push(`${kinds}: takes ${given[k]} for ${name}`);
    if (given.length > 3) wrong.push(`${kinds}: takes ${given}`);

    const [was, is] = [wordsOf(old, statements), wordsOf(code, own)];
    for (let k = 0; k < Math.max(was.length, is.length); k++) {
      const [a, b] = [was[k], is[k]];
      const word = a && (isThis(a.node) ? "host" : a.text);
      if (word !== b?.text) {
        wrong.push(`${kinds}: word ${k} is ${b?.text ?? "nothing"} and not ${word ?? "nothing"}`);
        break;
      }
      count++;
      if (isThis(a.node)) continue;
      // A constant that went along was made in the city, and is in this file now.
      const isAlong =
        a.means?.startsWith(`${CITY} `) && b.means === a.means.replace(CITY, handler.file);
      if (isAlong) along.add(a.means.slice(CITY.length + 1));
      if (a.means !== b.means && !isAlong)
        wrong.push(`${kinds}: ${word} was ${a.means}, and is ${b.means}`);
    }
    // Comments are no words, but they went along too.
    const textOf = (nodes) => nodes.map((node) => node.getFullText()).join("\n");
    const holder = handler.name ? handler.node.parent.parent.parent : handler.node;
    const top = source.text.slice(first.getFullStart(), first.getStart());
    const left = commentsOf(`${top}\n${textOf(statements)}`);
    const right = commentsOf(holder.getFullText());
    for (const one of left)
      if (!right.includes(one)) wrong.push(`${kinds}: lost the comment ${one}`);
  }
  const known = clauses.flatMap(({ kinds }) => kinds);
  for (const { kind } of handlers)
    if (!known.includes(kind)) wrong.push(`${kind} was in no clause`);

  // The constants that went along, and that nothing else is in the new files.
  const madeIn = (tree, name) =>
    tree.statements.find((n) => !isWay(n) && namesOf(n).includes(name));
  for (const one of PLAN) {
    const tree = code.sources.get(fileOf(one));
    const may = new Set([one.name, ...Object.keys(one.shared ?? {}), ...along]);
    for (const node of tree.statements) {
      if (isWay(node)) continue;
      const [name] = namesOf(node);
      if (!may.has(name))
        wrong.push(`${fileOf(one)}: ${name ?? node.getText()} is not in the plan`);
      if (!along.has(name)) continue;
      const [a, b] = [wordsOf(old, [madeIn(source, name)]), wordsOf(code, [node])];
      if (a.map((w) => w.text).join(" ") !== b.map((w) => w.text).join(" "))
        wrong.push(`${name} is another one than it was`);
    }
  }

  // The city itself.
  const rest = code.sources.get(CITY);
  const textOf = (words) => words.map((w) => `${w.text}${w.means ? `<${w.means}>` : ""}`).join(" ");
  const piecesOf = (all, tree, skips) =>
    tree.statements
      .filter((node) => !isWay(node) && !skips(node))
      .flatMap((node) => {
        const isCity = ts.isClassDeclaration(node) && node.name.text === "LiveCity";
        const members = isCity ? node.members.filter((one) => one !== hearOf(tree)) : [node];
        return members.map((one) => `${one.getFullText().trim()}\n${textOf(wordsOf(all, [one]))}`);
      });
  const [was, is] = [
    piecesOf(old, source, (node) => namesOf(node).some((name) => along.has(name))),
    piecesOf(code, rest, () => false),
  ];
  const differs = was.findIndex((one, k) => one !== is[k]);
  if (differs >= 0 || was.length !== is.length)
    wrong.push(
      `${CITY}: is not the same at ${(was[differs] ?? is[was.length] ?? "").split("\n")[0]}`,
    );
  const [cuffs, asks, ...more] = hearOf(rest).body.statements;
  const [, , oldCuffs] = hearOf(source).body.statements;
  if (cuffs?.getFullText().trim() !== oldCuffs.getFullText().trim())
    wrong.push("The handcuffs do not stand in front as they did");
  if (asks?.getText() !== "handle(this, v, r);" || more.length > 0)
    wrong.push("After the handcuffs there is another thing than the table");
  return {
    wrong,
    count,
    kinds: known.length,
    clauses: clauses.length,
    along: [...along],
    rest: is.length,
  };
}

// --- By hand ---

function main([how, ref, other]) {
  if (how === "--verify") {
    const before = filesOf(ref ?? fail("Of which commit?"));
    const { wrong, ...of } = compare(before, other ? filesOf(other) : filesNow());
    if (wrong.length > 0) {
      console.error([`Not the same: ${wrong.length} things.`, ...wrong.slice(0, 60)].join("\n"));
      process.exit(1);
    }
    console.log(
      [
        `The same: ${of.kinds} kinds in ${of.clauses} clauses, now in ${PLAN.length} files. ${of.count} words held against each other.`,
        `Went along: ${of.along.join(", ") || "nothing"}. The other ${of.rest} pieces of city.ts are as they were.`,
      ].join("\n"),
    );
    return;
  }
  const step =
    { files: makeFiles, city: cutCity }[how] ?? fail("Which step: files, city or --verify?");
  const before = filesNow();
  const now = step(before);
  const changed = [...now].filter(([file, { text }]) => before.get(file)?.text !== text);
  write(before, now);
  for (const [file, { text }] of changed)
    console.log(`${file}: ${text.split("\n").length - 1} lines`);
  console.log(`Wrote ${changed.length} files.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
