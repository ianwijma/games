/** Throw-away: 33 scenes of 10 seconds, only to measure how long the job on CI takes. */
import { EMPTY, PLAIN, type Scene } from "../kit";

const WORLDS = [undefined, undefined, { ...PLAIN, ...EMPTY }];
export const TRY: readonly Scene[] = Array.from({ length: 33 }, (_, k) => {
  const world = WORLDS[k % WORLDS.length];
  return {
    name: `road/try-${String(k + 1).padStart(2, "0")}`,
    players: 1 + (Math.floor(k / 3) % 3),
    ...(world ? { world } : {}),
    play(on) {
      const { x, y } = on.spot;
      const own = on.car("merrow", x + 6, y);
      const n = on.room.pages.length - 1;
      on.put(n, x + 6, y + own.wide / 2 + 0.6);
      on.run(0.5);
      on.does(n, `Steal ${own.vehicle.label}`);
      on.wish(n, { gas: 1, turn: k % 2 ? 1 : -1 });
      on.run(0.3 + k * 0.01);
      on.wish(n, { gas: 1 });
      on.run(5);
      on.wish(n, { hand: true });
      on.run(4.2 - k * 0.01);
    },
  };
});
