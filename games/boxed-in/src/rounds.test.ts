/**
 * Plan S9: bots play whole rounds of the real game on the test table while things break. One
 * shared helper (`fullGame`) plays round, results, back to lobby, second round, with a fault in
 * round one; every case ends with the same checks.
 */
import { createRandom, type Random } from "@games/game";
import { type RealtimeHandle, type RoundState, SAVE_EVERY } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { game } from "./game";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  KIND,
  NEUTRAL_CONTROLS,
  type Snapshot,
  type State,
} from "./rules/types";
import { RULES } from "./rules/weapons";
import { mapOf, segmentWallHit } from "./rules/world";
import { lidAt } from "./rules/zone";

type Table = RealtimeTable<State, Controls, Action, Config, Snapshot, Event>;
type Round = RoundState<State>;
type Handle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;

const PACE = 2;
/** Change to play every case with other dice. */
const SEED0 = 0;
const STEP_MS = 100;

// -- bots ---------------------------------------------------------------------------------------

interface Bot {
  i: number;
  rnd: Random;
  /** Fake time after which the bot hops off its card. */
  hopAt: number;
  pending: boolean;
  lastPos: [number, number];
  wiggleUntil: number;
  wiggle: number;
  roam: [number, number];
  roamUntil: number;
  /** Lid phase from which the bot fights. */
  bravePhase: number;
}

const handles = new WeakMap<object, Handle>();
const handleOf = (t: Table, i: number): Handle => {
  const s = t.sessions[i] as Table["sessions"][number];
  let h = handles.get(s);
  if (!h) {
    h = s.attach();
    handles.set(s, h);
  }
  return h;
};

const makeBots = (n: number, seed: number, bravePhase = 3): Bot[] =>
  Array.from({ length: n }, (_, i) => ({
    i,
    rnd: createRandom((seed + SEED0) * 100 + i),
    hopAt: 0,
    pending: false,
    lastPos: [0, 0],
    wiggleUntil: 0,
    wiggle: 0,
    roam: [30, 30],
    roamUntil: 0,
    bravePhase,
  }));

const arm = (bot: Bot, t: Table) => {
  bot.hopAt = t.clock.now() + bot.rnd.int(3000);
};

