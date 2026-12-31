/** What a page shows of any game in a casino or an arcade. */

/** What a page shows of any game. */
export interface View {
  /** Won minus lost since they sat down. */
  sum: number;
  /** Who else sits at it, and on which stool. */
  mates: [seat: number, id: string][];
  /** A friend behind the dealer coughed: who that was, and which card is hidden. */
  hint?: [id: string, card: number];
  /** They could not carry what came out last, so somebody bought it from them. */
  sold?: boolean;
}
/** Without what is the same for all of them. */
export type Own<T> = T extends View ? Omit<T, keyof View> : never;
