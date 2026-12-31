/**
 * Where every sign of a shop is on the sheet with words. The sheet is filled in the order of the kinds of shops, so two that swap give
 * another sheet. A picture does not show that, because what is drawn on the sheet and what is read from it move together.
 */
import { expect, test } from "vitest";
import { pinsIn } from "../map/testpins";
import { SHOP_KINDS } from "../shops/kinds";
import { ownSign } from "../shops/names";
import { Packer } from "./gl";
import { putSign, WORDS } from "./signs";

const holds = pinsIn(new URL("./signs.json", import.meta.url));

/** Its left, top, right and bottom on the sheet, in pixels, or null when it is not on there. */
function placeOf(word: string): number[] | null {
  const out = new Packer();
  putSign(out, word, 0, 0, [1, 0], 0, 1, [1000, 1000], [255, 255, 255]);
  if (out.size === 0) return null;
  // Behind where it lies, which way, how big, how high and its mood.
  return [...new Float32Array(out.done().slice().buffer, 8 * 4, 4)].map((part) => part * 512);
}

test("every sign of a shop has its own place on the sheet, and the words after them too", () => {
  const signs = SHOP_KINDS.flatMap((k) => [k.sign, ...(k.family?.owners ?? []).map(ownSign)]);
  const places = [...new Set([...signs, ...WORDS])].map((word) => [word, placeOf(word)] as const);
  expect(places.filter(([, place]) => !place)).toEqual([]);
  expect(new Set(places.map(([, place]) => `${place}`)).size).toBe(places.length);
  holds(
    "signs",
    places.map(([word, place]) => `${word} ${place?.join(" ")}`),
  );
});