function think(t: Table, bot: Bot): void {
  const session = t.sessions[bot.i] as Table["sessions"][number];
  const snap = session.getSnapshot();
  const view = snap.view;
  if (snap.status !== "connected" || snap.phase !== "playing" || !view?.game) return;
  const seat = view.seat;
  if (seat === null || !view.inputEnabled) return;
  const handle = handleOf(t, bot.i);
  const frame = handle.frame();
  const rows = frame.latest?.snapshot.p;
  const me = rows?.[seat];
  if (!rows || !me) return;
  const [x, y] = [(me[0] as number) / 32, (me[1] as number) / 32];
  const flags = me[5] as number;
  const now = t.clock.now();
  const send = (c: Partial<Controls>) =>
    t.setControls(bot.i, { ...NEUTRAL_CONTROLS, ...c }, { x, y, aim: c.aim ?? 0 });
  const act = (a: Action) => {
    if (bot.pending) return;
    bot.pending = true;
    void handle.act(a).then(() => {
      bot.pending = false;
    });
  };
  if ((flags & 1) === 0) {
    send({});
    return;
  }
  if ((flags & 2) !== 0) {
    if (now >= bot.hopAt) act({ type: "hopOff" });
    send({});
    return;
  }

  const round = view.game;
  const g = round.game;
  const map = mapOf(g);
  const p = g.players[seat];
  if (!p) return;
  const lid = g.lid;
  const tickNow = frame.latest?.tick ?? round.tick;
  const now_ = lidAt(lid.r, tickNow, lid.pace ?? 1, lid.k, lid.at);
  const next = (lid.r[Math.min(lid.r.length - 1, Math.floor(now_.phase / 2) + 1)] ?? [
    0, 0, 60, 60,
  ]) as number[];
  const centre: [number, number] = [
    ((next[0] as number) + (next[2] as number)) / 2,
    ((next[1] as number) + (next[3] as number)) / 2,
  ];
  const outside =
    x < (next[0] as number) ||
    x > (next[2] as number) ||
    y < (next[1] as number) ||
    y > (next[3] as number);

  // Enemy in range.
  let enemy: [number, number, number] | null = null;
  rows.forEach((r, s) => {
    if (s === seat || ((r[5] as number) & 1) === 0 || ((r[5] as number) & 2) !== 0) return;
    const d = Math.hypot((r[0] as number) / 32 - x, (r[1] as number) / 32 - y);
    if (!enemy || d < enemy[2]) enemy = [(r[0] as number) / 32, (r[1] as number) / 32, d];
  });
  const foe = enemy as [number, number, number] | null;

  // Housekeeping actions.
  const gun = p.guns[p.slot];
  // Nobody fights before the lid has started to close: rounds then reach every phase.
  const brave = now_.phase >= bot.bravePhase;
  if (brave && foe && foe[2] < 1.8 && (!gun || gun[1] === 0)) act({ type: "melee" });
  if (p.hp < 60 && p.heals > 0 && p.healAt === 0) act({ type: "use" });
  if (gun && gun[1] === 0 && p.ammo > 0 && p.reloadAt === 0 && (flags & 4) === 0) {
    act({ type: "reload" });
  }

  // Loot worth walking to (in sight: bots do not find their way around walls).
  let want: [number, number] | null = null;
  let best = 25;
  for (const [id, kind, lx, ly] of g.loot) {
    const d = Math.hypot(lx - x, ly - y);
    // Guns first: the bots come for the fight.
    const key = kind < 5 ? d * 0.3 : d;
    if (key >= best || segmentWallHit(map, x, y, lx, ly) !== null) continue;
    let slot: number | null = null;
    if (kind < 5) slot = p.guns[0] === null ? 0 : p.guns[1] === null ? 1 : null;
    else if (kind === KIND.rulebook) slot = p.melee === KIND.rulebook ? null : 2;
    else if (kind === KIND.bandage)
      slot = p.heals < (p.bag ? RULES.healCapBag : RULES.healCap) ? -1 : null;
    else if (kind === KIND.ammo) slot = p.ammo < 100 ? -1 : null;
    else if (kind === KIND.diceBag) slot = p.bag ? null : -1;
    else slot = kind - KIND.ammo > p.armour ? -1 : null;
    if (slot === null) continue;
    best = key;
    want = [lx, ly];
    if (slot >= 0 && d < 1.5) act({ type: "pickUp", loot: id, slot: slot as 0 });
  }

  // Where to: the lid first, then loot, then somebody to shoot, then a random spot.
  const seesFoe = foe !== null && segmentWallHit(map, x, y, foe[0], foe[1]) === null;
  if (now > bot.roamUntil) {
    const spot = bot.rnd.pick(map.lootSpots);
    bot.roam = [spot.x, spot.y];
    bot.roamUntil = now + 4000;
  }
  let goal: [number, number] = centre;
  if (!outside) {
    if (want) goal = want;
    else if (foe && seesFoe && foe[2] > 3 && brave) goal = [foe[0], foe[1]];
    else goal = bot.roam;
  }
  let dx = goal[0] - x;
  let dy = goal[1] - y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) {
    dx = 0;
    dy = 0;
  } else {
    dx /= len;
    dy /= len;
  }
  if (
    Math.hypot(x - bot.lastPos[0], y - bot.lastPos[1]) < 0.05 &&
    len > 1 &&
    now > bot.wiggleUntil
  ) {
    bot.wiggleUntil = now + 800;
    bot.wiggle = (bot.rnd.next() - 0.5) * 2 * Math.PI;
    bot.roamUntil = 0;
  }
  bot.lastPos = [x, y];
  if (now < bot.wiggleUntil) {
    const a = Math.atan2(dy, dx) + bot.wiggle;
    dx = Math.cos(a);
    dy = Math.sin(a);
  }
  const shoot = brave && foe && seesFoe && foe[2] < 10 && gun !== null && gun !== undefined;
  const aim = shoot && foe ? Math.atan2(foe[1] - y, foe[0] - x) : Math.atan2(dy, dx);
  send({ x: dx, y: dy, aim, fire: Boolean(shoot) });
}

// -- reading the table ----------------------------------------------------------------------------

const live = (t: Table) =>
  t.sessions.flatMap((s, i) => (s.getSnapshot().status === "connected" ? [i] : []));
const phaseOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().phase;
const viewOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().view ?? null;
const hostRound = (t: Table): Round | null => t.hostGame();

type Census = Record<number, number>;

