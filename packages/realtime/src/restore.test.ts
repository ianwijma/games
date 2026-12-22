/**
 * 2B same-room recovery (d118): the owner's page reloads and restores its world from the save
 * instead of the relay's checkpoint. The load is a promise the test settles by hand. Each test is
 * one interleaving of the spec's list ("Same-room recovery"), against a real hub on a fake clock.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { RealtimeCapture, RestoreOutcome } from "./client";
import {
  failRejoin,
  makeLoad,
  makeTable,
  type Page,
  recordCommits,
  recordDown,
  refuseSeats,
  rejoinModes,
  type SaveTable,
  takeEnvelope,
  WAIT_MS,
} from "./savegame.fixture";

afterEach(() => {
  refuseSeats.clear();
  failRejoin.on = false;
  rejoinModes.length = 0;
});

const snap = (t: SaveTable, i: number) => t.sessions[i]?.getSnapshot();
const inputOn = (t: SaveTable, i: number) => snap(t, i)?.view?.inputEnabled === true;
const host = (t: SaveTable) => t.hostGame() as NonNullable<ReturnType<SaveTable["hostGame"]>>;
const saved = (t: SaveTable) => t.savedGame() as NonNullable<ReturnType<SaveTable["savedGame"]>>;
const idOf = (t: SaveTable, i: number) => snap(t, i)?.me as string;
/** Lets promise callbacks run without moving the fake clock (a commit stays "in flight"). */
const microtasks = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

/**
 * A 3-player round of 60 ticks and a save of it, then 30 more ticks, so the relay's checkpoint is
 * ahead of the save. The owner's page reloads (it is made with `restore`) and is holding.
 */
async function reloaded(
  options: { players?: number; before?: (t: SaveTable) => Promise<void> } = {},
) {
  const page: Page = { current: {} };
  const t = await makeTable(page, options.players ?? 3);
  await t.start();
  await t.ticks(60);
  const { cap, env } = await takeEnvelope(t);
  await options.before?.(t);
  await t.ticks(30);
  const load = makeLoad();
  page.current = { restore: load.restore };
  const commits = recordCommits(t);
  const down1 = recordDown(t, 1);
  const checkpoint = saved(t);
  // The newest snapshot tick guest 1 shows before the reload.
  const guestTick = t.sessions[1]?.attach().frame().latest?.tick as number;
  await t.reload(0);
  await t.settle();
  return { t, page, cap, env, load, commits, down1, checkpoint, guestTick };
}
const save = (env: unknown) => ({ status: "save" as const, envelope: env });

