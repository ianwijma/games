/**
 * Turns what the page knows into sounds (spec 4, "Triggers"): each frame's facts in, the wishes of
 * that frame, the machines that hum and the music out. It holds all memory between frames (the last
 * phase, who stood where, the last content of the chunks near you, your own builds waiting for
 * their chunk change) and does nothing else: no audio, no clock, no random. The page gives the
 * time. The mixer decides which wishes play, the player plays them.
 *
 * It runs every frame on a phone, so it allocates only when something changes: the wishes and the
 * loops are objects it keeps and reuses; read what `frame` returns before the next call.
 */
import type { ActionOutcome, ReceivedSnapshot } from "@games/realtime";
import { type AreaCache, chunkContent, chunkVersion, chunkWhole } from "../../area/guest";
import type { ChunkContent } from "../../area/wire";
import { POSE_FRAMES } from "../../art/figure";
import { GROUND } from "../../gen";
import { ORE_ITEMS } from "../../items";
import { SOUND, WORLD } from "../../tuning";
import type { Action, Event, Head, Snapshot } from "../../types";
import { buildingAt, chunkKey, tileAt, type WorldView } from "../../world";
import type { BeltReader } from "../beltruns";
import {
  type Motion,
  newMotion,
  type ScenePlayer,
  STRIKE_FRAME,
  SWING_CYCLE_MS,
  stepMotion,
  swingFrame,
} from "../render";
import type { EffectName } from "./effects";
import { panAt, placeWish, plainWish, volumeAt, type Wish } from "./mixer";
import type { LoopVoice, MusicWish } from "./player";
import { type ChunkChange, createSources, diffChunk } from "./sources";

const CHUNK = WORLD.chunk;

/** After a start, a restore, a jump, a gap: this long, news only sets the memory. */
const QUIET_MS = 3000;
/** A gap between two frames longer than this is a page that was away. */
const GAP_MS = 1000;
/** No snapshot for this long: the owner is away, and the next one is a catch-up. */
const SILENT_MS = 2000;
/** A chunk is listened to after it was within hearing for this long. */
const LISTEN_MS = 2000;
/** A jump of your own position by more than this many tiles. */
const JUMP_TILES = 8;
/** A move of more than this many tiles in a frame is a jump, not a step. */
const STEP_JUMP_TILES = 2;
/** The machines are looked up this often (ms): four times a second. */
const LOOP_EVERY_MS = 250;
/** Standing against the shore this long, pushing, is a bump (ms), and the most often (ms). */
const BUMP_STILL_MS = 120;
const BUMP_EVERY_MS = 1000;
/** A note of your own build waits this long after its answer for the chunk change, or this long unanswered. */
const NOTE_KEEP_MS = 5000;
const NOTE_LOST_MS = 30000;
/** The price slip sounds this long after a `newDay` that just played (ms). */
const PRICES_AFTER_NEW_DAY_MS = 600;
const NEW_DAY_RECENT_MS = 1000;
/** Open and close are silent this long after a day ends: the board closes its sheets then (ms). */
const DAY_END_QUIET_MS = 500;
/** Most wishes one frame's chunk changes make: a whole line of belts is the nearest few anyway. */
const MAX_CHANGE_WISHES = 48;
/** A strike with a tool is a little softer: it comes twice as often. */
const TOOL_STRIKE_VOLUME = 0.8;
/** One smelter's "Too much ..." sounds at most this often (ms), and the memory is swept this often. */
const JAM_EVERY_MS = 30000;
const JAM_SWEEP_MS = 1000;

/** Items that work gives: the rest of what a player gains comes from a craft. */
const WORK_ITEMS: readonly string[] = [...ORE_ITEMS, "wood", "sapling"];

