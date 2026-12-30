/**
 * An evening of baccarat for one to twenty, in three ways (`config.ts`): `nines.ts`, `bank.ts` and `squeeze.ts`. Here is
 * what they share: who sits there, a card that is bent open for all to see, and going on to the next round.
 *
 * **A view never has more of a card than what everybody may know.** While somebody bends it, that is what it can still be:
 * the edges of a 6, a 7 and an 8 look the same, so a page is only told "three pips".
 */
import { defineGame, GameError } from "@games/game";
import { bank } from "./bank";
import { type Config, DEFAULTS, guestsFor, type Mode, readConfig, SEATS } from "./config";
import { CREW } from "./crew";
import { nines } from "./nines";
import { squeeze } from "./squeeze";
import {
  type Action,
  type Banked,
  type Chair,
  friendsOf,
  holdsCard,
  isAway,
  isHere,
  looks,
  misses,
  type Rules,
  type State,
  type Turn,
  type View,
} from "./state";

export { type Config, DEFAULTS, type Mode } from "./config";
export { CREW } from "./crew";
export type { Action, Bet, Chair, Dealt, Shout, Side, State, View } from "./state";

const RULES: Readonly<Record<Mode, Rules>> = { nines, bank, squeeze };
const rulesOf = ({ config }: Pick<State, "config">): Rules => RULES[config.mode];

/** Rounds in this evening, or null: it has no end of its own. */
export const roundsIn = (state: Pick<State, "config" | "chairs">): number | null =>
  state.config.end === "never" ? null : rulesOf(state).most(state);

/** On to the next round, or this was the last one. */
function goesOn(turn: Turn): void {
  const { state } = turn;
  const most = roundsIn(state);
  const friends = friendsOf(state);
  const stops = most === null && friends.length > 0 && friends.every((s) => state.stops[s]);
  if (stops || (most !== null && state.round >= most)) {
    state.phase = "over";
    state.deadline = null;
    return;
  }
  state.round++;
  state.gains = state.chairs.map(() => 0);
  rulesOf(state).begins(turn);
}

export const game = defineGame<State, Action, View, Config>({
  id: "baccarat",
  version: 1,
  minPlayers: 1,
  maxPlayers: SEATS,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config, now }) {
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    const crew = [...CREW.keys()];
    const many = Math.min(guestsFor(config, players.length), SEATS - players.length, CREW.length);
    for (let k = 0; k < many; k++) {
      const [guest = 0] = crew.splice(random.int(crew.length), 1);
      chairs.push({ player: null, guest });
    }
    const none = () => chairs.map(() => 0);
    const nobody = () => chairs.map(() => false);
    const banked: Banked = {
      ...{ holder: 0, pot: 0, wins: 0, dares: [], bets: [], banco: null, leader: null },
      ...{ hands: [[], []], looked: [false, false], asks: null, third: [false, false] },
      ...{ shown: false, end: null, shouts: [] },
    };
    const state: State = {
      ...{ config: { ...config }, chairs, phase: "told", round: 1, step: 0, dealt: 0, bend: null },
      // In Nine cards there is nothing to bet: what you win is your score.
      money: chairs.map(() => (config.mode === "nines" ? 0 : config.purse)),
      ...{ loans: none(), gains: none(), ready: nobody(), deadline: null },
      ...{ missed: none(), stops: nobody() },
      nines: { squares: [], card: null, n: 0, places: [], bank: [], opened: 0, wins: [] },
      squeeze: { bets: [], hands: [[], []], opened: [0, 0], first: 0, road: [] },
      bank: banked,
    };
    rulesOf(state).begins({ state, random, now });
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You do not sit at this table");
    if (state.phase === "over") throw new GameError("The evening is over");
    const turn: Turn = { state, random, now };
    switch (action.type) {
      case "bend":
        looks(state, seat, action);
        return isHere(state, seat);
      case "open":
        isHere(state, seat);
        if (holdsCard(state, seat, action.id)) rulesOf(state).opened(turn);
        return;
      case "ready":
        if (state.phase !== "told" || action.round !== state.round) {
          throw new GameError("The next round has begun");
        }
        state.ready[seat] = true;
        isHere(state, seat);
        if (friendsOf(state).every((s) => state.ready[s])) goesOn(turn);
        return;
      case "stop":
        if (state.config.end !== "never") throw new GameError("This evening has its own end");
        state.stops[seat] = action.stop === true;
        return isHere(state, seat);
      default:
        if (!rulesOf(state).acts(turn, seat, action)) {
          throw new GameError("That is not something you can do here");
        }
    }
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    const turn: Turn = { state, random, now };
    const { phase, bend } = state;
    if (phase === "told") return goesOn(turn);
    if (phase !== "bend") return rulesOf(state).late(turn);
    if (bend?.turner != null) misses(state, [bend.turner]);
    rulesOf(state).opened(turn);
  },

  isOver: (state) => state.phase === "over",

  view(state, viewer) {
    const own = state.chairs.findIndex((c) => c.player !== null && c.player === viewer);
    const { missed, ...seen } = state;
    return {
      ...{ ...seen, peek: null, away: missed.map((_, seat) => isAway({ missed }, seat)) },
      ...rulesOf(state).hides(state, own),
    };
  },
});
