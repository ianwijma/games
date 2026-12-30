/**
 * Boat races, that go through every list of the refactor first (part X0). In the first scene a guest asks for a race, the owner of
 * the room joins, and the guest sails against the boats of the game to the end. Then the owner gives up, and the day ends. The whole
 * game runs round it, because that says what a race pays and stops it at night. In the second one the guest is alone against the
 * clock, and then the next day begins.
 */
import type { City, Course, RaceSight } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { Round } from "../round";
import { boatAt, CALM, far, jumps, own, picks, takes } from "./hands";

/** How far outside of a buoy they pass it. */
const BESIDE = 9;

/** The lap of this city. The room has the same one. */
function lapOf(city: City, { courseOf, withQuays }: Door): Course {
  const course = courseOf(withQuays(city));
  if (!course) throw new Error("No race harbour in this city");
  return course;
}
/** A spot in the ring where they wait: so many metres ahead, and to the side. */
const inRing = ({ start, dx, dy }: Course, a: number, b: number) => ({
  x: start.x + dx * a - dy * b,
  y: start.y + dy * a + dx * b,
});
/** Metres past one of the marks, so far on the outside of it, and which way the lap goes there. */
function past({ marks, turn }: Course, n: number, metres: number, beside = BESIDE) {
  const m = marks[n];
  if (!m) throw new Error(`There is no mark ${n}`);
  const [ax, ay] = [-m.uy * turn, m.ux * turn];
  // The line has no buoy: they go through the middle of it.
  const off = m.outside < 100 ? 0 : beside;
  return {
    ...{ x: m.x + m.ux * off + ax * metres, y: m.y + m.uy * off + ay * metres },
    dir: Math.atan2(ay, ax),
  };
}
const seenBy = (on: Stage, { raceOf }: Door, n: number): Partial<RaceSight> =>
  raceOf(on.me(n)) ?? {};
/** Player 1 goes round the rest of the lap in big steps, from this mark on, and over the line. */
function rounds(on: Stage, door: Door, course: Course, from: number) {
  const seen = () => seenBy(on, door, 1);
  for (let n = from; n < course.marks.length; n++) {
    const spot = past(course, n, 3);
    jumps(on, 1, spot, spot.dir, 12);
    on.until(`past mark ${n}`, 0.6, () => seen().next !== n || !!seen().end);
  }
  on.sure("the guest is there", !!seen().end);
}

/** What the second day asks of two players, and how many seconds the first one took. */
const [QUOTA, TOOK] = [7500, 20] as const;
/**
 * The team waits for the second day, as a first one leaves everything behind on which the guest brought in what it asked for. What a
 * race pays follows from the quota, and on the first day that is as much as without any days.
 */
function afterOneDay(on: Stage, { run, seats }: Round) {
  const { quota } = run;
  const none = { lost: 0, downs: 0, crashes: 0, arrests: 0, jump: 0, combo: 0, hits: 0 };
  const rows = seats.map((id, n) => {
    const much = n === 1 ? quota : 0;
    const tally = { earned: much, banked: much, haul: much, ...none };
    // Everybody keeps theirs until the day begins, and the seconds of their life for as long as it lasts.
    const guest = on.guest(n);
    guest.tally = { ...tally };
    guest.stats.now.seconds += TOOK;
    return { id, name: `Player ${id}`, ...tally };
  });
  run.report = { day: 1, quota, banked: quota, line: [quota], heats: [0], rows };
  run.sums = rows.map((row) => ({ ...row }));
  [run.day, run.quota, run.total, run.wallet] = [2, QUOTA, quota, quota];
}
/** The day begins, the guest brings in the quota at once, and they go out. That starts the clock of the day. */
function begins(on: Stage, round: Round) {
  const { run } = round;
  round.begins(0);
  on.sure("the quota that they saw during the vote", run.quota === QUOTA);
  on.guest(1).earned(run.quota);
  // The pig in the safehouse.
  round.goes(1, 18, 2.6);
  on.until("the guest has the cash", 1, () => on.me(1).score >= run.quota);
  on.does(1, `Bank $${run.quota.toLocaleString("en")}`);
  // Who was not in there for a second did not go out.
  on.run(0.9);
  on.sure("the quota", run.banked >= run.quota && run.until === 0);
  for (const n of [0, 1]) round.goesOut(n);
}

