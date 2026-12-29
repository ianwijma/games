/** Every toy that can be in the box: eight animals, each in two sets of colours and in gold. */
import {
  type Animal,
  BALL,
  BEAR,
  CAT,
  type Dress,
  DUCK,
  FROG,
  OCTOPUS,
  PENGUIN,
  RABBIT,
  type ToyLook,
  type ToyShape,
} from "@games/claw";

export type Rarity = "common" | "rare" | "gold";

export interface ToyKind {
  name: string;
  rarity: Rarity;
  shape: ToyShape;
  look: ToyLook;
}

/** How often each of them is put in the box, compared with the others. */
export const OFTEN: Record<Rarity, number> = { common: 10, rare: 4, gold: 1 };

const GOLD: Dress = { main: "#e9ae34", light: "#f7d683", extra: "#c98a1c", cloth: "gold" };

/** Gold is heavier and smoother, so the claw loses it sooner. That is all that makes it hard to win. */
const inGold = ({ shape }: Animal): ToyShape => ({
  ...shape,
  weight: shape.weight * 1.35,
  grip: Math.min(shape.grip, 0.42),
  rolls: Math.min(shape.rolls, 0.05),
});

const three = (
  animal: Animal,
  [common, dress]: readonly [string, Dress],
  [rare, other]: readonly [string, Dress],
  gold: string,
): ToyKind[] => [
  { name: common, rarity: "common", shape: animal.shape, look: animal.look(dress) },
  { name: rare, rarity: "rare", shape: animal.shape, look: animal.look(other) },
  { name: gold, rarity: "gold", shape: inGold(animal), look: animal.look(GOLD) },
];

/** A game that is saved knows a toy by its place in this list: a new one goes at the end. */
export const TOYS: readonly ToyKind[] = [
  ...three(
    BEAR,
    ["Honey bear", { main: "#b9773a", light: "#f0d2a2" }],
    ["Berry bear", { main: "#d2475a", light: "#ffd7d2" }],
    "Golden bear",
  ),
  ...three(
    RABBIT,
    ["Snow rabbit", { main: "#efe9e2", light: "#ffffff", extra: "#f2a3b1" }],
    ["Lilac rabbit", { main: "#a98ad8", light: "#efe6ff", extra: "#ffb7c6" }],
    "Golden rabbit",
  ),
  ...three(
    DUCK,
    ["Yellow duck", { main: "#f6c829", light: "#fbdc6a", extra: "#f08a24" }],
    ["Pond duck", { main: "#3f9fd8", light: "#8fd0f2", extra: "#f6b32c" }],
    "Golden duck",
  ),
  ...three(
    BALL,
    ["Beach ball", { main: "#f2ede2", light: "#2f86cf", extra: "#f0b429" }],
    ["Candy ball", { main: "#fff4ef", light: "#df3f52", extra: "#ff9fb0" }],
    "Golden ball",
  ),
  ...three(
    CAT,
    ["Ginger cat", { main: "#e58a3a", light: "#fff0dc", extra: "#f4a1a1" }],
    ["Midnight cat", { main: "#3b3a4c", light: "#b9b6cc", extra: "#f0a0b6" }],
    "Golden cat",
  ),
  ...three(
    FROG,
    ["Pond frog", { main: "#86c93f", light: "#eff5bf", extra: "#f59c8a" }],
    ["Sunset frog", { main: "#ee6a3c", light: "#ffe3b0", extra: "#ffc65a" }],
    "Golden frog",
  ),
  ...three(
    PENGUIN,
    ["Ice penguin", { main: "#34425c", light: "#f6f3ec", extra: "#f0962c" }],
    ["Rose penguin", { main: "#e07f9f", light: "#fff3ee", extra: "#f3b13c" }],
    "Golden penguin",
  ),
  ...three(
    OCTOPUS,
    ["Coral octopus", { main: "#f07b6c", light: "#ffc2a8", extra: "#ffa79a" }],
    ["Deep octopus", { main: "#5a6fd6", light: "#a9c0ff", extra: "#c39af0" }],
    "Golden octopus",
  ),
];
