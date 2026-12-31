/** What the owner can change about the room while a round goes on. */
import type { Acts } from "../act";
import type { Head } from "../head";
import type { Tick } from "../roundpart";

/** Minutes that the room can wait for its owner, and how many that are as long as nobody said so. */
export const WAITS = [1, 3, 5, 10] as const;
export const USUAL_WAIT = 3;

/** Everybody hears both, whenever one of them is another one. */
function changes(head: Head, more: Partial<Pick<Head, "friendly" | "wait">>, { emit }: Tick) {
  const { friendly, wait } = head;
  const rules = { friendly, wait, ...more };
  if (rules.friendly === friendly && rules.wait === wait) return;
  Object.assign(head, rules);
  emit({ k: "rules", ...rules });
}

export const RULES_ACTS = {
  friendly: {
    owner: true,
    parses: ({ on }) => (typeof on === "boolean" ? { on } : null),
    does: (head, _who, { on }, ctx) => changes(head, { friendly: on }, ctx),
  },
  wait: {
    owner: true,
    parses(raw) {
      const minutes = WAITS.find((m) => m === raw.minutes);
      return minutes ? { minutes } : null;
    },
    does: (head, _who, { minutes }, ctx) => changes(head, { wait: minutes }, ctx),
  },
} satisfies Partial<Acts>;