/** What a frame needs from the page. The board fills it from what its loop already holds. */
export interface FrameFacts {
  /** The frame's time in ms (`frame.now`). */
  now: number;
  /**
   * The time the renderer draws this frame with (the animation frame's own, `renderer.draw`'s
   * `now`): a strike is read on the same clock as the swing that is drawn. It is another scale than
   * `now`, which is the session's.
   */
  drawAt: number;
  /** The round's copy was replaced since the last frame (`frame.restored`). */
  restored: boolean;
  /** The page's copy of the round's head. */
  head: Head;
  /** The newest snapshot and when it arrived (`frame.latest`), or null before the first. */
  latest: Pick<ReceivedSnapshot<Snapshot>, "at" | "snapshot"> | null;
  /** The events since the last frame (`frame.events`). */
  events: readonly { event: Event }[];
  /** Everyone in the round, as drawn: your own at the drawn, glided place. Bots follow the seats. */
  scene: readonly ScenePlayer[];
  /** Your seat, or null when you have none. */
  seat: number | null;
  /** Where your figure is drawn, in tiles, or null. */
  drawn: { x: number; y: number } | null;
  /** Your predicted place (`frame.predicted`): what the bump looks at; the drawn place when null. */
  predicted: { x: number; y: number } | null;
  /** The camera, in tiles: where you listen from when you have no seat. */
  camera: { x: number; y: number };
  /** The way the stick or keys push, along the tile axes, -1 to 1; 0, 0 when they do not. */
  push: { x: number; y: number };
  /** The page's area cache and the world read from it. */
  cache: AreaCache;
  world: WorldView;
  /** The belts as drawn (`pics.belts`). */
  belts: Pick<BeltReader, "tile" | "runOf">;
  /** How fast the factory runs (`factoryRate`): 0 when it stands. */
  rate: number;
  /** How many things are open: the sheet, a machine panel, another's items, the menu, the overview, options. */
  open: number;
  /** The price slip is up. */
  slip: boolean;
}

/** What one frame asks for. The object and its arrays are the director's own. */
export interface FrameSounds {
  /** Effects wanted now: give them to the mixer. */
  wishes: readonly Wish[];
  /** The machines that hum, all of them; null when they were not looked up this frame. */
  loops: readonly LoopVoice[] | null;
  /** The music now, or null when there is none. */
  music: MusicWish | null;
}

/** The sounds the page itself makes. */
export type UiSound = "select" | "open" | "close" | "turn" | "refused";

/** A chat line as far as sound reads it. */
export interface ChatLine {
  id: string;
  from: string;
  /** The relay's clock, ms. */
  at: number;
}

export interface Director {
  frame(facts: FrameFacts): FrameSounds;
  /** An action went out. A place, remove or plant notes its tile, so its chunk change is not heard twice. */
  sent(action: Action): void;
  /** The action's answer. The sound is its answer's; `turned`: a place that turned a belt. */
  answered(action: Action, outcome: ActionOutcome, how?: { turned?: boolean }): void;
  /** A sound of the page: a tap that sends nothing, a ghost turned, a refusal of the page. */
  ui(name: UiSound): void;
  /**
   * The room's chat changed. `since` is the relay's clock when the board came up: older lines are
   * history. A new last line from someone else sounds.
   */
  chat(messages: readonly ChatLine[], myId: string | undefined, since: number): void;
  /** Forgets everything (a new world). */
  reset(): void;
}

interface Walk {
  x: number;
  y: number;
  /** Tiles walked since the last step sound. */
  acc: number;
  seen: number;
  /** The drawn figure's clocks, stepped as the renderer steps them: the swing's strike is read here. */
  motion: Motion;
  /** The swing frame (0 to 3) the last frame was in. */
  swing: number;
}

interface ChunkSeen {
  whole: number;
  ver: number;
  content: ChunkContent;
  /** When it came within hearing. */
  since: number;
  seen: number;
}

/** A build of your own that waits for its chunk change. */
interface Note {
  x: number;
  y: number;
  action: Action;
  until: number;
}

function wishPool(): { next(): Wish; reset(): void } {
  const all: Wish[] = [];
  let used = 0;
  return {
    next() {
      let w = all[used];
      if (!w) {
        w = { name: "select", own: true, volume: 1, pan: 0, distance: 0 };
        all.push(w);
      }
      used++;
      return w;
    },
    reset() {
      used = 0;
    },
  };
}

