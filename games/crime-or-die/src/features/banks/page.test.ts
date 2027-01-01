/** Bringing cash to a teller, on the page of a player: what it sends, and that it knows from then on which news about money is old. */
import { expect, test, vi } from "vitest";
import { open } from "../../room/testreports";

test("the page keeps the number of that report, so news from before it does not give the cash back", () => {
  const { mirror } = open();
  const send = vi.spyOn(mirror, "send").mockReturnValueOnce(41).mockReturnValueOnce(42);
  mirror.systems.banks.deposit();
  expect([send.mock.calls, mirror.paid]).toEqual([[[["bank"]]], 41]);
  mirror.systems.banks.deposit();
  expect([send.mock.calls.length, mirror.paid]).toEqual([2, 42]);
});
