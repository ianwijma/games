import { expect, test } from "vitest";
import { defaultValues } from "./Panel";
import type { ToolParam } from "./types";

const speed: ToolParam = {
  kind: "choice",
  name: "rate",
  label: "Rate",
  options: [
    { value: "0", label: "Pause" },
    { value: "1", label: "x1" },
    { value: "5", label: "x5" },
  ],
};
const day: ToolParam = { kind: "number", name: "day", label: "Day", min: 1, max: 99, value: 5 };

test("a form starts at the first option and the preset value without a current value", () => {
  expect(defaultValues([speed, day])).toEqual({ rate: "0", day: 5 });
  expect(defaultValues(undefined)).toEqual({});
});

test("a choice starts at the host's current value when it is one of its options", () => {
  expect(defaultValues([speed], "5")).toEqual({ rate: "5" });
  expect(defaultValues([speed], 1)).toEqual({ rate: "1" });
  expect(defaultValues([speed], "7")).toEqual({ rate: "0" });
  expect(defaultValues([speed], null)).toEqual({ rate: "0" });
  expect(defaultValues([speed], true)).toEqual({ rate: "0" });
});

test("a number starts at the current value, kept inside its range", () => {
  expect(defaultValues([day], 12)).toEqual({ day: 12 });
  expect(defaultValues([day], 500)).toEqual({ day: 99 });
  expect(defaultValues([day], "12")).toEqual({ day: 5 });
});
