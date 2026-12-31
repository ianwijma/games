import { expect, test } from "vitest";
import { dollars } from "./casinoparts";
import { moneyText } from "./moneytext";

test("money keeps its minus on the screen, and loses it at a casino table", () => {
  expect([0, 7, 1450, 1234567, 99.5, -250].map(moneyText)).toEqual([
    ...["$0", "$7", "$1,450", "$1,234,567", "$100", "$-250"],
  ]);
  expect([1450, -250].map(dollars)).toEqual(["$1,450", "$250"]);
});
