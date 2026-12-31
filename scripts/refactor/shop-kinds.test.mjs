// Run with `node --test scripts/refactor/shop-kinds.test.mjs`. In `npm run check` for as long as part F2 leans on it, as
// `part-out.test.mjs`: part G3 takes it out again.
//
// A tiny street goes through the move and the proof. Then somebody makes a mistake in the result, and the proof has to name it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { moved, verify } from "./shop-kinds.mjs";

const plan = {
  ...{ from: "shops/kinds.ts", list: "OWN" },
  ...{ top: "/** Every kind. */", says: "/** In this order. */" },
  shared: {
    to: "shops/kinds/shades.ts",
    about: "/** Shared. */",
    names: ["WARM", "MIXED", "item"],
  },
  sectors: [
    { to: "shops/kinds/food.ts", about: "/** Food. */", ids: ["pizza", "bar"] },
    { to: "shops/kinds/goods.ts", about: "/** Goods. */", ids: ["guns", "toys"] },
  ],
};
// The two sectors stand through each other.
const WAS = `/** The big file. */
import { CHAINS } from "./chains";
import type { Goods, Rgb, ShopKind } from "./kind";
import { RESPRAY } from "./lawconsts";
import { made } from "./variant";

const WARM: Rgb = [1.06, 0.95, 0.82];
/** Goods in every colour. */
const MIXED: Rgb[] = [
  [206, 72, 66],
  [236, 178, 64],
];
const item = (name: string, price: number): Goods => ({ name, price });

/** The shops. */
const OWN: ShopKind[] = [
  {
    id: "guns",
    light: WARM,
    zones: { industry: 3, suburbs: 1.4 },
    goods: [item("Pistol", 400), item("Respray", RESPRAY)],
  },
  {
    id: "pizza",
    light: WARM,
    zones: { downtown: 4 },
    // The oven comes first.
    things: ["oven", "worktop"],
    goods: [item("Slice", 4)],
  },
  // Only for children.
  {
    id: "toys",
    tones: MIXED,
    goods: [item("Mask", 14)],
  },
  {
    id: "bar",
    zones: { downtown: 4 },
    goods: [item("Beer", 5)],
  },
];

export const SHOP_KINDS: ShopKind[] = [...OWN, ...made(CHAINS, OWN, 1.5)];

export const shopKind = (id: string): ShopKind =>
  SHOP_KINDS.find((k) => k.id === id) ?? (SHOP_KINDS[0] as ShopKind);
`;
const [LIST, FOOD, GOODS, SHADES] = [
  "kinds.ts",
  "kinds/food.ts",
  "kinds/goods.ts",
  "kinds/shades.ts",
];

describe("the kinds of shops go to a file for each sector", () => {
  const files = moved(WAS, plan);
  const at = (file) => files.get(`shops/${file}`);

  test("the list names them in the order they had", () => {
    assert.match(at(LIST), /OWN: ShopKind\[\] = \[\s+GUNS,\s+PIZZA,\s+TOYS,\s+BAR,\s+\];/);
    assert.match(at(LIST), /^import \{ BAR, PIZZA \} from "\.\/kinds\/food";$/m);
    assert.doesNotMatch(at(LIST), /RESPRAY|WARM/);
  });
  test("a file takes only what it uses, from where it is made", () => {
    assert.match(at(GOODS), /^import type \{ ShopKind \} from "\.\.\/kind";$/m);
    assert.match(at(GOODS), /^import \{ RESPRAY \} from "\.\.\/lawconsts";$/m);
    assert.match(at(GOODS), /^import \{ item, MIXED, WARM \} from "\.\/shades";$/m);
    assert.match(at(FOOD), /^import \{ item, WARM \} from "\.\/shades";$/m);
    assert.match(at(GOODS), /\/\/ Only for children\.\nexport const TOYS: ShopKind = \{/);
    assert.match(at(SHADES), /\/\*\* Goods in every colour\. \*\/\nexport const MIXED/);
  });
  test("no new file takes anything from the list", () => {
    for (const [file, text] of files) {
      if (file !== plan.from) assert.doesNotMatch(text, /from "\.\.\/kinds"/, file);
    }
  });
  test("the proof agrees, also after the formatter", () => {
    assert.match(verify(WAS, files, plan), /^The same: 4 kinds in the same order, now in 2 files/);
    const formatted = new Map(files);
    const wide = at(FOOD).replace('["oven", "worktop"]', '[\n    "oven",\n    "worktop",\n  ]');
    formatted.set(`shops/${FOOD}`, wide);
    assert.match(verify(WAS, formatted, plan), /^The same/);
  });

  const mistakes = [
    ["two that swapped", LIST, "  PIZZA,\n  TOYS,", "  TOYS,\n  PIZZA,", /Number 2 was PIZZA/],
    ["one that is gone", LIST, "  TOYS,\n", "", /Number 3 was TOYS and is BAR/],
    ["one that is there twice", LIST, "  BAR,\n", "  BAR,\n  BAR,\n", /Another order/],
    ["another factor", LIST, "1.5", "1.4", /What stands below the list/],
    ["a copy of one", LIST, "  GUNS,", "  { ...GUNS },", /more than a name/],
    ["one from another file", LIST, '"./kinds/food"', '"./kinds/foods"', /takes BAR from/],
    ["another weight", GOODS, "industry: 3", "industry: 4", /GUNS is not the same/],
    ["an inner list that turned", FOOD, '"oven", "worktop"', '"worktop", "oven"', /PIZZA is not/],
    ["a comment that is gone", FOOD, "    // The oven comes first.\n", "", /PIZZA is not the same/],
    ["a comment above one", GOODS, "// Only for children.\n", "", /TOYS is not the same/],
    ["a copy of what they share", GOODS, "tones: MIXED", "tones: [...MIXED]", /TOYS is not/],
    ["another light", SHADES, "0.95", "0.96", /What the shops share/],
    [
      "a light of its own",
      FOOD,
      "\n\nexport",
      "\n\nconst WARM = [1, 1, 1];\nexport",
      /has more in it/,
    ],
    ["a constant of another file", GOODS, '"../lawconsts"', '"../variant"', /takes RESPRAY from/],
    ["one without its type", FOOD, "BAR: ShopKind", "BAR", /not typed as a kind/],
    ["one in another sector", FOOD, "const BAR", "const CLUB", /the kinds of its sector/],
  ];
  for (const [what, where, from, to, says] of mistakes) {
    test(`the proof names ${what}`, () => {
      assert.ok(at(where).includes(from), "the mistake can be made");
      const wrong = new Map(files).set(`shops/${where}`, at(where).replace(from, to));
      assert.throws(() => verify(WAS, wrong, plan), says);
    });
  }

  test("a plan that would lose or invent a kind does not run", () => {
    const [food, goods] = plan.sectors;
    const without = { ...plan, sectors: [{ ...food, ids: ["pizza"] }, goods] };
    assert.throws(() => moved(WAS, without), /do not have the same kinds: bar/);
    const twice = { ...plan, sectors: [{ ...food, ids: ["pizza", "bar", "toys"] }, goods] };
    assert.throws(() => moved(WAS, twice), /one is twice/);
  });
  test("something new above the list stops it", () => {
    const more = WAS.replace("/** The shops. */", "const COLD = 1;\n/** The shops. */");
    assert.throws(() => moved(more, plan), /Above OWN stands something else/);
  });
});