/** Every card that exists, by kind: on the ground, in hands, worn, in bags. Ammo is a number. */
function census(g: State): Census {
  const out: Census = {};
  const add = (kind: number) => {
    out[kind] = (out[kind] ?? 0) + 1;
  };
  for (const l of g.loot) if (l[1] !== KIND.ammo) add(l[1]);
  for (const p of g.players) {
    for (const gun of p.guns) if (gun) add(gun[0]);
    if (p.melee === KIND.rulebook) add(KIND.rulebook);
    if (p.armour > 0) add(KIND.ammo + p.armour);
    if (p.bag) add(KIND.diceBag);
    for (let i = 0; i < p.heals; i++) add(KIND.bandage);
  }
  return out;
}

/** No id twice, and every id was handed out. Cards never appear or vanish except bandages used. */
function expectNoDuplicates(g: State, initial: Census, label: string) {
  const ids = g.loot.map((l) => l[0]);
  expect(new Set(ids).size, `${label}: loot ids unique`).toBe(ids.length);
  for (const id of ids) expect(id, `${label}: id below nextLoot`).toBeLessThan(g.nextLoot);
  const now = census(g);
  for (const kind of Object.keys(initial).map(Number)) {
    if (kind === KIND.bandage) {
      expect(now[kind] ?? 0, `${label}: bandages`).toBeLessThanOrEqual(initial[kind] ?? 0);
    } else {
      expect(now[kind] ?? 0, `${label}: kind ${kind} count`).toBe(initial[kind] ?? 0);
    }
  }
}

interface Ctx {
  t: Table;
  bots: Bot[];
  initial: Census;
}

/** The checks that hold at any moment: the host's, the relay's and every copy's cards. */
function checkCards(c: Ctx, label: string) {
  const host = hostRound(c.t);
  if (host) expectNoDuplicates(host.game, c.initial, `${label} host`);
  const saved = c.t.savedGame();
  if (saved) expectNoDuplicates(saved.game, c.initial, `${label} saved`);
  for (const i of live(c.t)) {
    const copy = viewOf(c.t, i)?.game;
    if (copy) expectNoDuplicates(copy.game, c.initial, `${label} guest ${i}`);
  }
}

/** What the events keep equal on every copy. Magazine, health and ammo ride in the snapshot. */
const inventoryOfPlayer = (p: State["players"][number]) => ({
  guns: p.guns.map((g) => g?.[0]),
  slot: p.slot,
  melee: p.melee,
  bag: p.bag,
  heals: p.heals,
  armour: p.armour,
  alive: p.alive,
  place: p.place,
});

/**
 * While playing, with the host stable: the seats that exist agree on round, tick (within one save
 * interval), cards, inventories, alive flags and placements, and each shows the right screen.
 */
async function checkPlaying(c: Ctx, label: string) {
  const { t } = c;
  // Everyone stands still for a moment, so the guests can catch up with the host's last batch.
  for (const i of live(t)) t.setControls(i, NEUTRAL_CONTROLS);
  await t.advance(300);
  let host = hostRound(t) as Round;
  expect(host, `${label}: a host simulation runs`).not.toBeNull();
  for (let tries = 0; tries < 30; tries++) {
    host = hostRound(t) as Round;
    if (live(t).every((i) => (viewOf(t, i)?.game?.batch ?? host.batch) === host.batch)) break;
    await t.ticks(1);
  }
  checkCards(c, label);
  for (const i of live(t)) {
    const snap = t.sessions[i]?.getSnapshot();
    const view = snap?.view;
    const me = snap?.me as string;
    const seat = host.seats.indexOf(me);
    expect(snap?.phase, `${label}: phase of ${i}`).toBe("playing");
    expect(view?.round, `${label}: round of ${i}`).toBe(host.round);
    expect(view?.seat, `${label}: seat of ${i}`).toBe(seat < 0 ? null : seat);
    expect(view?.result, `${label}: result of ${i}`).toBeNull();
    if (seat < 0) {
      expect(view?.game ?? null).toBeNull();
      expect(view?.inputEnabled).toBe(false);
      continue;
    }
    const copy = view?.game as Round;
    expect(copy, `${label}: ${i} has the game`).not.toBeNull();
    expect(view?.overlay, `${label}: overlay of ${i}`).toBeNull();
    // The copy's own tick is the last full game; the newest snapshot says where play is.
    const shown = handleOf(t, i).frame().latest?.tick ?? copy.tick;
    expect(Math.abs(shown - host.tick), `${label}: tick of ${i}`).toBeLessThanOrEqual(SAVE_EVERY);
    expect(copy.batch, `${label}: ${i} applied every batch`).toBe(host.batch);
    if (host.game.players[seat]?.alive) {
      expect(view?.inputEnabled, `${label}: input of ${i}`).toBe(true);
      expect(view?.spectate ?? null, `${label}: ${i} plays, so does not spectate`).toBeNull();
    } else {
      expect(view?.spectate, `${label}: ${i} is out, so spectates`).not.toBeNull();
    }
    expect(
      copy.game.loot.map((l) => l[0]).sort((a, b) => a - b),
      `${label}: loot ids of ${i}`,
    ).toEqual(host.game.loot.map((l) => l[0]).sort((a, b) => a - b));
    expect(copy.game.players.map(inventoryOfPlayer), `${label}: inventories of ${i}`).toEqual(
      host.game.players.map(inventoryOfPlayer),
    );
  }
}

