/**
 * What the owner's worker keeps to deliver the area (2C): the encoded chunks it shares between
 * seats, and a record per seat of what that seat holds and is owed. None of it is saved: a load
 * starts every seat from nothing, and every stream reset (`areaReset`) clears a seat's record.
 */
import type { PlayerId } from "@games/game";
import type { ItemId } from "../items";
import type { OverviewDelivery, OverviewOut } from "../overview";
import type { BeltSeat, RealRuns } from "./beltsend";
import type { SeatView } from "./interest";
import type { ChunkContent, ChunkPiece, ReportPiece } from "./wire";

/** A chunk encoded at some version, with the versions a diff can start from. */
export interface ChunkRec {
  /** Unique in the world (`AreaWorld.nextVer`): a chunk encoded again after it was dropped never repeats one. */
  ver: number;
  /** The `AreaWorld.stamp` this was last checked at. */
  stamp: number;
  /** The chunk had changes of its own (`world.chunks[key]`) when it was encoded. */
  hadDelta: boolean;
  /** A building beside it (its footprint may reach in) was there when it was encoded. */
  hadNear: boolean;
  content: ChunkContent;
  /** The last few versions' content, the newest included, by version. */
  history: Map<number, ChunkContent>;
  /** Pieces of this version by the version they build on (0: the full chunk). */
  pieces: Map<number, ChunkPiece[]>;
  /** Per-building counters of what is shown of arms and chests (`statePictures`). */
  streak: Record<string, number>;
}

/** The newest report's delivery to one seat (2C, "Delivery per seat"). */
export interface NewestState {
  id: number;
  /** "skipped": no push owed (a joiner in the day, a mid-day load); `openReport` still serves it. */
  state: "want" | "sending" | "done" | "skipped";
}

/** An earlier report asked for (2C, "Opening an earlier report"). */
export interface OpenState {
  id: number;
  state: "asked" | "sending";
}

/** One seat's delivery record. */
export interface SeatArea {
  /** The last accepted view (`vw`, `vh`); null before any. */
  view: SeatView | null;
  /** The chunk versions the seat reported installed. Cleared on a reset. */
  installed: Map<string, number>;
  /** The chunk versions sent to it (queued or on the way). Cleared on a reset. */
  sent: Map<string, number>;
  newest: NewestState | null;
  open: OpenState | null;
  /** One earlier report waiting its turn. */
  next: number | null;
  /** Items placed for the seat since a report item, while one waits (2C design pass, d257). */
  since: number;
  /** The player whose inventory the seat has open. */
  invOpen: string | null;
  /** The last own inventory sent, as JSON; null: send it. */
  ownSent: string | null;
  /** The last opened inventory sent, as JSON, and the stamp it went at. */
  openSent: string | null;
  openAt: number;
  /**
   * The machine the seat has open (3A). A seat has one thing open: this or `invOpen`, never both.
   * `mcSent` and `mcAt` are the last slots sent, as JSON, and the tick they went at.
   */
  mcOpen: { id: number; x: number; y: number } | null;
  mcSent: string | null;
  mcAt: number;
  /** Overview pieces and deltas made for the seat, not yet placed. */
  ovPending: OverviewOut[];
  /** The overview was asked for. */
  ovAsked: boolean;
  /** The belt items the page holds (`beltsend.ts`); null before the first belt news. */
  belts: BeltSeat | null;
}

/** The host-only delivery state of a world. */
export interface AreaWorld {
  /** Raised by every tick and action: a chunk is encoded again at most once a stamp. */
  stamp: number;
  /** Raised by every tick only (actions do not): the clock of rate limits counted in ticks. */
  ticks: number;
  /** The newest chunk version number made. */
  nextVer: number;
  chunks: Map<string, ChunkRec>;
  seats: Map<PlayerId, SeatArea>;
  overview: OverviewDelivery | null;
  /** The stamp the overview delivery last ran its save tick at. */
  overviewStamp: number;
  /** Encoded report pieces by report id. */
  reports: Map<number, ReportPiece[]>;
  /** The belt runs of the chunks looked at lately, as they lie in the world (once a stamp). */
  belts: Map<string, RealRuns>;
  /**
   * The id of this world's belt stream, told with every belt piece: a world made again (a reload, a
   * new run) has another, so a page that sees a new one starts its belts over (`beltstore.ts`).
   */
  stream: number;
  /**
   * What `shownStatus` saw of blocked smelters, by building id: the belt tick of the first look of
   * the run, the host tick (`ticks`) of the last look that saw the blocker, and the item that
   * blocked then (`jam.ts`). Shared by the chunk picture
   * and the opened machine, so both say the same. Not saved. An entry goes at the first look
   * without a blocker, and one not looked at for a while is swept.
   */
  jams: Map<number, { from: number; seen: number; item: ItemId }>;
  /** The host tick the jams were last swept at. */
  jamSweep: number;
}

/** A belt stream id: 1 to 2^31 - 1, different for every world made (not part of the rules). */
export const newStreamId = (): number => 1 + Math.floor(Math.random() * 0x7ffffffe);

export const newAreaWorld = (): AreaWorld => ({
  stream: newStreamId(),
  stamp: 0,
  ticks: 0,
  nextVer: 0,
  chunks: new Map(),
  seats: new Map(),
  overview: null,
  overviewStamp: -1,
  reports: new Map(),
  belts: new Map(),
  jams: new Map(),
  jamSweep: 0,
});

export const newSeatArea = (): SeatArea => ({
  view: null,
  installed: new Map(),
  sent: new Map(),
  newest: null,
  open: null,
  next: null,
  since: 0,
  invOpen: null,
  ownSent: null,
  openSent: null,
  openAt: 0,
  mcOpen: null,
  mcSent: null,
  mcAt: 0,
  ovPending: [],
  ovAsked: false,
  belts: null,
});
