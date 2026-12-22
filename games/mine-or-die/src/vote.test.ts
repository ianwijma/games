/** The vote to end the day early (1B feedback item 9): counting, reset, completion, refusals. */
import { describe, expect, it } from "vitest";
import { TICKS_PER_MINUTE } from "./day";
import { game } from "./game";
import { parseAction } from "./parse";
import { applyEventTo, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import type { Event } from "./types";

const vote = (rig: Rig, seat: number, on = true): Event[] =>
  rig.act(seat, { type: "voteEndDay", on });

/** A round of `n` seats whose earnings already meet the quota. */
const metRig = (n: number): Rig => {
  const rig = createRig(n, { config: { dayMinutes: 10 } });
  rig.state.earned = rig.state.quota;
  return rig;
};

const messageOf = (fn: () => void): string => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};

describe("voteEndDay: counting", () => {
  it("keeps the voters sorted, counts them in the snapshot and tells everyone", () => {
    const rig = metRig(3);
    expect(rig.state.votes).toEqual([]);
    vote(rig, 2);
    const events = vote(rig, 0);
    expect(rig.state.votes).toEqual(["p0", "p2"]);
    expect(events).toEqual([{ t: "votes", votes: ["p0", "p2"] }]);
    expect(snapshotOf(rig.head).votes).toBe(2);
  });

  it("a second vote of the same player changes nothing and says nothing", () => {
    const rig = metRig(3);
    vote(rig, 1);
    expect(vote(rig, 1)).toEqual([]);
    expect(rig.state.votes).toEqual(["p1"]);
  });

  it("on: false takes the vote back", () => {
    const rig = metRig(3);
    vote(rig, 1);
    const events = vote(rig, 1, false);
    expect(rig.state.votes).toEqual([]);
    expect(events).toEqual([{ t: "votes", votes: [] }]);
    expect(vote(rig, 1, false)).toEqual([]); // nothing to take back
  });

  it("a guest's copy follows the votes event and keeps its own vote", () => {
    const host = metRig(3);
    const guest = JSON.parse(JSON.stringify(host.head)) as typeof host.head;
    for (const e of vote(host, 1)) applyEventTo(guest, e);
    expect(guest.votes).toEqual(["p1"]);
    for (const e of vote(host, 1, false)) applyEventTo(guest, e);
    expect(guest.votes).toEqual([]);
  });

  it("validates the action", () => {
    expect(parseAction({ type: "voteEndDay", on: true })).toEqual({ type: "voteEndDay", on: true });
    expect(parseAction({ type: "voteEndDay", on: false })).toEqual({
      type: "voteEndDay",
      on: false,
    });
    expect(() => parseAction({ type: "voteEndDay" })).toThrow();
    expect(() => parseAction({ type: "voteEndDay", on: 1 })).toThrow();
  });
});

describe("voteEndDay: refusals", () => {
  it("is refused before today's earnings meet the quota", () => {
    const rig = createRig(2, { config: { dayMinutes: 10 } });
    rig.state.earned = rig.state.quota - 1;
    expect(messageOf(() => vote(rig, 0))).toBe("Meet the quota first.");
    expect(rig.state.votes).toEqual([]);
    rig.state.earned = rig.state.quota;
    vote(rig, 0);
    expect(rig.state.votes).toEqual(["p0"]);
  });

  it("taking a vote back needs no quota check once it was cast", () => {
    const rig = metRig(2);
    vote(rig, 0);
    rig.state.earned = 0; // cannot happen in play, but a withdrawal is never refused for it
    expect(() => vote(rig, 0, false)).not.toThrow();
    expect(rig.state.votes).toEqual([]);
  });

  it("is refused outside phase day", () => {
    for (const phase of ["shift", "over"] as const) {
      const rig = metRig(2);
      rig.state.phase = phase;
      expect(messageOf(() => vote(rig, 0))).toBe("The day is over.");
      expect(rig.state.votes).toEqual([]);
    }
  });

  it("is refused for a seat that is not in the round", () => {
    const rig = metRig(2);
    expect(() =>
      game.action(
        rig.head,
        rig.scratch,
        "stranger",
        { type: "voteEndDay", on: true },
        {
          tick: 1,
          random: { next: () => 0, int: () => 0, pick: (i) => i[0] as never, shuffle: (i) => i },
          seats: rig.ids,
          emit: () => {},
          owner: rig.owner,
          keep: () => {},
          world: rig.world,
          timing: null,
        },
      ),
    ).toThrow();
  });
});

