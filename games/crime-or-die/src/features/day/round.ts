/** What somebody can ask about the day: to end it or to begin the next one, and where. The rules: `room/run.ts`. */
import { GameError } from "@games/game";
import { homesOf } from "../../play/homes";
import { canForce } from "../../play/run";
import type { Acts } from "../../room/act";
import { tomorrow } from "../../room/cities";
import { pick, say } from "../../room/run";

export const DAY_ACTS = {
  ready: {
    parses: ({ on }) => (typeof on === "boolean" ? { on } : null),
    does(head, who, { on }, ctx) {
      const { run } = head;
      // At night they are ready by standing there, unless this city has no safehouse to stand in.
      const walks = run?.phase === "night" && ctx.world.isAtGo(who) !== null;
      if (!run || walks || tomorrow(head) || !say(run, who, on)) throw new GameError("Not now");
      ctx.emit({ k: "run", run });
    },
  },
  pick: {
    parses: ({ place }) => (typeof place === "number" ? { place } : null),
    does({ run }, who, { place }, ctx) {
      const homes = homesOf(ctx.world.city).length;
      if (!run || !pick(run, who, place, homes)) throw new GameError("Not now");
      ctx.emit({ k: "run", run });
    },
  },
  go: {
    owner: true,
    parses: () => ({}),
    does(head, _who, _action, ctx, side) {
      const { run } = head;
      if (!run || tomorrow(head) || !canForce(run, ctx.world.time)) throw new GameError("Not yet");
      side.forced = true;
    },
  },
} satisfies Partial<Acts>;
