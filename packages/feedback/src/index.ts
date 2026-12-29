/**
 * What a feedback report is, for the page that sends it (`packages/react`) and the server that takes it (`apps/feedback`): its
 * fields, how big they may be, and what the server answers. See docs/feedback.md.
 */

/** What it is about. Nobody has to pick one. */
export const KINDS = ["bug", "idea", "other"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => KINDS.includes(v as Kind);

/** The files that can go along. Both are optional. */
export const FILES = ["picture", "save"] as const;
export type FileField = (typeof FILES)[number];

const KB = 1024;
export const LIMITS = {
  /** Characters of the message. */
  message: 2000,
  /** Bytes, levels and values of the details. */
  details: 32 * KB,
  depth: 8,
  values: 2000,
  picture: 300 * KB,
  /** As the page exports it: zipped. And how big it may be after that. */
  save: 1024 * KB,
  unzipped: 16 * KB * KB,
  /** Message, details, kind, token and the two files, with one to spare. */
  parts: 7,
} as const;
/** All of it together, with room for what is round the parts. */
export const MOST_BYTES = LIMITS.details + LIMITS.picture + LIMITS.save + 64 * KB;

/** Anything JSON can hold. A game puts in what it wants (`feedback` of its module). */
export type Value = string | number | boolean | null | Value[] | { [key: string]: Value };
export interface ErrorSeen {
  /** ISO, in UTC. */
  at: string;
  what: "error" | "rejection" | "console";
  message: string;
}
export interface Details {
  build: { version: string; preview: boolean };
  /** `id` as in the catalog. `state`: whatever the game says about itself. */
  game: { id: string; title: string; state?: { [key: string]: Value } };
  page: { path: string; app: boolean };
  device: { [key: string]: Value };
  screen: { [key: string]: Value };
  /** Not there on the first page of a game. */
  room?: { owner: boolean; players: number; phase: string; online: boolean };
  errors: ErrorSeen[];
  /** What did not go along, and why. */
  leftOut: { file: FileField; why: LeftOut }[];
}
/** none: there is none. failed: it could not be made. big: too big. refused: the server did not take it. */
export type LeftOut = "none" | "failed" | "big" | "refused";

/** What `GET /config` answers. */
export interface Config {
  /** For the check that somebody is no robot. Null: no report can be sent now. */
  siteKey: string | null;
}
/** What `POST /report` answers when it did not work. */
export const PROBLEMS = {
  /** From another site. */
  origin: 403,
  /** The server has no key for GitHub or Turnstile. */
  unavailable: 503,
  /** Something in it is not as it should be. */
  bad: 400,
  /** `file` says which one, if it was a file. */
  big: 413,
  robot: 403,
  /** Too many of them, from here or in all. */
  often: 429,
  /** GitHub did not take it. */
  failed: 502,
} as const;
export type Problem = keyof typeof PROBLEMS;
export type Answer = { number: number } | { problem: Problem; file?: FileField };

/** Whether it is JSON of a sane size: not too deep, and not too many values. Stops at the first one too many. */
export function isSane(details: unknown): boolean {
  let left: number = LIMITS.values;
  const look = (v: unknown, depth: number): boolean => {
    if (--left < 0) return false;
    if (typeof v !== "object" || v === null) return true;
    if (depth >= LIMITS.depth) return false;
    return Object.values(v).every((one) => look(one, depth + 1));
  };
  if (typeof details !== "object" || details === null || Array.isArray(details)) return false;
  return look(details, 0);
}

const bytesOf = (text: string) => new TextEncoder().encode(text).length;
/**
 * The details as text, never bigger than the server takes. When they are, the oldest errors go first, and then what the game says
 * about itself: the rest is small.
 */
export function detailsText(details: Details): string {
  let own = details;
  let text = JSON.stringify(own);
  while ((bytesOf(text) > LIMITS.details || !isSane(own)) && own.errors.length > 0) {
    own = { ...own, errors: own.errors.slice(1) };
    text = JSON.stringify(own);
  }
  if (bytesOf(text) <= LIMITS.details && isSane(own)) return text;
  const { state: _, ...game } = own.game;
  return JSON.stringify({ ...own, game: { ...game, state: { leftOut: "too big" } } });
}

/** The message as it is sent, or null when there is nothing to send. */
export function messageOf(text: string): string | null {
  const own = text.trim();
  return own.length === 0 ? null : Array.from(own).slice(0, LIMITS.message).join("");
}