/** At results: one winner, a placement for every seat, the same result everywhere. */
function checkEnded(c: Ctx, label: string) {
  const { t } = c;
  // The worker is gone at results; the relay's end save is the host's last word.
  const host = (t.savedGame() ?? hostRound(t)) as Round;
  expect(host, `${label}: host`).not.toBeNull();
  const places = host.game.players.map((p) => p.place).sort((a, b) => a - b);
  expect(places, `${label}: placements`).toEqual(host.seats.map((_, k) => k + 1));
  expect(
    host.game.players.filter((p) => p.place === 1),
    `${label}: one winner`,
  ).toHaveLength(1);
  checkCards(c, label);
  let result: unknown;
  for (const i of live(t)) {
    const snap = t.sessions[i]?.getSnapshot();
    const view = snap?.view;
    expect(snap?.phase, `${label}: phase of ${i}`).toBe("ended");
    const res = view?.result;
    expect(res, `${label}: result of ${i}`).not.toBeNull();
    expect(res?.placements.length, `${label}: placements of ${i}`).toBe(host.seats.length);
    expect(new Set(res?.placements).size).toBe(host.seats.length);
    const winner = host.seats[host.game.players.findIndex((p) => p.place === 1)];
    expect(res?.winner, `${label}: winner of ${i}`).toBe(winner);
    expect(res?.placements[0]).toBe(winner);
    result ??= res;
    expect(res, `${label}: same result`).toEqual(result);
    expect(view?.inputEnabled).toBe(false);
    expect(view?.overlay).toBeNull();
    const seat = host.seats.indexOf(snap?.me as string);
    expect(view?.seat).toBe(seat < 0 ? null : seat);
  }
}

function checkLobby(t: Table, label: string) {
  for (const i of live(t)) {
    expect(phaseOf(t, i), `${label}: phase of ${i}`).toBe("lobby");
    expect(viewOf(t, i), `${label}: view of ${i}`).toBeNull();
  }
}

// -- playing -----------------------------------------------------------------------------------------

async function newTable(players: number, seed: number): Promise<Table> {
  const t = (await createRealtimeTable(game, { players, seed: seed + SEED0 })) as Table;
  await t.run(t.sessions[0]?.configure({ map: "test", pace: PACE }) as Promise<void>);
  return t;
}

async function startRound(t: Table, bots: Bot[]): Promise<Ctx> {
  await t.start();
  for (const b of bots) arm(b, t);
  const host = hostRound(t) as Round;
  return { t, bots, initial: census(host.game) };
}

const roundOver = (t: Table) => live(t).some((i) => phaseOf(t, i) === "ended");

/** Plays on until `until` holds, a round ended, or `maxMs` of game time passed. */
async function playUntil(c: Ctx, until: (r: Round) => boolean, maxMs = 400_000): Promise<boolean> {
  for (let spent = 0; spent < maxMs; spent += STEP_MS) {
    const r = hostRound(c.t);
    if (r && until(r)) return true;
    if (roundOver(c.t)) return false;
    for (const b of c.bots) think(c.t, b);
    await c.t.advance(STEP_MS);
    if (spent % 2000 === 0) checkCards(c, "playing");
  }
  return false;
}

/** Plays the round to its end and checks the results screen. */
async function finishRound(c: Ctx, label: string) {
  await playUntil(c, () => false);
  expect(roundOver(c.t), `${label}: the round ends`).toBe(true);
  await c.t.advance(2000);
  checkEnded(c, label);
}

