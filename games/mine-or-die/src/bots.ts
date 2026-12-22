/**
 * Bot players (test tools, 1C) as the rules see them: a record in `Head.bots`, stepped by the
 * game's normal step with the seats. In normal play there are none. What a bot decides lives in
 * `tools/host.ts`; this file only lists them in a fixed order.
 */

/** The number in a bot id: `bot-3` is 3. */
export const botNumber = (id: string): number => Number(id.slice(4));

/** A bot's name: `bot-3` is "Bot 3". */
export const botName = (id: string): string => `Bot ${botNumber(id)}`;

const NONE: [string, never][] = [];

/** The bots in id order, the order of the snapshot's rows after the seats. */
export function botsOf<B>(state: { bots?: Record<string, B> }): [string, B][] {
  const bots = state.bots;
  if (!bots) return NONE;
  const ids = Object.keys(bots);
  if (ids.length === 0) return NONE;
  return ids.sort((a, b) => botNumber(a) - botNumber(b)).map((id) => [id, bots[id] as B]);
}
