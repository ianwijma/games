/**
 * Somebody who plays by the computer, with the eyes and thumbs of a person: they need time to see somebody, time to get there, and
 * now and then they hit beside it. For measuring how hard a round is, and for the picture behind a menu. It says nothing about fun.
 */
import { createDice, type Dice } from "./dice";
import { FULL, HER_GRACE, type Head, hit, type Round, slam } from "./round";

export interface Skill {
  /** Seconds from seeing somebody to a tap. */
  sees: number;
  /** Seconds from one tap to the next, for two thumbs together. */
  hands: number;
  /** How often they do not see that it is the nurse, and how often they miss. */
  fooled: number;
  misses: number;
  /** From how high on they hit. */
  dares: number;
}

/**
 * From studies: one thing on a screen takes a grown-up about 0.23 s, and a choice between a few 0.36 to 0.41. With nine places and a
 * thumb that has to go there I take more, and that part is a guess. `first` is set after the first real round of the owner: 67
 * seconds, 108 bonks, nearly all of them at once, and 9 times the nurse.
 */
export const SKILLS = {
  first: { sees: 0.62, hands: 0.38, fooled: 0.4, misses: 0.2, dares: 0.3 },
  used: { sees: 0.52, hands: 0.27, fooled: 0.1, misses: 0.07, dares: 0.6 },
  good: { sees: 0.43, hands: 0.19, fooled: 0.02, misses: 0.03, dares: 0.8 },
} as const satisfies Record<string, Skill>;

export interface Hand {
  skill: Skill;
  dice: Dice;
  /** Not before this can they tap again. */
  free: number;
  /** For everybody who looks out: from when on they can hit him, or never. */
  plans: Map<number, number>;
}
export const newHand = (skill: Skill, seed: number): Hand => ({
  ...{ skill, dice: createDice(seed ^ 0x5bd1e995), free: 0, plans: new Map() },
});

export function plays(round: Round, hand: Hand) {
  const { skill, dice, plans } = hand;
  if (round.over) return;
  for (const head of round.heads) {
    if (!head || plans.has(head.id)) continue;
    const spared = head.who === "nurse" && dice.next() >= skill.fooled;
    const sees = head.who === "nurse" ? HER_GRACE + skill.sees * 0.5 : skill.sees;
    plans.set(head.id, spared ? Number.POSITIVE_INFINITY : round.time + sees);
  }
  if (round.time < hand.free) return;
  const high = round.heads.filter((h) => h && h.who !== "nurse" && h.up > 0.5);
  if (round.power === FULL && (high.length > 2 || high.some((h) => h && h.up > 0.93))) {
    slam(round);
    hand.free = round.time + skill.hands * 2;
    return;
  }
  // The highest first. But the more of them there are, the sooner.
  const dares = skill.dares - Math.max(0, high.length - 1) * 0.09;
  let first: { hole: number; head: Head } | null = null;
  for (const [hole, head] of round.heads.entries()) {
    if (!head || head.up < dares || (plans.get(head.id) ?? 0) > round.time) continue;
    if (!first || head.up > first.head.up) first = { hole, head };
  }
  if (!first) return;
  const { hole, head } = first;
  hand.free = round.time + skill.hands * (0.85 + dice.next() * 0.3);
  // Now and then beside it, on the hole next to him.
  if (dice.next() < skill.misses) hit(round, hole % 3 === 2 ? hole - 1 : hole + 1);
  else {
    hit(round, hole);
    // A helmet: the second one comes right after it.
    if (round.heads[hole]) plans.set(head.id, round.time + skill.hands);
  }
}