/** When each fault is injected, read from the host's round. */
const WHEN = {
  dropIn: (r: Round) => r.tick >= 5 && r.game.players.some((p) => p.gliding),
  fight: (r: Round) =>
    r.game.players.some((p) => p.dealt > 0) && r.game.players.filter((p) => p.alive).length >= 3,
  finalLid: (r: Round) => r.game.lid.n >= 8 && r.game.players.filter((p) => p.alive).length >= 2,
};

interface Fault {
  /** Moment in round one, or "results", or "lobby". */
  when: keyof typeof WHEN | "results";
  run(c: Ctx): Promise<void>;
  /** Extra check after the fault, while the round (if any) still plays. */
  after?(c: Ctx): Promise<void>;
}

/**
 * Round one with the fault, results, back to lobby, round two. Checks after every step. The fault
 * may end round one early (a stale file), in which case the lobby is checked and round two is a
 * fresh Start.
 */
async function fullGame(t: Table, bots: Bot[], fault: Fault) {
  const c = await startRound(t, bots);
  if (fault.when !== "results") {
    const reached = await playUntil(c, WHEN[fault.when]);
    expect(reached, `the round reached "${fault.when}"`).toBe(true);
    await fault.run(c);
    await playUntil(c, () => false, 1500).catch(() => {});
    if (!roundOver(t)) await checkPlaying(c, `after ${fault.when} fault`);
    await fault.after?.(c);
    await finishRound(c, "round 1");
  } else {
    await finishRound(c, "round 1 (before the fault)");
    await fault.run(c);
    await t.advance(3000);
    checkEnded(c, "results after the fault");
    await fault.after?.(c);
  }
  await t.backToLobby();
  await t.advance(500);
  checkLobby(t, "back in the lobby");

  const second = await startRound(t, bots);
  await playUntil(second, () => false, 3000);
  await checkPlaying(second, "round 2 early");
  await finishRound(second, "round 2");
  await t.backToLobby();
  checkLobby(t, "lobby again");
}

/** Brings a killed seat back and waits for it to rejoin. */
const bringBack = async (t: Table, i: number) => {
  await t.reconnect(i);
  await t.advance(500);
};

/** The host's socket dies; someone else is promoted; the old host comes back as a guest. */
async function killAndReturn({ t }: Ctx) {
  const dead = t.hostIndex();
  await t.killHost();
  await t.advance(1500);
  expect(t.hostIndex(), "a new host").not.toBe(dead);
  expect(t.hostIndex(), "a new host").toBeGreaterThanOrEqual(0);
  await bringBack(t, dead);
}

const guestIndex = (t: Table) => live(t).find((i) => i !== t.hostIndex()) as number;

/** One case: a fresh table, bots, and a fault in round one. */
async function scenario(players: number, seed: number, fault: Fault, bravePhase = 3) {
  const t = await newTable(players, seed);
  await fullGame(t, makeBots(players, seed, bravePhase), fault);
  return t;
}

describe("config pace", () => {
  it("validates pace and shortens the lid schedule by that factor", () => {
    const validate = game.validateConfig as (raw: unknown) => Config;
    expect(validate({ map: "test" })).toMatchObject({ map: "test", lid: "normal" });
    expect(validate({ map: "test" })).not.toHaveProperty("pace");
    expect(validate({ map: "test", pace: 4 })).toMatchObject({
      map: "test",
      lid: "normal",
      pace: 4,
    });
    expect(validate({ map: "test", pace: -3 })).not.toHaveProperty("pace");
    expect(validate({ map: "test", pace: "fast" })).not.toHaveProperty("pace");
    expect(validate({ map: "test", pace: 1e9 })).toMatchObject({
      map: "test",
      lid: "normal",
      pace: 100,
    });
    const rects = [[0, 0, 10, 10]];
    expect(lidAt(rects, 100, 4).phase).toBe(lidAt(rects, 400).phase);
  });
});

