/** What somebody can do in a casino: sit down at a game, and tell a table what the dealer has. */
import type { ActionPart } from "../../play/actionpart";

export const coughs: ActionPart<"cough"> = (me) => {
  const { watched } = me;
  if (watched && (watched.card ?? -1) >= 0) {
    const says = watched.told ? "They know" : "Cough: tell the table";
    const own = { label: says, short: watched.told ? "They know" : "Cough", off: watched.told };
    return { place: "machine", sign: "cough", ...own, key: "use", act: () => me.cough() };
  }
  return null;
};

export const plays: ActionPart<"play"> = (me) => {
  const game = me.gameHere();
  if (!game) return null;
  const { label } = game.place;
  const says = { label: `Play: ${label.toLowerCase()}`, short: "Play" };
  return { place: "machine", sign: "play", ...says, key: "use", act: () => me.play() };
};