const sameIds = (a: readonly string[], b: readonly string[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

export function createDirector(): Director {
  const sources = createSources();
  const frames = wishPool();
  const queue = wishPool();
  const wishes: Wish[] = [];
  const queued: Wish[] = [];
  const loopPool: LoopVoice[] = [];
  const loopOut: LoopVoice[] = [];
  const music: MusicWish = { day: 0, dayMinutes: 0, seconds: 0, rate: 1 };
  const out: { wishes: Wish[]; loops: LoopVoice[] | null; music: MusicWish | null } = {
    wishes,
    loops: null,
    music: null,
  };
  const walks = new Map<string, Walk>();
  const chunks = new Map<string, ChunkSeen>();
  const notes: Note[] = [];
  /** When each smelter's "Too much ..." last sounded, by tile. Swept every second: it never grows. */
  const jams = new Map<number, number>();
  let jamSweepAt = 0;

  let started = false;
  let frameNo = 0;
  let lastNow = 0;
  let lastCache: AreaCache | null = null;
  let lastResets = 0;
  let lastWorld: WorldView | null = null;
  let quietUntil = 0;
  let hardUntil = 0;
  let lastSnapAt = -1;
  let prevPhase: Head["phase"] | null = null;
  let prevSlip = false;
  let prevOpen = 0;
  let prevWaiting = false;
  let newDayAt = -1e9;
  let endedAt = -1e9;
  let pricesAt = -1;
  let seatIds: string[] = [];
  let haveDrawn = false;
  let drawnX = 0;
  let drawnY = 0;
  let havePos = false;
  let posX = 0;
  let posY = 0;
  let lastMoveAt = 0;
  let pushSince = -1;
  let armed = true;
  let lastBumpAt = -1e9;
  let lastChatId: string | null = null;
  /** A line of someone else came since the last frame; a hard restart drops it. */
  let chatPending = false;
  let loopAt = -1e9;
  let leftSeen = -1;
  let leftAt = 0;
  let daySeen = -1;
  // What `onChange` needs of the frame it runs in.
  let hearX = 0;
  let hearY = 0;
  let hearing = false;
  let changeWishes = 0;
  let changeNow = 0;

  const plain = (name: EffectName): void => {
    wishes.push(plainWish(frames.next(), name));
  };

  const queuePlain = (name: EffectName): void => {
    queued.push(plainWish(queue.next(), name));
  };

  /** One chunk change: your own build's is taken by its note, the rest sounds if the chunk is listened to. */
  const onChange = (change: ChunkChange, x: number, y: number, size: number): void => {
    // A planting is noted by a `plant`, a building by a `place` or `remove`: one tile may have both,
    // and the one's change must not take the other's note.
    const planting = change === "plant";
    if (planting || change === "place" || change === "remove" || change === "turn") {
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i] as Note;
        if (n.x === x && n.y === y && (n.action.type === "plant") === planting) {
          notes.splice(i, 1);
          return;
        }
      }
    }
    if (!hearing || changeWishes >= MAX_CHANGE_WISHES) return;
    if (change === "jam") {
      // One smelter's label comes and goes while a belt stays jammed: once per 30 s is enough.
      const id = y * 65536 + x;
      const last = jams.get(id);
      if (last !== undefined && changeNow - last < JAM_EVERY_MS) return;
      jams.set(id, changeNow);
    }
    changeWishes++;
    const mid = size / 2;
    wishes.push(placeWish(frames.next(), change, false, hearX, hearY, x + mid, y + mid));
  };

  const idOf = (head: Head, seat: number): string =>
    seat < head.seats.length ? (head.seats[seat] as string) : `bot${seat}`;

  function frame(f: FrameFacts): FrameSounds {
    const now = f.now;
    const head = f.head;
    const cache = f.cache;
    frameNo++;
    frames.reset();
    wishes.length = 0;
    // Your own taps and answers since the last frame come first.
    for (const w of queued) wishes.push(w);
    queued.length = 0;
    queue.reset();
    lastWorld = f.world;

    const me = f.drawn;
    const lx = me ? me.x : f.camera.x;
    const ly = me ? me.y : f.camera.y;
    const myId = f.seat === null ? undefined : head.seats[f.seat];

    // -- quiet time: what only sets the memory ----------------------------------------------------
    let hard = !started || f.restored;
    if (started && now - lastNow > GAP_MS) hard = true;
    if (cache !== lastCache || cache.resets !== lastResets) hard = true;
    const snapAt = f.latest ? f.latest.at : -1;
    if (snapAt >= 0 && snapAt !== lastSnapAt) {
      if (lastSnapAt >= 0 && snapAt - lastSnapAt > SILENT_MS) hard = true;
      lastSnapAt = snapAt;
    }
    // "Go on" and a jump of your own: the news is memory, the day's end and start still sound.
    let soft = prevWaiting && head.waiting !== true;
    if (me && haveDrawn && Math.hypot(me.x - drawnX, me.y - drawnY) > JUMP_TILES) soft = true;
    if (hard) hardUntil = now + QUIET_MS;
    if (hard || soft) quietUntil = now + QUIET_MS;
    const quiet = now < quietUntil;
    const stateOn = now >= hardUntil;
    if (chatPending && !quiet) plain("chat");
    chatPending = false;

    // -- the game's state -------------------------------------------------------------------------
    const phase = head.phase;
    if (prevPhase !== null && phase !== prevPhase) {
      // Any change: the board closes sheets at the day's end and an inventory left open is
      // counted again at the new day's start.
      endedAt = now;
      if (stateOn) {
        if (prevPhase === "day" && phase === "shift") plain("dayPassed");
        else if (prevPhase === "day" && phase === "over") plain("dayFailed");
        else if (prevPhase === "shift" && phase === "day") {
          plain("newDay");
          newDayAt = now;
        }
      }
    }
    prevPhase = phase;
    if (f.slip && !prevSlip && started && !f.restored && stateOn) {
      if (now - newDayAt < NEW_DAY_RECENT_MS) pricesAt = now + PRICES_AFTER_NEW_DAY_MS;
      else plain("prices");
    }
    if (!f.slip) pricesAt = -1;
    if (pricesAt >= 0 && now >= pricesAt) {
      pricesAt = -1;
      plain("prices");
    }
    prevSlip = f.slip;

    // -- the interface ----------------------------------------------------------------------------
    if (started && !f.restored && f.open !== prevOpen && now - endedAt > DAY_END_QUIET_MS) {
      plain(f.open > prevOpen ? "open" : "close");
    }
    prevOpen = f.open;

    // -- who is at the table ----------------------------------------------------------------------
    const seats = head.seats;
    if (!sameIds(seats, seatIds)) {
      if (started && !quiet) {
        for (const id of seats) {
          if (id !== myId && !seatIds.includes(id)) plain("joined");
        }
        for (const id of seatIds) {
          if (id !== myId && !seats.includes(id)) plain("left");
        }
      }
      seatIds = seats.slice();
    }

    // -- what happened to you ---------------------------------------------------------------------
    if (!quiet && myId !== undefined) {
      for (const fe of f.events) {
        const ev = fe.event;
        if (ev.t === "gain" && ev.p === myId) {
          const first = ev.items[0];
          plain(first && WORK_ITEMS.includes(first.item) ? "pickUp" : "craftDone");
        } else if (ev.t === "note" && ev.p === myId) {
          plain("refused");
        }
      }
    }

    // -- moving -----------------------------------------------------------------------------------
    // Strikes only while the day runs and the factory with it: the snapshot's row still says
    // "working" under the report screen.
    const digging = !quiet && head.phase === "day" && f.rate > 0;
    for (const p of f.scene) {
      const id = idOf(head, p.seat);
      let w = walks.get(id);
      if (!w) {
        const motion = newMotion();
        stepMotion(motion, p.x, p.y, f.drawAt, p.tool === true);
        w = {
          x: p.x,
          y: p.y,
          acc: 0,
          seen: frameNo,
          motion,
          swing: swingFrame(f.drawAt + motion.extra),
        };
        walks.set(id, w);
        continue;
      }
      w.seen = frameNo;
      // The swing's clock, stepped each frame as the renderer steps it (also when nothing sounds),
      // so a strike is heard when the swing that is drawn enters its strike frame.
      const was = w.motion.at;
      const tool = p.tool === true;
      stepMotion(w.motion, p.x, p.y, f.drawAt, tool);
      const swing = swingFrame(f.drawAt + w.motion.extra);
      if (digging && p.working && (p.job === 1 || p.job === 2)) {
        // `extra` wraps by whole swings, so the frame is compared, not the time. A gap of a whole
        // swing or more went through the strike for sure.
        const ran = Math.max(0, f.drawAt - was) * (tool ? 2 : 1);
        let strike = ran >= SWING_CYCLE_MS;
        for (let k = 1; !strike && k <= (swing - w.swing + POSE_FRAMES) % POSE_FRAMES; k++) {
          strike = (w.swing + k) % POSE_FRAMES === STRIKE_FRAME;
        }
        if (strike) {
          const name = p.job === 1 ? "mineHit" : "chopHit";
          const wish = placeWish(frames.next(), name, p.seat === f.seat, lx, ly, p.x, p.y);
          if (tool) wish.volume *= TOOL_STRIKE_VOLUME;
          wishes.push(wish);
        }
      }
      w.swing = swing;
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      if (quiet || d > STEP_JUMP_TILES) {
        w.acc = 0;
      } else {
        w.acc += d;
        if (w.acc >= SOUND.stepTiles) {
          w.acc = w.acc >= 2 * SOUND.stepTiles ? 0 : w.acc - SOUND.stepTiles;
          wishes.push(placeWish(frames.next(), "step", p.seat === f.seat, lx, ly, p.x, p.y));
        }
      }
      w.x = p.x;
      w.y = p.y;
    }
    for (const [id, w] of walks) if (w.seen !== frameNo) walks.delete(id);

    const pos = f.predicted ?? me;
    if (pos) {
      if (!havePos || Math.hypot(pos.x - posX, pos.y - posY) > 0.002) {
        lastMoveAt = now;
        armed = true;
      }
      posX = pos.x;
      posY = pos.y;
      havePos = true;
      const pushing = f.push.x !== 0 || f.push.y !== 0;
      if (!pushing) pushSince = -1;
      else if (pushSince < 0) pushSince = now;
      if (
        pushing &&
        armed &&
        started &&
        !f.restored &&
        now - Math.max(lastMoveAt, pushSince) >= BUMP_STILL_MS &&
        now - lastBumpAt >= BUMP_EVERY_MS
      ) {
        const len = Math.hypot(f.push.x, f.push.y);
        const ax = Math.floor(pos.x + (f.push.x / len) * 0.7);
        const ay = Math.floor(pos.y + (f.push.y / len) * 0.7);
        if (tileAt(f.world, ax, ay).ground !== GROUND) {
          plain("bump");
          armed = false;
          lastBumpAt = now;
        }
      }
    } else {
      havePos = false;
      pushSince = -1;
    }

    // -- chunk changes near you -------------------------------------------------------------------
    hearX = lx;
    hearY = ly;
    changeWishes = 0;
    changeNow = now;
    if (jams.size > 0 && now - jamSweepAt >= JAM_SWEEP_MS) {
      jamSweepAt = now;
      for (const [id, at] of jams) if (now - at >= JAM_EVERY_MS || now < at) jams.delete(id);
    }
    const reach = SOUND.hearingTiles;
    const c0y = Math.max(0, Math.floor((ly - reach) / CHUNK));
    const c1y = Math.floor((ly + reach) / CHUNK);
    const c0x = Math.max(0, Math.floor((lx - reach) / CHUNK));
    const c1x = Math.floor((lx + reach) / CHUNK);
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const dx = Math.max(cx * CHUNK - lx, 0, lx - (cx + 1) * CHUNK);
        const dy = Math.max(cy * CHUNK - ly, 0, ly - (cy + 1) * CHUNK);
        if (Math.hypot(dx, dy) > reach) continue;
        const key = chunkKey(cx, cy);
        const ver = chunkVersion(cache, key);
        const content = chunkContent(cache, key);
        const whole = chunkWhole(cache, key);
        if (ver === undefined || !content || whole === undefined) continue;
        const seen = chunks.get(key);
        if (!seen) {
          chunks.set(key, { whole, ver, content, since: now, seen: frameNo });
          continue;
        }
        seen.seen = frameNo;
        if (seen.whole !== whole) {
          // A full chunk is never a diff: it only sets what is known.
          seen.whole = whole;
        } else if (seen.ver !== ver) {
          hearing = !quiet && now - seen.since >= LISTEN_MS;
          diffChunk(key, seen.content, content, f.world, onChange);
        }
        seen.ver = ver;
        seen.content = content;
      }
    }
    hearing = false;
    for (const [key, seen] of chunks) if (seen.seen !== frameNo) chunks.delete(key);
    let kept = 0;
    for (const n of notes) if (n.until >= now) notes[kept++] = n;
    notes.length = kept;

    // -- machines and music -----------------------------------------------------------------------
    const alive = f.rate > 0 && f.latest !== null && now - f.latest.at <= SILENT_MS;
    out.loops = null;
    if (now - loopAt >= LOOP_EVERY_MS) {
      loopAt = now;
      loopOut.length = 0;
      if (alive) {
        const voices = sources.voices(cache, f.world, f.belts, lx, ly);
        for (const v of voices) {
          const volume = volumeAt(v.d);
          if (volume <= 0) continue;
          let lv = loopPool[loopOut.length];
          if (!lv) {
            lv = { id: "", loop: "mine", volume: 0, pan: 0, seed: 0 };
            loopPool.push(lv);
          }
          lv.id = v.id;
          lv.loop = v.loop;
          lv.volume = volume;
          lv.pan = panAt(v.x - lx);
          lv.seed = v.seed;
          loopOut.push(lv);
        }
      }
      out.loops = loopOut;
    }
    out.music = null;
    if (alive && f.latest) {
      const snap = f.latest.snapshot;
      if (snap.left !== leftSeen || snap.day !== daySeen) {
        leftSeen = snap.left;
        daySeen = snap.day;
        leftAt = f.latest.at;
      }
      const length = head.settings.dayMinutes * 60;
      // `left` is whole seconds: the part of a second since it changed is added.
      const part = Math.max(0, Math.min(1, ((now - leftAt) / 1000) * f.rate));
      music.day = snap.day;
      music.dayMinutes = head.settings.dayMinutes;
      music.seconds = Math.max(0, length - snap.left) + part;
      music.rate = f.rate;
      out.music = music;
    }

    // -- the memory -------------------------------------------------------------------------------
    started = true;
    lastNow = now;
    lastCache = cache;
    lastResets = cache.resets;
    prevWaiting = head.waiting === true;
    if (me) {
      haveDrawn = true;
      drawnX = me.x;
      drawnY = me.y;
    } else {
      haveDrawn = false;
    }
    return out;
  }

  return {
    frame,
    sent(action) {
      let x: number;
      let y: number;
      if (action.type === "place" || action.type === "plant") {
        x = action.x;
        y = action.y;
      } else if (action.type === "remove") {
        // The chunk says where a building starts; the action may name any of its tiles.
        const b = lastWorld ? buildingAt(lastWorld, action.x, action.y) : undefined;
        x = b ? b.x : action.x;
        y = b ? b.y : action.y;
      } else {
        return;
      }
      notes.push({ x, y, action, until: lastNow + NOTE_LOST_MS });
    },
    answered(action, outcome, how) {
      const at = notes.findIndex((n) => n.action === action);
      if (outcome !== "accepted") {
        if (at >= 0) notes.splice(at, 1);
        if (outcome === "refused") queuePlain("refused");
        return;
      }
      if (at >= 0) (notes[at] as Note).until = lastNow + NOTE_KEEP_MS;
      switch (action.type) {
        case "place":
          queuePlain(how?.turned ? "turn" : "place");
          break;
        case "remove":
          queuePlain("remove");
          break;
        case "plant":
          queuePlain("plant");
          break;
        case "move":
        case "machinePut":
        case "machineTake":
        case "grab":
          queuePlain("moveItem");
          break;
        case "sell":
          queuePlain("sell");
          break;
        case "craft":
        case "cancelCraft":
        case "voteEndDay":
        case "setMineOre":
        case "machineRecipe":
          queuePlain("select");
          break;
        default:
      }
    },
    ui(name) {
      queuePlain(name);
    },
    chat(messages, myId, since) {
      // Your own line, failed or still sending, may be last: look back for the last of others.
      let last: ChatLine | undefined;
      for (let i = messages.length - 1; i >= 0; i--) {
        const line = messages[i] as ChatLine;
        if (line.from !== myId) {
          last = line;
          break;
        }
      }
      if (!last || last.id === lastChatId) return;
      lastChatId = last.id;
      if (last.at <= since) return;
      if (!started || lastNow < quietUntil) return;
      chatPending = true;
    },
    reset() {
      sources.forget();
      walks.clear();
      chunks.clear();
      notes.length = 0;
      queued.length = 0;
      chatPending = false;
      started = false;
      lastCache = null;
      lastWorld = null;
      quietUntil = 0;
      hardUntil = 0;
      lastSnapAt = -1;
      prevPhase = null;
      prevSlip = false;
      prevOpen = 0;
      prevWaiting = false;
      pricesAt = -1;
      seatIds = [];
      haveDrawn = false;
      havePos = false;
      pushSince = -1;
      armed = true;
      jams.clear();
      loopAt = -1e9;
      leftSeen = -1;
      daySeen = -1;
      newDayAt = -1e9;
      endedAt = -1e9;
    },
  };
}
