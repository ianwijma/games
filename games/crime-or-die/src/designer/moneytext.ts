/**
 * Money as text, with the minus of what somebody owes: `$-250`. `dollars` in `casinoparts.tsx` is another one: it leaves the minus out,
 * because at a table a word says whether they lost it.
 */
export const moneyText = (n: number): string => `$${Math.round(n).toLocaleString("en")}`;
