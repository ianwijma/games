/** Counting what somebody does in one life, and what stays of it. */
import { expect, test } from "vitest";
import { ENDS, endOf, KEPT, kills, lastsText, noStats, SAYS, totalOf } from "./lives";

test("an officer, an agent and a soldier count as people, and as what they are", () => {
  const { now } = noStats();
  for (const who of ["walker", "officer", "medic", "officer", "agent"]) kills(now, who);
  for (const who of ["soldier", "sharpshooter", "warmedic"]) kills(now, who);
  expect(now).toMatchObject({ people: 8, police: 2, fbi: 1, army: 3 });
});

test("a life that is over goes on top of the list, and the next one begins with nothing", () => {
  let stats = noStats();
  Object.assign(stats.now, { people: 3, bullets: 20, damage: 500, seconds: 61.4, heat: 2 });
  stats = endOf(stats, "police");
  expect(stats.now).toEqual(noStats().now);
  expect(stats.past).toMatchObject([{ how: "police", people: 3, seconds: 61, heat: 2 }]);
  Object.assign(stats.now, { people: 1, damage: 40 });
  // The life that goes on counts too.
  const all = { people: 4, police: 0, fbi: 0, army: 0, bullets: 20, damage: 540 };
  expect(totalOf(stats)).toEqual(all);
  stats = endOf(stats, "arrest");
  expect(stats.past.map((p) => p.how)).toEqual(["arrest", "police"]);
  expect(stats.lives).toBe(2);
  expect(totalOf(stats).damage).toBe(540);
});

test("only the last ones stay on the list, and the totals keep everything", () => {
  let stats = noStats();
  for (let k = 0; k < KEPT + 5; k++) {
    stats.now.people = 1;
    stats = endOf(stats, "fall");
  }
  expect(stats.past).toHaveLength(KEPT);
  expect(stats.lives).toBe(KEPT + 5);
  expect(totalOf(stats).people).toBe(KEPT + 5);
});

test("every way to go has words, and a time is short to read", () => {
  for (const how of ENDS) expect(SAYS[how].length).toBeGreaterThan(3);
  expect([8.7, 59, 60, 754, 3600, 3900].map(lastsText)).toEqual([
    ...["8 s", "59 s", "1 min", "12 min", "1 h", "1 h 5 min"],
  ]);
});
