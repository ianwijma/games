/** What a patrol knows of the army: the gun that it has, which only turns when it came in a tank. */
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";

/** What a patrol knows of it. Every patrol has one, and only in a tank it does something. */
export interface Gun {
  /** Every look. `goal`: where they see whom they are after, or null. Then it points to `last`, where they saw them last. */
  tick(
    car: Loose,
    who: Guest | null,
    goal: { x: number; y: number } | null,
    last?: { x: number; y: number } | null,
  ): void;
}
