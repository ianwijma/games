/**
 * Rain on the road, where people walk with an umbrella: a guest drives through a bend with the owner of the room beside them, and then
 * brakes as hard as they can. It clears up, and on the dry road the same car stops sooner.
 */
import { PLAIN, type Scene } from "../kit";
import { goes, quietRoad, takes } from "./moves";

/** Metres per second at which they begin to brake. */
const FAST = 16;

export const RAIN: Scene = {
  name: "road/rain",
  players: 2,
  // People, because the rain says who of them comes. No traffic: that would drive into it at another moment for every small change.
  world: { ...PLAIN, traffic: 0, weather: "rain" },
  from: quietRoad,
  play(on, { speedOf }) {
    const { x, y } = on.spot;
    const { walkers } = on.town.flow.people;
    on.sure(
      "somebody has an umbrella",
      walkers.some((w) => w.look.item === "umbrella"),
    );
    const car = takes(on, 1, on.car("merrow", x + 4, y));
    on.put(0, car.x, car.y + car.wide / 2 + 0.6);
    on.run(0.3);
    on.does(0, "Ride along in Merrow");
    on.run(0.2);

    /** Metres they still go from the moment that they brake. */
    const stops = () => {
      goes(car, x, y, 0, FAST);
      on.wish(1, { hand: true });
      on.until("the car stands still", 5, () => speedOf(car) < 0.5);
      on.wish(1);
      return car.x - x;
    };
    goes(car, x, y, 0, 12);
    on.wish(1, { gas: 1, turn: 0.7 });
    on.run(0.5);
    on.wish(1, { gas: 1, turn: -0.7 });
    on.run(0.5);
    const wet = stops();

    on.weather("clear");
    // Until both pages heard of it and had a picture of that sky.
    on.run(0.5);
    const dry = stops();
    on.sure(`${wet.toFixed(1)} metres in the rain, ${dry.toFixed(1)} on a dry road`, wet > dry + 1);
  },
};