describe("same-room recovery: the owner's page reloads", () => {
  it("reload mid-day restores and resumes: guests keep their seats, no tap, the world is the save's", async () => {
    const { t, cap, env, load, checkpoint } = await reloaded();
    expect(t.hostIndex()).toBe(0);
    expect(t.hostGame()).toBeNull(); // holding: no run from the checkpoint
    expect(checkpoint.tick).toBeGreaterThan(cap.tick + 20);
    for (const i of [1, 2]) expect(inputOn(t, i)).toBe(false);

    load.settle(save(env));
    await t.advance(400);
    expect(load.calls).toBe(1);
    expect(rejoinModes).toEqual(["recover"]);
    // The run started from `R`: the draws are the save's, then new ones.
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
    expect(host(t).tick).toBeLessThan(checkpoint.tick);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    for (const i of [1, 2]) {
      expect(snap(t, i)?.view?.seat).not.toBeNull();
      expect(inputOn(t, i)).toBe(true);
    }
    expect(t.game(1)?.tick).toBeLessThan(checkpoint.tick); // guests went back to the save too
    await t.ticks(30);
    expect(host(t).tick).toBeGreaterThan(cap.tick + 20);
  });

  it("a guest's slip stays up from the owner's wait until the restore's full game arrives", async () => {
    const { t, env, load } = await reloaded();
    const slip = (i: number) => {
      const s = snap(t, i);
      return (
        s?.fixedOwner?.deadline != null || s?.fixedOwner?.loading === true || s?.view?.ownerLoading
      );
    };
    expect(slip(1)).toBeTruthy();
    // The relay's "owner is back" reaches guest 1, but the restore's full game is lost on the way:
    // the guest asks again about a second later.
    t.delay(1, "down", 300);
    load.settle(save(env));
    await t.advance(100);
    const lost = t.loseQueued((m) => (m.data as { k?: string } | null)?.k === "f");
    expect(lost).toBe(true);
    // Every step until the board plays again: a slip is up, or the board is already live.
    const gaps: number[] = [];
    let sawGap = false;
    for (let ms = 0; ms < 3_000; ms += 5) {
      await t.advance(5);
      if (snap(t, 1)?.view?.ownerLoading) sawGap = true;
      if (!slip(1) && !inputOn(t, 1) && snap(t, 1)?.view?.overlay === null) gaps.push(ms);
    }
    expect(sawGap).toBe(true);
    expect(gaps).toEqual([]);
    expect(inputOn(t, 1)).toBe(true);
    expect(snap(t, 1)?.view?.ownerLoading).toBeUndefined();
  });

  it("holding commit is not a playable head: no mark until R, which is marked ready", async () => {
    const { t, cap, env, load, commits } = await reloaded();
    const epoch = t.epoch();
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true }); // ownerBack at once
    expect(snap(t, 1)?.fixedOwner).toMatchObject({ deadline: null, loading: true });
    await t.advance(5_000);
    expect(commits.list.length).toBeGreaterThanOrEqual(2); // the takeover and the heartbeat
    expect(commits.list.every((c) => c.owner === undefined)).toBe(true);
    expect(commits.list.every((c) => (c.tick as number) > cap.tick + 20)).toBe(true); // checkpoint, unchanged
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(t.epoch()).toBe(epoch);

    load.settle(save(env));
    await t.advance(300);
    expect(commits.marks("ready")).toHaveLength(1);
    expect(commits.marks("ready")[0]?.tick).toBe(cap.tick);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
  });

  it("slow load keeps the host role: 60 s of holding commits, no removal, no countdown, no run, nothing to guests", async () => {
    const { t, env, load, commits, down1 } = await reloaded();
    const epoch = t.epoch();
    expect(60_000).toBeGreaterThan(WAIT_MS); // longer than the owner wait
    const fromHere = commits.list.length;
    await t.advance(60_000);
    expect(t.epoch()).toBe(epoch);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(t.hostGame()).toBeNull();
    const beats = commits.list.slice(fromHere);
    expect(beats.length).toBeGreaterThanOrEqual(25);
    expect(beats.length).toBeLessThanOrEqual(35); // about one every 2 s, never two for one beat
    expect(beats.every((c) => c.owner === undefined)).toBe(true);
    expect(down1.count("f") + down1.count("s") + down1.count("b")).toBe(0);
    expect(snap(t, 0)?.closed).toBeNull();

    load.settle(save(env));
    await t.advance(400);
    expect(host(t).tick).toBeGreaterThan(0);
    expect(down1.restoreFulls()).toBe(1);
  });

  it("a slow link (1.2 s each way): holding for 20 s, the watchdog never removes the owner", async () => {
    const { t, commits } = await reloaded({
      before: async (table) => {
        table.delay(0, "up", 1_200);
        table.delay(0, "down", 1_200);
      },
    });
    const epoch = t.epoch();
    const fromHere = commits.list.length;
    await t.advance(20_000);
    expect(t.epoch()).toBe(epoch);
    expect(t.hostIndex()).toBe(0);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(snap(t, 0)?.closed).toBeNull();
    // On schedule from the send: one beat about every 2 s, not one per 2 s plus the round trip.
    expect(commits.list.length - fromHere).toBeGreaterThanOrEqual(9);
  });

  it("hidden while holding: the next commit carries away, a fresh countdown runs; visible again sends ownerBack and the load installs once", async () => {
    const { t, cap, env, load, commits, down1 } = await reloaded();
    await t.setVisible(0, false);
    expect(commits.marks("away")).toHaveLength(1);
    expect(t.ownerState()?.deadline).toBe(t.clock.now() + WAIT_MS);
    await t.advance(3_000);
    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(t.hostGame()).toBeNull(); // visible again: no run from the checkpoint
    await t.advance(3_000);
    expect(t.hostGame()).toBeNull();

    load.settle(save(env));
    await t.advance(400);
    expect(commits.marks("ready")).toHaveLength(1);
    expect(down1.restoreFulls()).toBe(1);
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
  });

  it("hidden at install: R is marked away, a fresh countdown runs, play goes on when visible", async () => {
    const { t, cap, env, load, commits } = await reloaded();
    await t.setVisible(0, false);
    load.settle(save(env));
    await t.advance(400);
    const r = commits.list.filter((c) => c.tick === cap.tick);
    expect(r.at(-1)?.owner).toBe("away");
    expect(t.hostGame()).toBeNull(); // installed, but no run while hidden
    expect(t.ownerState()?.deadline).not.toBeNull();
    expect(commits.marks("ready")).toHaveLength(0);

    await t.setVisible(0, true);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    await t.advance(10); // the worker's load is a message away
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick); // started from R, not the checkpoint
    await t.advance(600);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(commits.marks("ready")).toHaveLength(1);
    expect(t.game(1)?.tick).toBeLessThan(saved(t).tick + 1);
  });

  it("install throws: the load error shows, holding commits go on, Retry installs once", async () => {
    const { t, env, load, commits, down1 } = await reloaded();
    failRejoin.on = true;
    load.settle(save(env));
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(t.hostGame()).toBeNull();
    expect(commits.marks("ready")).toHaveLength(0);
    await t.advance(5_000);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true }); // guests stay in Loading
    expect(commits.list.length).toBeGreaterThanOrEqual(3);
    expect(down1.restoreFulls()).toBe(0);

    failRejoin.on = false;
    t.sessions[0]?.retryLoad();
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBeUndefined();
    expect(commits.marks("ready")).toHaveLength(1);
    expect(down1.restoreFulls()).toBe(1);
    expect(load.calls).toBe(1);
  });

  it("install throws, then Leave: the room closes with owner-left and nothing was written", async () => {
    const captures: RealtimeCapture[] = [];
    const { t, env, load, page } = await reloaded();
    page.current = { onCapture: (c) => captures.push(c) };
    failRejoin.on = true;
    load.settle(save(env));
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-left" });
    expect(captures).toHaveLength(0);
  });

  it("guest input during holding is dropped; after install the guest's action is applied once", async () => {
    const { t, env, load, down1 } = await reloaded();
    const pending = t.sessions[1]?.attach().act({ type: "add", v: 4 });
    let answered = false;
    pending?.then(() => {
      answered = true;
    });
    t.sendRaw(1, "host", { k: "rf", r: saved(t).round, b: 0 });
    t.sendRaw(1, "host", {
      k: "a",
      r: saved(t).round,
      e: t.epoch(),
      n: 1,
      a: { type: "add", v: 4 },
    });
    await t.advance(2_000);
    expect(answered).toBe(false);
    expect(t.hostGame()).toBeNull();
    expect(down1.count("f") + down1.count("s") + down1.count("b")).toBe(0);

    load.settle(save(env));
    await t.advance(2_000);
    expect(await pending).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(4);
    expect(down1.restoreFulls()).toBe(1);
  });

  it("the owner's queued actions are cancelled at install", async () => {
    const { t, env, load } = await reloaded();
    const own = t.sessions[0]?.attach().act({ type: "add", v: 9 });
    await t.advance(500);
    load.settle(save(env));
    await t.advance(500);
    expect(await own).toEqual({ outcome: "cancelled" });
    expect(host(t).game.total).toBe(0);
  });

  it("second disconnect during load: R is installed once under the new term, the load ran once", async () => {
    const { t, cap, env, load, commits, down1 } = await reloaded();
    const epoch = t.epoch() as number;
    await t.disconnect(0);
    await t.reconnect(0);
    expect(t.epoch()).toBeGreaterThan(epoch);
    expect(t.hostGame()).toBeNull(); // holding again under the new term
    load.settle(save(env));
    await t.advance(400);
    expect(load.calls).toBe(1);
    expect(commits.list.filter((c) => c.tick === cap.tick && c.owner === "ready")).toHaveLength(1);
    expect(down1.restoreFulls()).toBe(1);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
  });

  it("deadline passes during load: the room closes at the countdown, nothing is installed", async () => {
    const { t, env, load, commits } = await reloaded();
    await t.disconnect(0);
    await t.advance(WAIT_MS + 1_000);
    expect(t.snapshot().rooms).toHaveLength(0);
    expect(snap(t, 1)?.closed).toMatchObject({ why: "owner-gone" });
    const sent = commits.list.length;
    load.settle(save(env));
    await t.advance(500);
    expect(commits.list.length).toBe(sent);
    expect(t.hostGame()).toBeNull();
  });

  it("relay restart with the state file during holding: the owner comes back and installs from the kept load", async () => {
    const { t, cap, env, load, commits } = await reloaded();
    await t.restart();
    expect(t.hostIndex()).toBe(0);
    expect(t.hostGame()).toBeNull();
    load.settle(save(env));
    await t.advance(500);
    expect(load.calls).toBe(1);
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
    expect(commits.marks("ready")).toHaveLength(1);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
  });

  it("a later re-election loads nothing again and is not held back", async () => {
    const { t, env, load } = await reloaded();
    load.settle(save(env));
    await t.advance(500);
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(load.calls).toBe(1);
    expect(t.hostGame()).not.toBeNull();
    expect(inputOn(t, 1)).toBe(true);
  });

  it("a round this page started itself is never restored: the first re-election loads nothing and goes on", async () => {
    const load = makeLoad();
    const t = await makeTable({ current: { restore: load.restore } });
    await t.start();
    await t.ticks(60);
    const before = host(t).tick;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(load.calls).toBe(0);
    expect(host(t).tick).toBeGreaterThan(before);
    expect(inputOn(t, 1)).toBe(true);
  });

  it("a round continued from a save into a new room is never restored: the first re-election loads nothing", async () => {
    const a = await makeTable({ current: {} });
    await a.start();
    await a.ticks(60);
    const { env } = await takeEnvelope(a);
    const load = makeLoad();
    const t = await makeTable({ current: { fromSave: env, restore: load.restore } });
    await t.start();
    await t.ticks(30);
    const before = host(t).tick;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(load.calls).toBe(0);
    expect(host(t).tick).toBeGreaterThan(before);
  });

  it("a restore that has no world for this room holds nothing back", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    page.current = { restore: { load: () => null } };
    await t.reload(0);
    await t.advance(500);
    expect(t.hostGame()).not.toBeNull();
    expect(inputOn(t, 1)).toBe(true);
  });
});

