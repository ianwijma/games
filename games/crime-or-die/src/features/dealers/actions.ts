/** Selling what they stole. */
import type { ActionPart } from "../../play/actionpart";
import { dollars } from "../../play/dollars";

export const sells: ActionPart<"sell"> = (me) => {
  const sale = me.sale();
  if (!sale) return null;
  const off = sale.price === null;
  const says = { label: sale.label, short: sale.price === null ? "Sell" : dollars(sale.price) };
  return { place: "deal", sign: "sell", ...says, key: "deal", off, act: () => me.sell() };
};
