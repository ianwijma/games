/**
 * Nitro, and everything that stops it: a guest has a car of the team with a tank in it, lets go of it, brakes, and has to wait. Then
 * they turn on the cheat that gives everything nitro, and what that car got of it wears off again.
 */
import { ifs, says } from "../ifs";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, quietRoad, takes } from "./moves";

/** One step of the game, and metres per second that no car gets to by itself. */
const [STEP, FAST] = [1 / 60, 60];

export const NITRO: Scene = {
  name: "road/nitro",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: quietRoad,
  play(on, { badgeOf, speedOf }) {
    const me = on.me(1);
    const { x, y } = on.spot;
    const nitro = () => me.nitro;
    const boosts = () => me.boosts();
    const [FULL, NONE] = [{ full: 1, burns: false, wait: 0 }, null];
    says(on, "on foot", [nitro(), boosts()], [NONE, false]);
    ifs(on, nitro, [["on foot with the cheat", me, { wild: true }, NONE]]);
    ifs(on, boosts, [["on foot with the cheat", me, { wild: true }, false]]);

    // A car of somebody else has no tank, and the page remembers that it asked for one.
    const plain = on.car("merrow", x + 6, y);
    on.run(0.3);
    takes(on, 1, plain);
    says(
      on,
      "a car that is not of the team",
      [nitro(), me.special(), boosts()],
      [NONE, null, false],
    );
    on.wish(1, { gas: 1, special: true });
    on.run(0.1);
    says(on, "the button does nothing in it", [plain.burst ?? false, nitro()], [false, NONE]);
    on.wish(1);
    on.sure("out of it again", me.leave());
    on.town.remove(plain);

    const thrumm = { name: "thrumm", colour: [9, 9, 9], stands: "out" } as const;
    const garage = { places: [null, { ...thrumm, tune: { nitro: 1, tyres: 0 } }, null], day: true };
    on.town.garage = garage;
    for (const { mirror } of on.room.pages) mirror.garage = garage;
    const own = on.car("thrumm", x + 6, y);
    own.from = badgeOf(1);
    on.run(0.3);
    const car = takes(on, 1, own, "Get in your");
    says(on, "a full tank", [nitro(), me.special()], [FULL, "Nitro"]);
    // None of these may let go of it, or the next one would find it empty.
    ifs(on, boosts, [
      ["a wreck", car, { damage: 100 }, false],
      ["on a flat tyre", car, { flat: true }, false],
      ["for who rides along", me.hero, { car: null, rides: car }, false],
    ]);

    // Over the street at an angle, so it goes both ways.
    const again = (v: number) => goes(car, x, y, 0.12, v);
    on.wish(1, { gas: 1, special: true });
    again(12);
    // A second is over in here, so there is a picture of it while it burns.
    on.run(1);
    says(on, "it burns", [nitro()?.burns, car.burst, nitro()?.wait], [true, true, 18]);
    on.wish(1, { gas: 1, brake: 1 });
    on.run(0.05);
    says(on, "the brake ends it", [nitro()?.burns, car.burst], [false, false]);
    on.wish(1, { gas: 1, special: true });
    on.run(0.1);
    says(
      on,
      "and there is none until it is full",
      [car.burst, me.special()],
      [false, "Nitro in 18"],
    );
    const { full } = nitro() ?? { full: 1 };
    on.sure("it says how full it is", full > 0 && full < 0.1);

    // With the cheat nobody has to wait.
    me.wild = true;
    says(on, "always full", [nitro()?.full, nitro()?.wait, me.special()], [1, 0, "Nitro"]);
    ifs(on, boosts, [
      ["a wreck with the cheat", car, { damage: 100 }, false],
      ["on a flat tyre with the cheat", car, { flat: true }, false],
    ]);
    says(on, "and it can always go", boosts(), true);
    /** Whether it burns after one step like this. It has to burn right before that. */
    const burns = (wish: object) => {
      on.wish(1, { gas: 1, special: true });
      again(12);
      // Two steps: in the first one it may still think that it goes backwards.
      on.run(STEP * 2);
      says(on, "it burns with the cheat", [car.burst, nitro()?.burns], [true, true]);
      on.wish(1, { gas: 1, special: true, ...wish });
      on.run(STEP);
      return [car.burst, nitro()?.burns];
    };
    says(on, "without the button", burns({ special: false }), [false, false]);
    says(on, "on the brake", burns({ brake: 1 }), [false, false]);
    says(on, "on the handbrake", burns({ hand: true }), [false, false]);
    // With a thumb behind them a car that stands still goes backwards, and nobody touches the brake.
    again(0);
    on.wish(1, { push: 1, toward: car.dir + Math.PI, special: true });
    on.run(STEP * 3);
    says(on, "backwards", [car.back, car.burst, nitro()?.burns], [true, false, false]);
    says(on, "and it still does", burns({}), [true, true]);

    // Much faster than it goes by itself, and then it wears off: a bit in every step.
    on.wish(1, { gas: 1 });
    again(FAST);
    // No street is that long, so it stays where it is.
    const stays = () => Object.assign(car, { x, y });
    on.run(0.4, stays);
    const less = FAST - speedOf(car);
    on.sure(`it wears off, ${less.toFixed(2)} so far`, less > 1.5 && less < 12);
    // A whole second, so there is a picture of it.
    on.run(1, stays);
    me.wild = false;
    says(on, "and without the cheat it is the tank again", nitro()?.full === 1, false);
    on.wish(1);
    again(0);
    on.run(0.3);
    on.sure("they get out", me.leave());
    says(on, "then there is none", nitro(), NONE);
    on.run(0.2);

    // The last thing they do in it: a wreck has none, also with the cheat.
    on.sure("back in", me.getIn());
    me.wild = true;
    says(on, "it burns once more", burns({}), [true, true]);
    car.damage = 100;
    on.run(STEP);
    says(on, "a wreck", [car.burst, nitro()?.burns], [false, false]);
    on.run(0.1);
  },
};