describe("same-room recovery: the row is missing or damaged", () => {
  it.each([
    ["missing row", { status: "missing" as const }],
    ["invalid row", { status: "invalid" as const }],
    ["a row that does not load", { status: "save" as const, envelope: { nonsense: true } }],
  ])("%s: the run starts from the checkpoint", async (_name, outcome) => {
    const { t, load, checkpoint } = await reloaded();
    load.settle(outcome);
    await t.advance(400);
    expect(host(t).tick).toBeGreaterThanOrEqual(checkpoint.tick);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
    expect(inputOn(t, 1)).toBe(true);
  });

  it("a load that rejects is an error: the load error shows, nothing is installed, Retry asks again", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    let calls = 0;
    page.current = {
      restore: {
        load: () => {
          calls++;
          return calls === 1
            ? Promise.reject(new Error("the read threw"))
            : Promise.resolve({ status: "missing" as const });
        },
      },
    };
    await t.reload(0);
    await t.advance(400);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(t.hostGame()).toBeNull(); // not from the checkpoint
    t.sessions[0]?.retryLoad();
    await t.advance(500);
    expect(calls).toBe(2);
    expect(snap(t, 0)?.view?.loadFailed).toBeUndefined();
    expect(t.hostGame()).not.toBeNull();
  });
});

