/** Weapons as something for sale. What a shop calls each of them and what it asks is in its own file: see `sold` in `people/arm.ts`. Pure. */
import type { Arm, SoldArm } from "../people/arms";
import type { Goods } from "./kind";

/** All of these that a shop has, in this order. */
export const waresOf = (arms: readonly Arm[]): Goods[] =>
  arms.flatMap(({ id, label, sold }) =>
    sold ? [{ name: sold.name ?? label, price: sold.price, does: id as SoldArm }] : [],
  );
