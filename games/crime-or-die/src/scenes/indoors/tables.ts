/**
 * An evening at every table and machine that no other scene plays. In a casino both bet on the same ball. Then one of them bets at baccarat,
 * opens a dome and bets on a race, and the other one swings the wheel, gets two cards at poker, and goes to an arcade for three games of
 * points. They get up halfway everywhere, so each table has to say what theirs is worth.
 */
import type { City, GameName, TableView, Unit } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { first, QUIET, shopsOf, stands, throwsSecret } from "./ways";

type Of<G extends GameName> = Extract<TableView, { game: G }>;

const has = (door: Door, unit: Unit, ...games: readonly GameName[]) => {
  const there = new Set(door.placesOf(door.roomOf(unit)).map((p) => p.game));
  return games.every((game) => there.has(game));
};
const casinoIn = (city: City, door: Door) =>
  first("casino", shopsOf(city, door), (u) => {
    return (door.levelOf(u) ?? 0) >= 2;
  });
const arcadeIn = (city: City, door: Door) =>
  first("arcade", shopsOf(city, door), (u) => {
    return door.levelOf(u) === null && has(door, u, "brakes", "bonk", "cans");
  });

type Seat = readonly [n: number, hall: Unit, game: GameName, stool?: number];
/** All of them get up, walk to another game and sit down there, at the same moment. */
function sit(on: Stage, door: Door, ...seats: readonly Seat[]) {
  const labels = seats.map(([n, hall, game, stool = 0]) => {
    on.me(n).getUpFromTable();
    const place = first(game, door.placesOf(door.roomOf(hall)), (p) => p.game === game);
    const at = first("stool", place.stools.slice(stool));
    stands(on, door, n, hall, { a: at.a - at.da * 0.4, b: at.b - at.db * 0.4 });
    return `Play: ${place.label.toLowerCase()}`;
  });
  on.run(0.3);
  for (const [k, [n]] of seats.entries()) on.does(n, labels[k] as string);
  on.run(0.4);
}

export const TABLES: Scene = {
  name: "indoors/tables",
  players: 2,
  world: QUIET,
  from: (city, door) => door.outside(casinoIn(city, door), 2.5),
  play(on, door) {
    const { FIELD, GO } = door.board;
    const [casino, arcade] = [casinoIn(on.city, door), arcadeIn(on.city, door)];
    const bets = (n: number, what: number, much: number) =>
      on.sure(`${what} for ${much}`, on.me(n).bet(what, much));
    throwsSecret(on, door);
    on.run(0.4);

    sit(on, door, [0, casino, "roulette", 0], [1, casino, "roulette", 1]);
    const board = (n: number) => door.tableOf<Of<"roulette">>(on.me(n));
    for (const n of [0, 1]) bets(n, FIELD + door.NUMBERS + n, board(n).chips[0] ?? 0);
    on.run(0.2);
    for (const n of [0, 1]) bets(n, GO, 0);
    on.until("a ball that rolls", 1, () => board(1).phase === "shows" && !!board(0).roll);
    on.sure("the same ball", board(0).result[0] === board(1).result[0]);

    // Whoever gets up now has at once what it brings.
    sit(on, door, [0, casino, "baccarat"], [1, casino, "moneywheel"]);
    const cards = () => door.tableOf<Of<"baccarat">>(on.me(0));
    const wheel = () => door.tableOf<Of<"moneywheel">>(on.me(1));
    on.sure("a casino has the squeeze", cards().way === "squeeze" && wheel().way === "stay");
    bets(0, FIELD, cards().chips[0] ?? 0);
    bets(1, FIELD, wheel().chips[0] ?? 0);
    on.run(0.2);
    bets(0, GO, 0);
    on.me(1).throwDice(wheel().n + 1, door.wheel.handOf(1.2, wheel().hangs));
    on.until("a card that bends", 1, () => cards().phase === "bend");
    on.until("a wheel that turns", 1, () => wheel().phase === "turns");

    sit(on, door, [0, casino, "dice"], [1, casino, "poker"]);
    const dome = () => door.tableOf<Of<"dice">>(on.me(0));
    const hand = () => door.tableOf<Of<"poker">>(on.me(1));
    const { timed, SHAKE, LIFT } = door.dome;
    bets(0, timed(SHAKE, dome()), 0);
    bets(1, door.poker.IN, hand().first);
    on.until("time to bet, and two cards", 1, () => {
      return dome().phase === "bet" && !["rest", "show"].includes(hand().cards.phase);
    });
    bets(0, FIELD, dome().chips[0] ?? 0);
    bets(1, door.poker.STAY, hand().first);
    on.run(0.2);
    bets(0, timed(LIFT, dome()), 0);
    on.until("the first die", 1, () => dome().opened.length === 1);

    // An arcade in another street: their page has to see it from outside first.
    on.me(1).getUpFromTable();
    on.me(1).inside = null;
    const street = door.outside(arcade, 2.5);
    on.put(1, street.x, street.y);
    sit(on, door, [0, casino, "race"]);
    const race = () => door.tableOf<Of<"race">>(on.me(0));
    const points = () => door.tableOf<Of<"brakes" | "bonk" | "cans">>(on.me(1));
    const { says, taps, CHIP, GO: RUN, TAKE } = door.crooks;
    const { PLAY, endsWith } = door.score;
    /** They play it for a moment, and it is over with so many points. */
    const plays = (many: number) => {
      bets(1, PLAY, points().price);
      on.until("a play", 1, () => points().phase === "on");
      for (const what of endsWith(many)) bets(1, what, 0);
      on.until("a score", 1, () => points().phase === "idle");
      on.sure("points", (points().score ?? 0) > 0);
    };
    bets(0, says(CHIP + 1), race().chips[0] ?? 0);
    on.run(0.2);
    bets(0, says(RUN), 0);
    sit(on, door, [1, arcade, "brakes"]);
    plays(40);
    const { money } = on.guest(0);
    on.until("crooks that run", 2, () => race().phase === "race" && (race().since ?? 0) > 0);
    bets(0, taps(0, TAKE), 0);
    on.until("what the ticket was worth", 1, () => on.guest(0).money > money);
    sit(on, door, [1, arcade, "bonk"]);
    plays(4000);
    sit(on, door, [1, arcade, "cans"]);
    plays(900);
    for (const n of [0, 1]) on.me(n).getUpFromTable();
    on.run(0.2);
  },
};
