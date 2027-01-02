/** The suit of who is invincible: a walking steam boiler. Only the cheats can do that, see `designer/cheats.tsx`. No screen. */
import type { World } from "./world";

/** They wear it for as long as nothing runs out and nothing knocks them over. */
export const inBoiler = ({ vitals, fight }: Pick<World, "vitals" | "fight">): boolean =>
  vitals.steady && vitals.endless.health && vitals.endless.armour && fight.endless;
