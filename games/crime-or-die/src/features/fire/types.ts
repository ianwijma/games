/** What others may know of fire: a tree or a wreck that burns, and where a hose lies. */
import type { Spot } from "../../play/between";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Blaze } from "../../traffic/brigade";

/** Something that burns: a tree, or what is left of a car. */
export interface Fire extends Blaze {
  tree: Kerb | null;
  car: Loose | null;
}

/** A hose, or the part of it that is on the floor somebody looks at, and what the water comes down on. */
export interface HoseLine {
  line: Spot[];
  spray: Spot | null;
}
