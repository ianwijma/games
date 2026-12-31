/** What somebody can do with a boat race: begin or join one, not wait for the rest, and give up. */
import type { ActionPart } from "../../play/actionpart";

export const races: ActionPart<"race"> = (me) => {
  const { race } = me;
  if (race?.mine) {
    if (race.phase === "asks") {
      const says = { label: "Start the race now", short: "Start now", key: "deal" } as const;
      return { place: "deal", sign: "race", ...says, act: () => me.asksRace("go") };
    }
    if (race.phase === "over") return null;
    const own = { label: "Give up the race", short: "Give up", rare: true };
    return { place: "deal", sign: "race", ...own, act: () => me.asksRace("stop") };
  }
  if (!me.canRace) return null;
  const joins = race?.phase === "asks";
  const says = { label: joins ? "Join the race" : "Race around the buoys", short: "Race" };
  const act = () => me.asksRace("race");
  const alone = { label: "Against the clock", act: () => me.asksRace("clock") };
  const more = joins ? {} : { more: [{ label: "Against other boats", act }, alone] };
  return { place: "deal", sign: "race", ...says, key: "deal", act, ...more };
};
