/** The arcades where nobody asks who filled the machines. Pure. */
import type { Unit } from "../shops/unit";

const DARK = "joystickup confess tokeneffort evidencecrane".split(" ");
export const isDark = ({ kind }: Pick<Unit, "kind">): boolean => DARK.includes(kind.id);
/** What falls out of the machines of an arcade. */
export const bagOf = (shop: Pick<Unit, "kind">) => (isDark(shop) ? "shady" : "bright");