describe("same-room recovery: the restored round's size is the packed frame (0C, d243)", () => {
  /** The save's `draws` padded to `n` numbers: raw JSON far over 48,000 bytes. */
  const padded = (env: unknown, draws: number[]) => {
    const copy = JSON.parse(JSON.stringify(env)) as { data: { draws: number[] } };
    copy.data.draws = draws;
    return copy;
  };

  it("a world whose raw JSON is over 48,000 bytes but packs under it is installed and plays", async () => {
    const { t, env, load, commits } = await reloaded();
    const draws = Array.from({ length: 30_000 }, (_, i) => i % 7);
    expect(JSON.stringify(draws).length).toBeGreaterThan(48_000);
    load.settle(save(padded(env, draws)));
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBeUndefined();
    expect(commits.marks("ready")).toHaveLength(1);
    await t.ticks(10);
    expect(host(t).game.draws.length).toBeGreaterThan(30_000);
  });

  it("a world still over the limit once packed is not installed: the load error shows, nothing plays", async () => {
    const { t, env, load, commits } = await reloaded();
    let x = 7;
    const draws = Array.from({ length: 30_000 }, () => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x / 2147483648;
    });
    load.settle(save(padded(env, draws)));
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(commits.marks("ready")).toHaveLength(0);
    expect(t.hostGame()).toBeNull();
  });
});