describe("voteEndDay: ending the day", () => {
  it("ends the day through the normal path once every seated player has voted", () => {
    const rig = metRig(3);
    vote(rig, 0);
    vote(rig, 1);
    rig.run(5);
    expect(rig.state.phase).toBe("day");
    vote(rig, 2);
    const events = rig.step();
    expect(rig.state.phase).toBe("shift");
    expect(events.filter((e) => e.t === "day")).toEqual([
      expect.objectContaining({ t: "day", phase: "shift", day: 1, started: false }),
    ]);
  });

  it("a single player ends the day alone", () => {
    const rig = metRig(1);
    vote(rig, 0);
    rig.step();
    expect(rig.state.phase).toBe("shift");
  });

  it("the partial minute is folded into the samples first", () => {
    const rig = metRig(2);
    rig.run(TICKS_PER_MINUTE + 100);
    expect(rig.state.samples.minute).toBe(1);
    vote(rig, 0);
    vote(rig, 1);
    rig.step();
    expect(rig.state.samples.minute).toBe(2);
    expect(rig.state.samples.money).toHaveLength(2);
    expect(rig.events.some((e) => (e.t as string) === "samples")).toBe(false); // no samples event (2C)
  });

  it("a player who leaves completes the vote of the others", () => {
    const rig = metRig(3);
    vote(rig, 0);
    vote(rig, 1);
    rig.run(3);
    expect(rig.state.phase).toBe("day");
    rig.connected[2] = false;
    rig.step();
    expect(rig.state.phase).toBe("shift");
  });

  it("the snapshot's voters is the players present: a leaver lowers it, a return raises it", () => {
    const rig = metRig(3);
    expect(snapshotOf(rig.head).voters).toBe(3);
    rig.step();
    expect(snapshotOf(rig.head).voters).toBe(3);
    rig.connected[2] = false;
    rig.step();
    expect(snapshotOf(rig.head).voters).toBe(2);
    vote(rig, 0);
    expect(snapshotOf(rig.head)).toMatchObject({ votes: 1, voters: 2 });
    rig.connected[2] = true;
    rig.step();
    expect(snapshotOf(rig.head)).toMatchObject({ votes: 1, voters: 3 });
  });

  it("a leaver is out of N too: 1 of 3 votes, one leaves, the last present vote makes 2/2 and ends", () => {
    const rig = metRig(3);
    vote(rig, 0);
    rig.connected[2] = false;
    rig.step();
    expect(snapshotOf(rig.head)).toMatchObject({ votes: 1, voters: 2 });
    expect(rig.state.phase).toBe("day");
    vote(rig, 1);
    rig.step();
    expect(rig.state.phase).toBe("shift");
  });

  it("a player who leaves loses their vote, and coming back does not restore it", () => {
    const rig = metRig(3);
    vote(rig, 2);
    rig.connected[2] = false;
    const events = rig.step();
    expect(rig.state.votes).toEqual([]);
    expect(events).toContainEqual({ t: "votes", votes: [] });
    rig.connected[2] = true;
    rig.step();
    expect(rig.state.votes).toEqual([]);
  });

  it("a player who joins mid-day has not voted: the others do not end the day", () => {
    const rig = metRig(3);
    rig.connected[2] = false;
    rig.step();
    vote(rig, 0);
    rig.connected[2] = true; // joins
    rig.step();
    vote(rig, 1);
    rig.run(5);
    expect(rig.state.phase).toBe("day");
    vote(rig, 2);
    rig.step();
    expect(rig.state.phase).toBe("shift");
  });

  it("nobody seated: nothing ends", () => {
    const rig = metRig(2);
    vote(rig, 0);
    rig.connected[0] = false;
    rig.connected[1] = false;
    rig.run(3);
    expect(rig.state.phase).toBe("day");
  });

  it("takes the vote back before the last one: the day goes on", () => {
    const rig = metRig(2);
    vote(rig, 0);
    vote(rig, 0, false);
    vote(rig, 1);
    rig.run(5);
    expect(rig.state.phase).toBe("day");
  });
});

describe("voteEndDay: reset", () => {
  it("the next day starts with no votes, on the host and in a guest's copy", () => {
    const rig = metRig(2);
    vote(rig, 0);
    vote(rig, 1);
    rig.step();
    expect(rig.state.phase).toBe("shift");
    const guest = JSON.parse(JSON.stringify(rig.head)) as typeof rig.head;
    guest.votes = ["p0", "p1"];
    const events = rig.act(0, { type: "continueDay" });
    expect(rig.state.votes).toEqual([]);
    expect(rig.state.phase).toBe("day");
    for (const e of events) applyEventTo(guest, e);
    expect(guest.votes).toEqual([]);
    expect(snapshotOf(rig.head).votes).toBe(0);
  });
});
