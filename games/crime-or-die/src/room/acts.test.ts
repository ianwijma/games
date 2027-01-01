/** What the compiler says about the table of what somebody can ask of a round. What each act does: `actsround.test.ts`, and that of a feature. */
import { GameError } from "@games/game";
import { expect, test, vi } from "vitest";
import type { Act, Acts } from "./act";
import { ACTS, doAction, parseAction, type WrongActs } from "./acts";
import type { Action } from "./head";

test("the table does not compile when nobody does an action, or when two do", () => {
  type Others = Omit<Acts, "go" | "job">;
  type Go = Pick<Acts, "go">;
  type Job = Pick<Acts, "job">;
  // @ts-expect-error: nobody does the job. When this line is an error, nobody is told any more what they forgot.
  const forgot: Record<WrongActs<readonly [Others, Go]>, never> = {};
  // @ts-expect-error: two of them do the job, and only the last one would be asked.
  const twice: Record<WrongActs<readonly [Others, Job, Go, Job]>, never> = {};
  const whole: Record<WrongActs<readonly [Others, Job, Go]>, never> = {};
  expect([forgot, twice, whole]).toEqual([{}, {}, {}]);
});

test("an act that has the name of no action does not compile, nor one that reads what is not in it", () => {
  const own = {
    // @ts-expect-error: there is no such action.
    goes: { parses: () => ({}), does() {} },
  } satisfies Partial<Acts>;
  const other = {
    pick: {
      // @ts-expect-error: where somebody wants to begin is a number.
      parses: () => ({ place: "home" }),
      // @ts-expect-error: and it is called `place`.
      does: (_head, _who, { home }) => home,
    },
  } satisfies Partial<Acts>;
  expect([own, other]).toHaveLength(2);
});

/** Who may ask for it, by its name. Whoever adds an action writes here who that is. */
const WHO = {
  ...{ friendly: "owner", wait: "owner", go: "owner" },
  ...{ ready: "everybody", pick: "everybody", job: "everybody" },
} satisfies Record<Action["type"], "owner" | "everybody">;

test("every action is in the table when the game runs, and only the owner may do what is theirs", () => {
  expect(Object.keys(ACTS).sort()).toEqual(Object.keys(WHO).sort());
  for (const [type, who] of Object.entries(WHO)) {
    const act = ACTS[type as Action["type"]] as Act<Action["type"]>;
    const does = vi.spyOn(act, "does").mockImplementation(() => {});
    const asks = (id: string) =>
      doAction({} as never, id, { type } as never, { owner: "ann" } as never, { forced: false });
    try {
      asks("ann");
      if (who === "owner") {
        expect(() => asks("bo"), type).toThrow(new GameError("Only the owner can change this"));
      } else asks("bo");
      expect(does.mock.calls.length, type).toBe(who === "owner" ? 1 : 2);
    } finally {
      does.mockRestore();
    }
  }
});

test.each(["dance", "constructor", "__proto__", "toString", 5, null, ["go"]])(
  "%s is no action, whatever is in it",
  (type) => {
    const raw = JSON.parse(`{"type":${JSON.stringify(type)},"on":true,"place":1,"minutes":5}`);
    expect(() => parseAction(raw)).toThrow(new GameError("Nothing to do"));
  },
);
