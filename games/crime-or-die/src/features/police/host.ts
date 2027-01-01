/** What goes on between them and the police, where only their own page sees it. */
import type { Handlers } from "../../room/handler";

export const POLICE = {
  yield(_host, v) {
    v.givesIn = v.law.cuffs;
  },
  // What goes on in a station only their page knows. On the street the town sees it all by itself.
  wanted(host, v, r) {
    const { town } = host;
    if (v.shop !== 0) town.systems.desk.suspects(v, r[1]);
  },
  caught(host, v) {
    const { town } = host;
    if (v.shop === 0) return;
    town.systems.desk.caught(v);
    v.tally.arrests++;
  },
} satisfies Partial<Handlers>;