describe("same-room recovery: the shell's load error", () => {
  const error = {
    status: "error" as const,
    kind: "newer",
    message: "This world was saved by a newer version. Update the page.",
  };

  it("an error outcome: load error with the message, holding commits go on, no install", async () => {
    const { t, load, commits, down1 } = await reloaded();
    load.settle(error);
    await t.advance(500);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(snap(t, 0)?.view?.loadMessage).toBe(error.message);
    expect(t.hostGame()).toBeNull();
    expect(commits.marks("ready")).toHaveLength(0);
    await t.advance(5_000);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: true });
    expect(commits.list.length).toBeGreaterThanOrEqual(3);
    expect(down1.restoreFulls()).toBe(0);
  });

  it("Retry clears the kept promise and loads again; an error again shows again", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(40);
    const answers: RestoreOutcome[] = [error, error, { status: "missing" }];
    let calls = 0;
    page.current = { restore: { load: () => Promise.resolve(answers[calls++] as RestoreOutcome) } };
    await t.reload(0);
    await t.advance(400);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    t.sessions[0]?.retryLoad();
    await t.advance(500);
    expect(calls).toBe(2);
    expect(snap(t, 0)?.view?.loadFailed).toBe(true);
    expect(t.hostGame()).toBeNull();
    t.sessions[0]?.retryLoad();
    await t.advance(500);
    expect(calls).toBe(3);
    expect(snap(t, 0)?.view?.loadFailed).toBeUndefined();
    expect(t.hostGame()).not.toBeNull();
  });
});

