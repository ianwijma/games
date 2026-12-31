/** Money as text, with the minus of what somebody owes. The one of the casino leaves that out: see `casinoparts.tsx`. */

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en")}`;
