/**
 * Somebody who plays by the computer, with the eyes and thumbs of a person: they need time to see somebody, time to get there, and
 * now and then they hit beside it. For measuring how hard a round is, and for the picture behind a menu. It says nothing about fun.
 */
import { createDice, type Dice } from "./dice";
import { type Head, hit, type Round } from "./round";

export interface Skill {
  /** Seconds from seeing somebody to a tap, and how much that differs from tap to tap. */
  sees: number;
  differs: number;
  /** Seconds from one tap to the next, for each of two thumbs together. */
  hands: number;
  /** How often they do not see that it is the nurse, and how often they miss. */
  fooled: number;
  misses: number;
  /** `climb`: from how high on they hit. */
  dares: number;
  /** `beat`: how far beside the beat, in seconds. */
  timing: number;
}

/**
 * From studies: one thing on a screen takes a grown-up about 0.23 s, and a choice between a few 0.36 to 0.41. With nine places and a
 * thumb that has to go there I take 0.5 to 0.65. That part is a guess.
 */
export const SKILLS = {
  first: {
    sees: 0.65,
    differs: 0.13,
    hands: 0.3,
    fooled: 0.2,
    misses: 0.08,
    dares: 0.35,
    timing: 0.07,
  },
  used: {
    sees: 0.52,
    differs: 0.09,
    hands: 0.21,
    fooled: 0.08,
    misses: 0.04,
    dares: 0.6,
    timing: 0.045,
  },
  good: {
    sees: 0.43,
    differs: 0.06,
    hands: 0.15,
    fooled: 0.02,
    misses: 0.015,
    dares: 0.8,
    timing: 0.025,
  },
} as const satisfies Record<string, Skill>;

export interface Hand {
  skill: Skill;
  dice: Dice;
  /** Not before this can they tap again. */
  free: number;
  /** For everybody who looks out: when they would hit him, or never. */
  plans: Map<number, number>;
}
export const newHand = (skill: Skill, seed: number): Hand => ({
  ...{ skill, dice: createDice(seed ^ 0x5bd1e995), free: 0, plans: new Map() },
});

/** About a bell: three throws of a die are close enough. */
const wobble = (dice: Dice) => (dice.next() + dice.next() + dice.next()) * 2 - 3;

export function plays(round: Round, hand: Hand) {
  const { skill, dice, plans } = hand;
  if (round.over || round.time < hand.free) return;
  let first: { hole: number; when: number } | null = null;
  for (const [hole, head] of round.heads.entries()) {
    if (!head) continue;
    const when = plannedFor(round, head, hand);
    if (when > round.time) continue;
    // `climb`: the highest first. Otherwise whoever they saw first.
    const order = round.way === "climb" ? -head.up : when;
    if (!first || order < first.when) first = { hole, when: order };
  }
  if (!first) return;
  const { hole } = first;
  hand.free = round.time + skill.hands * (0.85 + dice.next() * 0.3);
  if (dice.next() < skill.misses) {
    // Beside it, on the hole next to him.
    hit(round, hole % 3 === 2 ? hole - 1 : hole + 1);
    return;
  }
  const head = round.heads[hole] as Head;
  hit(round, hole);
  // A helmet: the second one comes right after it.
  if (round.heads[hole]) plans.set(head.id, round.time + skill.hands);
}

function plannedFor(round: Round, head: Head, { skill, dice, plans }: Hand): number {
  const known = plans.get(head.id);
  if (known !== undefined && round.way !== "climb") return known;
  if (round.way === "climb") {
    if (known === undefined) {
      const fooled = head.who === "nurse" && dice.next() < skill.fooled * 0.5;
      plans.set(
        head.id,
        head.who === "nurse" && !fooled ? Number.POSITIVE_INFINITY : round.time + skill.sees,
      );
      return Number.POSITIVE_INFINITY;
    }
    // Everything that is high enough to be worth it, but the more of them there are the sooner.
    const others = round.heads.filter((h) => h && h.up > 0.45).length;
    const dares = skill.dares - Math.max(0, others - 1) * 0.09;
    return head.up >= dares ? known : Number.POSITIVE_INFINITY;
  }
  const fooled = dice.next() < skill.fooled;
  const when =
    head.who === "nurse" && !fooled
      ? Number.POSITIVE_INFINITY
      : round.way === "beat"
        ? head.until + wobble(dice) * skill.timing - 0.01
        : round.time + Math.max(0.2, skill.sees + wobble(dice) * skill.differs);
  plans.set(head.id, when);
  return when;
}