describe("same-room recovery: the save and the checkpoint disagree (R3-B3)", () => {
  it("save ahead of the checkpoint: the retry of the saved action gets the saved verdict, its effect is in R once, the next one is applied once", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(30);
    const guest = idOf(t, 1);
    // An action whose verdict the host holds but the relay's checkpoint does not yet.
    let ahead = false;
    for (let i = 0; i < 40 && !ahead; i++) {
      await t.act(1, { type: "add", v: 1 });
      ahead = (host(t).acts[guest]?.n ?? 0) > (saved(t).acts[guest]?.n ?? 0);
    }
    expect(ahead).toBe(true);
    const n = host(t).acts[guest]?.n as number;
    expect(saved(t).acts[guest]?.n ?? 0).toBeLessThan(n);
    const { env } = await takeEnvelope(t);
    expect((env.run.acts[guest] as { n: number }).n).toBe(n);
    const totalAtSave = host(t).game.total;
    expect(totalAtSave).toBe(n);

    const load = makeLoad();
    page.current = { restore: load.restore };
    await t.reload(0);
    await t.settle();
    load.settle(save(env));
    await t.advance(500);
    expect(host(t).acts[guest]).toEqual({ n, ok: true });
    expect(host(t).game.total).toBe(totalAtSave);

    // The guest asks again for the number it already had answered: the saved verdict, no second apply.
    t.sendRaw(1, "host", { k: "a", r: host(t).round, e: t.epoch(), n, a: { type: "add", v: 1 } });
    await t.advance(300);
    expect(host(t).game.total).toBe(totalAtSave);
    expect(host(t).acts[guest]).toEqual({ n, ok: true });
    // The next action is applied once.
    expect(await t.act(1, { type: "add", v: 1 })).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(totalAtSave + 1);
    expect(host(t).acts[guest]?.n).toBe(n + 1);
  });

  it("action accepted after the save tick: the outstanding action is refused once, its effect is not in R, a retry gets the same verdict, the next is applied once", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(30);
    const guest = idOf(t, 1);
    const { env } = await takeEnvelope(t);
    // The verdict never reaches the guest: its action is applied and saved by the host, unanswered.
    const undo = t.delay(1, "down", 500);
    const answer = t.sessions[1]?.attach().act({ type: "add", v: 5 });
    let lost = false;
    for (let i = 0; i < 100 && !lost; i++) {
      await t.advance(10);
      lost = t.loseQueued((m) => {
        const d = m.data as { k?: string; v?: { p: string }[] } | null;
        return m.to === guest && d?.k === "b" && d.v?.some((v) => v.p === guest) === true;
      });
    }
    expect(lost).toBe(true);
    await t.ticks(25);
    expect(saved(t).acts[guest]).toMatchObject({ n: 1, ok: true });
    expect(host(t).game.total).toBe(5);
    undo();

    const load = makeLoad();
    page.current = { restore: load.restore };
    await t.reload(0);
    await t.settle();
    load.settle(save(env));
    await t.advance(1_000);
    expect(await answer).toEqual({
      outcome: "refused",
      message: "The world went back to the last save.",
    });
    expect(host(t).game.total).toBe(0);
    expect(host(t).acts[guest]).toEqual({
      n: 1,
      ok: false,
      error: "The world went back to the last save.",
    });

    t.sendRaw(1, "host", {
      k: "a",
      r: host(t).round,
      e: t.epoch(),
      n: 1,
      a: { type: "add", v: 5 },
    });
    await t.advance(300);
    expect(host(t).game.total).toBe(0);
    expect(await t.act(1, { type: "add", v: 2 })).toEqual({ outcome: "accepted" });
    expect(host(t).game.total).toBe(2);
    expect(host(t).acts[guest]?.n).toBe(2);
  });

  it("departure during the load: R keeps the seat, the first tick removes it once, nobody sends it a full", async () => {
    const { t, env, load } = await reloaded();
    const leaver = idOf(t, 2);
    const seatGen = (saved(t).seatGen ?? 0) as number;
    const down2 = recordDown(t, 2);
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    await t.advance(500);
    expect(saved(t).seats).toContain(leaver); // the checkpoint still has it
    load.settle(save(env));
    await t.advance(500);
    expect(host(t).game.gone).toEqual([leaver]);
    expect(host(t).seats).not.toContain(leaver);
    expect(host(t).seatGen).toBe(seatGen + 1);
    expect(Object.keys(host(t).game.owned)).toContain(leaver); // its character stays, unassigned
    expect(down2.count("f")).toBe(0);
    await t.advance(1_000);
    expect(host(t).game.gone).toEqual([leaver]); // once
    expect(host(t).seatGen).toBe(seatGen + 1);
  });

  it("R lost before storage: the next term holds and installs again; no run in between, one restore full", async () => {
    const { t, cap, env, load, down1 } = await reloaded();
    const checkpointTick = saved(t).tick;
    load.settle(save(env));
    await microtasks(); // R's commit is on its way and not delivered yet
    expect(
      t.loseQueued(
        (m) =>
          m.channel === "commit" &&
          (m.data as { game?: { tick?: number } }).game?.tick === cap.tick,
      ),
    ).toBe(true);
    await t.disconnect(0);
    await t.advance(1_000);
    expect(t.hostGame()).toBeNull(); // no run started from anything
    expect(saved(t).tick).toBe(checkpointTick); // the relay never stored R
    expect(down1.restoreFulls()).toBe(0);

    await t.reconnect(0);
    await t.advance(500);
    expect(load.calls).toBe(1);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
    expect(host(t).tick).toBeLessThan(checkpointTick);
    expect(down1.restoreFulls()).toBe(1);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
  });

  it("R lost after storage, before the ack: the checkpoint is R; the next term installs the same R, then runs", async () => {
    const { t, cap, env, load, commits, down1 } = await reloaded();
    const release = t.holdConfirmations();
    load.settle(save(env));
    await t.advance(400);
    expect(saved(t).tick).toBe(cap.tick); // the relay stored R
    expect(t.hostGame()).toBeNull(); // but no committed arrived: no run
    expect(down1.restoreFulls()).toBe(0);
    const stored = saved(t);

    await t.disconnect(0);
    await release();
    await t.reconnect(0);
    await t.advance(500);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
    const rs = commits.list.filter((c) => c.tick === cap.tick && c.game);
    expect(rs.length).toBeGreaterThanOrEqual(2);
    const first = rs[0]?.game;
    const last = rs.at(-1)?.game;
    expect(last?.acts).toEqual(first?.acts);
    expect(last?.seats).toEqual(first?.seats);
    expect(last?.seatGen).toEqual(first?.seatGen);
    expect(first?.seats).toEqual(stored.seats);
    expect(down1.restoreFulls()).toBe(1);
    expect(t.ownerState()).toMatchObject({ deadline: null, loading: false });
  });

  it("save older than the checkpoint: guests drop their caches, batch and wire numbers keep rising", async () => {
    const { t, env, load, down1, checkpoint, guestTick } = await reloaded();
    load.settle(save(env));
    await t.advance(400);
    expect(down1.restoreFulls()).toBe(1);
    const shown = t.sessions[1]?.attach().frame().latest?.tick as number;
    expect(shown).toBeLessThan(guestTick); // the guest went back to the save
    expect(t.game(1)?.batch as number).toBeGreaterThanOrEqual(checkpoint.batch);
    const batch = host(t).batch;
    expect(batch).toBeGreaterThanOrEqual(checkpoint.batch);
    await t.act(1, { type: "add", v: 1 });
    await t.advance(500);
    expect(host(t).batch).toBeGreaterThan(batch);
    expect(t.game(1)?.batch).toBe(host(t).batch);
  });
});