export const RACE: Scene = {
  name: "water/race",
  players: 2,
  world: CALM,
  from: (city, door) => inRing(lapOf(city, door), 0, -3),
  play(on, door) {
    const course = lapOf(on.city, door);
    const dir = Math.atan2(course.dy, course.dx);
    const seen = (n: number) => seenBy(on, door, n);
    // The game itself runs the city: it says what a race pays, and at the end of the day no race goes on.
    const round = new Round(on, door, "quota");
    const { run } = round;
    afterOneDay(on, round);
    begins(on, round);
    // One that sails a single lap: fast ones have two.
    const boats = [-4, 4].map((b) => boatAt(on, "aquaholic", inRing(course, 0, b), dir));
    // The boats of the game have to go round this one.
    boatAt(on, "bobber", inRing(course, 32, 3), dir + 1);
    for (const [n, boat] of boats.entries()) takes(on, n, boat);
    on.sure("the clock of the day runs", run.until > 0);
    on.does(1, "Race around the buoys");
    on.run(0.3);
    on.sure("the owner is asked to join", seen(0).phase === "asks" && seen(0).mine === false);
    on.does(0, "Join the race");
    on.run(0.3);
    on.sure("it counts down", seen(0).phase === "counts" && seen(1).phase === "counts");
    on.sure("three boats of the game come along", seen(1).of === 5);
    // Nobody is off before the others.
    on.wish(1, { gas: 1 });
    on.until("the start", 4, () => seen(1).phase === "on");
    on.sure("they waited for the start", far(own(on, 1), inRing(course, 0, 4)) < 4);
    // The host tells the time 15 times a second. In between the page counts on by itself, in every picture.
    for (let k = 0; k < 6; k++) {
      const before = seen(1).time ?? 0;
      on.run(1 / 60);
      on.sure("the clock of the race runs on", (seen(1).time ?? 0) > before);
    }
    on.run(1.2);
    // What lies between is only water. Who cuts a buoy by more than fourteen metres is not past it.
    const cuts = past(course, 0, -3, -18);
    jumps(on, 1, cuts, cuts.dir, 14);
    on.wish(1, { push: 1, toward: cuts.dir });
    on.run(0.6);
    on.sure("a buoy that they cut does not count", seen(1).next === 0);
    // On the outside of it they sail past by themselves.
    const first = past(course, 0, -12);
    jumps(on, 1, first, first.dir, 14);
    on.until("past the first buoy", 3, () => seen(1).next === 1);
    rounds(on, door, course, 1);
    on.wish(1);
    on.sure("the guest won", seen(1).end?.place === 1);
    // Nine percent of the quota, in whole tens.
    const pay = Math.round((run.quota * 0.09) / 10) * 10;
    on.sure("and was paid by the quota", seen(1).end?.pay === pay && on.guest(1).money === pay);
    // The owner still sails, so the race goes on, but not the clock of who is there.
    const { time } = seen(1);
    for (let k = 0; k < 6; k++) {
      on.run(1 / 60);
      on.sure("their clock stands still", seen(1).phase === "on" && seen(1).time === time);
    }
    on.does(0, "Give up the race");
    on.until("the end", 1, () => seen(1).phase === "over");
    on.sure("the owner is out of it", door.raceOf(on.me(0)) === null);
    // They have what the day asks for, and do not want to wait for the evening. At night no race and no boat of one is left.
    const rivals = on.town.loose.filter((c) => seen(1).foes?.includes(c.id));
    on.sure("three boats of the game still sail", rivals.length === 3);
    for (const n of [0, 1]) round.asks(n, { type: "ready", on: true });
    on.until("the night", 1, () => run.phase === "night");
    on.run(0.2);
    on.sure("nobody is in a race", door.raceOf(on.me(1)) === null);
    on.sure("and its boats are gone", !on.town.loose.some((c) => rivals.includes(c)));
  },
};

export const CLOCK: Scene = {
  name: "water/clock",
  players: 2,
  world: CALM,
  from: (city, door) => inRing(lapOf(city, door), 0, -3),
  play(on, door) {
    const course = lapOf(on.city, door);
    const dir = Math.atan2(course.dy, course.dx);
    takes(on, 1, boatAt(on, "tunnel-vision", inRing(course, 0, 0), dir));
    picks(on, door, 1, "Race around the buoys", "Against the clock");
    const seen = () => seenBy(on, door, 1);
    on.wish(1, { push: 1, toward: dir });
    on.until("the start", 5, () => seen().phase === "on");
    on.sure("nobody else is in it", seen().kind === "clock" && seen().of === 1);
    on.run(1);
    rounds(on, door, course, 0);
    on.until("the end", 1, () => seen().phase === "over");
    on.sure("a record worth gold", seen().end?.medal === "gold" && seen().end?.record === true);
    on.wish(1);
    // The next day has a town of its own. Only the best time goes along.
    on.room.dawn();
    on.run(0.5);
    on.sure("no race is left", door.raceOf(on.me(1)) === null);
  },
};
