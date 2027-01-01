/** Helping up a friend who is down. That is no action but something that they hold on to: the button for it is in `designer/footer.tsx`. */
import type { HoldPart } from "../../play/actionpart";

export const helps: HoldPart = (me) => me.patient() !== null;
