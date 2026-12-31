/** What somebody can do in a bank: bring their cash to a teller. */
import type { ActionPart } from "../actionpart";
import { dollars } from "../dollars";

export const deposits: ActionPart<"bank"> = (me) => {
  const much = me.teller();
  if (much === null) return null;
  const off = much === 0;
  const label = off ? "No cash on you" : `Bank ${dollars(much)}`;
  const says = { label, short: off ? "Bank" : label, key: "deal" } as const;
  return { place: "deal", sign: "bank", ...says, off, act: () => me.deposit() };
};
