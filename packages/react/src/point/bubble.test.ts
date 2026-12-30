/** Where the bubble of a tutorial goes. */
import { expect, test } from "vitest";
import { arrowTo, type Box, boxOf, cornersOf, outline, placeBubble, shared } from "./bubble";

const at = (left: number, top: number, width: number, height: number): Box => ({
  ...{ left, top, right: left + width, bottom: top + height },
});
/** A phone with a card game on it: names at the top, five cards in the middle and your own at the bottom. */
const ROOM = at(10, 50, 370, 530);
const THEIRS = at(50, 105, 80, 60);
const BOARD = [0, 1, 2, 3, 4].map((k) => at(20 + k * 70, 265, 66, 85));
const MINE = [at(95, 435, 95, 130), at(195, 435, 95, 130)];
const SIZE = { width: 318, height: 120 };
const whole = ({ left, top }: { left: number; top: number }) =>
  at(left, top, SIZE.width, SIZE.height);

test.each([
  ["your own cards", MINE, [...BOARD, THEIRS]],
  ["the cards of somebody else", [THEIRS], [...BOARD, ...MINE]],
  ["one of the five", [BOARD[1] as Box], [...MINE, THEIRS]],
  ["what is spread over the table", [BOARD[0] as Box, ...MINE], [THEIRS]],
])("%s: never under the bubble, and it stays in the room", (_, targets, rest) => {
  const placed = placeBubble(SIZE, ROOM, targets, [], rest);
  const own = whole(placed);
  for (const box of targets) expect(shared(own, box)).toBe(0);
  expect(shared(own, ROOM)).toBe(SIZE.width * SIZE.height);
  // There is something between them for the arrow, and it goes to one of them.
  const target = targets[placed.to] as Box;
  const { line, head } = arrowTo(own, target);
  expect(head).not.toBe("");
  const [x, y] = (line.split(" ").slice(-2) as string[]).map(Number) as [number, number];
  const near = at(target.left - 8, target.top - 8, 0, 0);
  expect(x).toBeGreaterThanOrEqual(near.left);
  expect(x).toBeLessThanOrEqual(target.right + 8);
  expect(y).toBeGreaterThanOrEqual(near.top);
  expect(y).toBeLessThanOrEqual(target.bottom + 8);
});

test("what is lit as well stays free too, when there is another place", () => {
  const you = at(70, 375, 46, 48);
  const placed = placeBubble(SIZE, ROOM, [THEIRS], [you], [...BOARD, ...MINE]);
  expect(shared(whole(placed), you)).toBe(0);
});

test("without anything to point at it goes to the middle, and has no arrow", () => {
  expect(placeBubble(SIZE, ROOM, [], [], BOARD)).toEqual({ left: 36, top: 255, to: -1 });
});

test("higher than the room: it begins at the top, so the first words are there", () => {
  const { top } = placeBubble({ width: 318, height: 900 }, ROOM, [THEIRS], [], []);
  expect(top).toBe(ROOM.top);
});

test("too close for an arrow: then there is none", () => {
  expect(arrowTo(at(0, 0, 100, 50), at(0, 55, 100, 50))).toEqual({ line: "", head: "" });
});

test("an outline goes all the way round", () => {
  const box = at(10, 10, 40, 20);
  expect(boxOf(cornersOf(box, 3, 5))).toEqual({ left: 7, top: 7, right: 53, bottom: 33 });
  expect(outline([cornersOf(box, 0, 0)]).match(/L/g)).toHaveLength(7);
});