// Each case plays two whole rounds: about a second of CPU here, several on a busy CI runner
// (the first case also pays for the cold start). The default 5 s is too tight there.
describe("S9 full rounds under failure", { timeout: 30_000 }, () => {
  it("host killed during drop-in", async () => {
    await scenario(5, 1, { when: "dropIn", run: killAndReturn });
  });

  it("host killed mid-fight", async () => {
    await scenario(5, 2, { when: "fight", run: killAndReturn });
  });

  it("host killed during the final lid stage", async () => {
    // Nobody fights before the last stage, so the round is still full when it arrives.
    await scenario(5, 3, { when: "finalLid", run: killAndReturn }, 8);
  });

  it("host killed at the results screen", async () => {
    await scenario(5, 4, { when: "results", run: killAndReturn });
  });

  it("a frozen host with a live socket is replaced by the watchdog", async () => {
    await scenario(5, 5, {
      when: "fight",
      async run({ t }) {
        const frozen = t.hostIndex();
        t.freeze(frozen);
        await t.advance(4000);
        expect(t.hostIndex()).not.toBe(frozen);
        await t.wake(frozen);
        await t.advance(500);
      },
    });
  });

  it("two host losses in a row", async () => {
    await scenario(6, 6, {
      when: "fight",
      async run({ t }) {
        const first = t.hostIndex();
        await t.killHost();
        await t.advance(800);
        const second = t.hostIndex();
        expect(second).not.toBe(first);
        await t.killHost();
        await t.advance(1500);
        expect(t.hostIndex()).not.toBe(second);
        await bringBack(t, first);
        await bringBack(t, second);
      },
    });
  });

  it("a guest reloads", async () => {
    await scenario(5, 7, {
      when: "fight",
      async run({ t }) {
        await t.reload(guestIndex(t));
        await t.advance(1000);
      },
    });
  });

  it("everyone reloads at once", async () => {
    await scenario(5, 8, {
      when: "fight",
      async run({ t }) {
        for (let i = 0; i < t.sessions.length; i++) await t.reload(i);
        await t.advance(2000);
      },
    });
  });

  it("the relay restarts from its latest snapshot", async () => {
    await scenario(5, 9, {
      when: "fight",
      async run({ t }) {
        await t.restart();
        await t.advance(1000);
      },
    });
  });

  it("the relay crashes back to an older snapshot of the same round", async () => {
    await scenario(5, 10, {
      when: "fight",
      async run(c) {
        const file = c.t.snapshot();
        await playUntil(c, () => false, 3000);
        await c.t.restart({ snapshot: file });
        await c.t.advance(1000);
      },
    });
  });

  it("the relay crashes back to the lobby before Start: a new Start is needed", async () => {
    const t = await newTable(5, 11);
    const bots = makeBots(5, 11);
    const lobbyFile = t.snapshot();
    const c = await startRound(t, bots);
    expect(await playUntil(c, WHEN.fight)).toBe(true);
    await t.restart({ snapshot: lobbyFile });
    await t.advance(1000);
    checkLobby(t, "restored lobby");
    expect(live(t)).toHaveLength(5);
    expect(t.hostGame(), "no worker is left running").toBeNull();
    await t.advance(3000);
    checkLobby(t, "the lobby waits for a new Start");
    await fullGame(t, bots, { when: "fight", async run() {} });
  });

  it("the relay crashes back to a file without one of the seats", async () => {
    let gone = -1;
    const t = await scenario(5, 12, {
      when: "fight",
      async run(c) {
        const file = c.t.snapshot();
        const room = file.rooms[0];
        if (!room) throw new Error("no room");
        const spare = room.seats.findIndex(
          (s) => s.info.id !== room.hostId && s.info.id !== c.t.sessions[0]?.getSnapshot().me,
        );
        gone = c.t.indexOf((room.seats[spare] as { info: { id: string } }).info.id);
        room.seats.splice(spare, 1);
        await c.t.restart({ snapshot: file });
        await c.t.advance(1000);
        const closed = c.t.sessions[gone]?.getSnapshot();
        expect(closed?.status).toBe("closed");
        expect(closed?.closed?.reason).toBe("resume-failed");
        const host = hostRound(c.t) as Round;
        expect(
          host.game.players[host.seats.indexOf(c.t.sessions[gone]?.getSnapshot().me as string)]
            ?.alive,
        ).toBe(false);
      },
    });
    expect(t.sessions[gone]?.getSnapshot().status).toBe("closed");
  });

  it("the relay crashes back to a file without the room: every seat is gone", async () => {
    const t = await newTable(5, 13);
    const c = await startRound(t, makeBots(5, 13));
    expect(await playUntil(c, WHEN.fight)).toBe(true);
    await t.restart({ snapshot: null });
    for (const s of t.sessions) {
      expect(s.getSnapshot().status).toBe("closed");
      expect(s.getSnapshot().closed?.reason).toBe("resume-failed");
    }
    expect(t.hostGame()).toBeNull();
    await t.advance(5000);
    for (const s of t.sessions) expect(s.getSnapshot().status).toBe("closed");
  });
});
