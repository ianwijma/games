/** What somebody can do on, off and beside a boat, besides sailing it. */
import type { ActionPart } from "../../play/actionpart";
import type { World } from "../../play/world";

const ladder = (me: World) => me.ladder();

export const climbsUp: ActionPart<"ladder"> = (me, look) => {
  const way = look.once(ladder);
  if (!way || way.low) return null;
  const own = { label: "Climb on board", short: "Climb up", key: "use" } as const;
  return { place: "transit", sign: "ladder", ...own, act: () => me.climbAboard() };
};

/** After its wheel: most who come to a boat want to sail it. */
export const walksOn: ActionPart<"ladder"> = (me, look) => {
  const way = look.once(ladder);
  if (!way?.low) return null;
  const own = { label: `Walk onto the ${way.label}`, short: "On deck", key: "deal" } as const;
  return { place: "transit", sign: "ladder", ...own, act: () => me.climbAboard() };
};

export const jumpsOver: ActionPart<"car"> = (me) => {
  const over = me.alongside();
  if (!over) return null;
  const says = { label: `Jump over to the ${over.label}`, short: "Jump over" };
  const own = { place: "transit", sign: "car", ...says, key: "use" } as const;
  return { ...own, act: () => me.jumpsOver() };
};

export const stepsOff: ActionPart<"out"> = (me) => {
  const off = me.overSide();
  if (!off) return null;
  const label = off.dry ? "Step off the boat" : "Jump in the water";
  const own = { label, short: off.dry ? "Step off" : "Jump in", key: "deal" } as const;
  return { place: "transit", sign: "out", ...own, act: () => me.stepsOff() };
};

export const moors: ActionPart<"anchor"> = (me) => {
  const moor = me.canMoor();
  if (!moor) return null;
  const { does, car: boat } = moor;
  const holds = boat.moor?.rope === 0 ? "Untie the boat" : "Raise the anchor";
  const label = does === "free" ? holds : does === "tie" ? "Tie the boat up" : "Drop the anchor";
  const short = does === "free" ? "Let go" : does === "tie" ? "Tie up" : "Anchor";
  // Never by accident, when all they want is to get off.
  const own = { label, short, key: "moor", rare: true } as const;
  return { place: "machine", sign: "anchor", ...own, act: () => me.moors() };
};
