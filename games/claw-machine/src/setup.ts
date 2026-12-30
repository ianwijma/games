/**
 * What you set in the lobby, for a new game. A level sets all of it at once. Whoever changes one of them has
 * settings of their own from then on ("Custom").
 */
import type { ClawSetup } from "@games/claw";

/** How strong the claw is. The same at every play: it never lets go on purpose. */
export type Grab = "weak" | "normal" | "strong";
/** How fast it goes with the stick and to the hole. Fast swings more. */
export type Pace = "slow" | "normal" | "fast";

export interface Values {
  /** Toys in a full box. */
  toys: number;
  /** New ones fall in when some are gone. Off: you play it empty. */
  refill: boolean;
  grab: Grab;
  pace: Pace;
  /** So many seconds to aim, from when you first move the claw. 0: as long as you like. */
  clock: number;
}

/** What can be chosen, in the order of the lobby, with its name there. */
export const CHOICES: {
  readonly [Key in keyof Values]: {
    title: string;
    all: readonly (readonly [Values[Key], string])[];
  };
} = {
  toys: {
    title: "Toys in the box",
    all: [
      [10, "10"],
      [20, "20"],
      [30, "30"],
      [40, "40"],
    ],
  },
  refill: {
    title: "When you win toys",
    all: [
      [true, "New ones fall in"],
      [false, "Play it empty"],
    ],
  },
  grab: {
    title: "How strong the claw is",
    all: [
      ["weak", "Weak"],
      ["normal", "Normal"],
      ["strong", "Strong"],
    ],
  },
  pace: {
    title: "How fast the claw goes",
    all: [
      ["slow", "Slow"],
      ["normal", "Normal"],
      ["fast", "Fast"],
    ],
  },
  clock: {
    title: "Time limit to aim",
    all: [
      [0, "Off"],
      [30, "30 s"],
      [20, "20 s"],
      [10, "10 s"],
    ],
  },
};

export type Level = "easy" | "medium" | "hard";

/**
 * Medium is the machine that the owner played and loves. How often a play wins, over games of a computer
 * that aims within a centimetre: about 5, 4 and 3 times in ten. For people the speed and the clock count too.
 */
export const LEVELS: Record<Level, { name: string; values: Values }> = {
  easy: {
    name: "Easy",
    values: { toys: 40, refill: true, grab: "strong", pace: "slow", clock: 0 },
  },
  medium: {
    name: "Medium",
    values: { toys: 30, refill: true, grab: "normal", pace: "normal", clock: 0 },
  },
  hard: {
    name: "Hard",
    values: { toys: 20, refill: true, grab: "weak", pace: "fast", clock: 20 },
  },
};

/** What the lobby has on: a level, or your own settings. Those stay when you look at a level in between. */
export interface Choice {
  level: Level | "custom";
  own: Values | null;
}
/** What a game is played with. It keeps this until it ends, whatever is chosen for the next one. */
export interface Setup extends Values {
  level: Choice["level"];
}

export const CHOICE: Choice = { level: "medium", own: null };
export const nameOf = (level: Choice["level"]): string =>
  level === "custom" ? "Custom" : LEVELS[level].name;

export const setupOf = ({ level, own }: Choice): Setup => ({
  level,
  ...(level === "custom" ? (own ?? LEVELS.medium.values) : LEVELS[level].values),
});
/** Another level. The first time on Custom it begins with what was on. */
export const withLevel = (choice: Choice, level: Choice["level"]): Choice => {
  const { level: _, ...now } = setupOf(choice);
  return { level, own: level === "custom" ? (choice.own ?? now) : choice.own };
};
/** One of the settings is another one now: that makes them yours. */
export const withValue = (choice: Choice, value: Partial<Values>): Choice => {
  const { level: _, ...now } = setupOf(choice);
  return { level: "custom", own: { ...now, ...value } };
};

/** How strong and how fast for the physics. 1 is what the owner played and called good. */
const GRAB: Record<Grab, number> = { weak: 0.35, normal: 1, strong: 2.2 };
const PACE: Record<Pace, number> = { slow: 0.7, normal: 1, fast: 1.5 };
export const clawOf = ({ grab, pace }: Values): Required<ClawSetup> => ({
  grab: GRAB[grab],
  pace: PACE[pace],
});

/** With so few toys left new ones fall in. */
export const lowOf = ({ toys }: Values): number => Math.floor(toys * 0.75);

/** The settings in one line, for whoever keeps them folded in. */
export const aboutOf = ({ toys, refill, grab, pace, clock }: Values): string => {
  const claw = [grab, pace].filter((word) => word !== "normal").join(" and ") || "normal";
  return [
    refill ? `${toys} toys` : `${toys} toys to play empty`,
    `a ${claw} claw`,
    clock > 0 ? `${clock} seconds to aim` : "no clock",
  ].join(", ");
};

/** Settings out of something that was kept. Null when one of them is not there or makes no sense. */
export function valuesFrom(kept: Partial<Values> | null | undefined): Values | null {
  if (!kept) return null;
  const good = (Object.keys(CHOICES) as (keyof Values)[]).every((key) =>
    CHOICES[key].all.some(([value]) => value === kept[key]),
  );
  if (!good) return null;
  const { toys, refill, grab, pace, clock } = kept as Values;
  return { toys, refill, grab, pace, clock };
}
export const isLevel = (level: unknown): level is Choice["level"] =>
  level === "custom" || (typeof level === "string" && Object.hasOwn(LEVELS, level));