describe("same-room recovery: seats and characters", () => {
  it("guest admitted after the saved tick: keeps its seat and gets a fresh character; worldFull puts the seat back to pending", async () => {
    for (const refused of [false, true]) {
      const page: Page = { current: {} };
      const t = await makeTable(page);
      await t.start();
      await t.ticks(40);
      const { env } = await takeEnvelope(t);
      const late = await t.addPlayer("Late");
      const lateId = idOf(t, late);
      await t.advance(300);
      expect(t.sessions[0]?.letIn(lateId)).toBe(true);
      await t.advance(1_000);
      expect(host(t).seats).toContain(lateId);
      const seatGen = (saved(t).seatGen ?? 0) as number;

      const load = makeLoad();
      page.current = { restore: load.restore };
      if (refused) refuseSeats.add(lateId);
      await t.reload(0);
      await t.settle();
      load.settle(save(env));
      await t.advance(800);
      if (!refused) {
        expect(host(t).seats).toContain(lateId);
        expect(host(t).game.owned[lateId]).toBe(0);
        expect(host(t).seatGen).toBe(seatGen);
      } else {
        expect(host(t).seats).not.toContain(lateId);
        expect(host(t).game.owned[lateId]).toBeUndefined();
        expect(host(t).seatGen).toBe(seatGen + 1);
        expect(t.sessions[0]?.joiners().map((j) => j.id)).toContain(lateId);
        expect(snap(t, late)?.view?.pending).toBeDefined();
      }
      refuseSeats.clear();
    }
  });

  it("seat left after the save: its character is unassigned with its items; a pending joiner stays pending", async () => {
    const { t, cap, env, load } = await reloaded({
      async before(table) {
        await table.act(2, { type: "add", v: 1 });
      },
    });
    const leaver = idOf(t, 2);
    expect((env.data as { owned: Record<string, number> }).owned[leaver]).toBe(0); // saved before it acted
    await t.run(t.sessions[2]?.leaveConfirmed() as Promise<void>);
    const pending = await t.addPlayer("Pending");
    await t.advance(1_000);
    load.settle(save(env));
    await t.advance(500);
    expect(host(t).seats).not.toContain(leaver);
    expect(Object.keys(host(t).game.owned)).toContain(leaver);
    expect(host(t).game.owned[leaver]).toBe(0);
    expect(t.sessions[0]?.joiners().map((j) => j.id)).toEqual([idOf(t, pending)]);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
  });

  it("the host store is filled from the save: days 1 to 3 are readable by the owner and a guest after the reload", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(100);
    const { env } = await takeEnvelope(t);
    expect(Object.keys(env.kept ?? {})).toEqual(["day:1", "day:2", "day:3"]);
    await t.ticks(20);
    const load = makeLoad();
    page.current = { restore: load.restore };
    await t.reload(0);
    await t.settle();
    expect(t.sessions[0]?.kept.keys()).toEqual([]); // a fresh page has nothing
    load.settle(save(env));
    await t.advance(300);
    expect(t.sessions[0]?.kept.keys()).toEqual(["day:1", "day:2", "day:3"]);
    t.sessions[1]?.kept.get("day:3");
    await t.advance(500);
    expect(t.sessions[1]?.kept.get("day:3")).toEqual({ state: "ready", value: { t: 90 } });
  });
});
