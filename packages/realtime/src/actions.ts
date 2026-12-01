/**
 * The page's queue of one-off actions (plan R8). In order, one outstanding at a time, at most
 * MAX_ACTIONS_PER_SECOND sends including retries, retried until a verdict arrives. The outstanding
 * action, its payload and the next number survive a reload through a small store.
 */
import type { ActionAnswer } from "./client";
import { MAX_ACTIONS_PER_SECOND, type RoundState, type ShotTiming } from "./types";
import type { Verdict } from "./wire";

const MIN_GAP_MS = 1000 / MAX_ACTIONS_PER_SECOND;
/** An unanswered action is sent again after this long. */
export const ACTION_RETRY_MS = 400;

/** What is kept across a reload. */
export interface SavedActions {
  /** Round the numbers belong to. */
  r: number;
  /** Next action number. */
  next: number;
  /** The unanswered action. */
  o?: { n: number; a: { type: string }; s: ShotTiming | null };
}

export interface ActionStore {
  read(): SavedActions | null;
  write(value: SavedActions | null): void;
}

interface Waiting<A> {
  action: A;
  timing: ShotTiming | null;
  resolve(answer: ActionAnswer): void;
}

interface Outstanding<A> {
  n: number;
  round: number;
  action: A;
  timing: ShotTiming | null;
  /** Null for an action found in the store after a reload: nobody waits for its promise. */
  resolve: ((answer: ActionAnswer) => void) | null;
  /** Local ms of the last send, null before the first. */
  sentAt: number | null;
}

export class ActionQueue<A extends { type: string }> {
  private waiting: Waiting<A>[] = [];
  private out: Outstanding<A> | null = null;
  private next = 1;
  /** Round the counters belong to; null before the first full game. */
  private round: number | null = null;
  private lastSend = Number.NEGATIVE_INFINITY;

  constructor(private readonly store: ActionStore) {}

  enqueue(action: A, timing: ShotTiming | null): Promise<ActionAnswer> {
    return new Promise((resolve) => {
      this.waiting.push({ action, timing, resolve });
    });
  }

  /** True while something waits for an answer. */
  busy(): boolean {
    return this.out !== null || this.waiting.length > 0;
  }

  /** A full game was installed: adopt its round, learn what the host answered, plan resends. */
  adopt(state: RoundState<unknown>, me: string): void {
    if (this.round !== state.round) {
      if (this.out && this.out.round !== state.round) this.finish({ outcome: "cancelled" });
      const saved = this.store.read();
      const mine = saved && saved.r === state.round ? saved : null;
      this.next = mine ? mine.next : 1;
      if (mine?.o && !this.out) {
        this.out = {
          n: mine.o.n,
          round: mine.r,
          action: mine.o.a as A,
          timing: mine.o.s,
          resolve: null,
          sentAt: null,
        };
      }
      this.round = state.round;
    }
    const record = state.acts[me];
    this.next = Math.max(this.next, (record?.n ?? 0) + 1);
    const out = this.out;
    if (out) {
      if (record && record.n >= out.n) {
        // The saved state already holds the verdict (or a later action): answered.
        this.finish(
          record.n === out.n
            ? record.ok
              ? { outcome: "accepted" }
              : { outcome: "refused", ...(record.error !== undefined && { message: record.error }) }
            : { outcome: "cancelled" },
        );
      } else {
        out.sentAt = null; // retry at once under the new epoch, original id
      }
    }
    this.persist();
  }

  /** A verdict from a batch. True when it answered the outstanding action. */
  verdict(v: Verdict): boolean {
    const out = this.out;
    if (!out || v.n !== out.n) return false;
    this.finish(
      v.ok
        ? { outcome: "accepted" }
        : { outcome: "refused", ...(v.m !== undefined && { message: v.m }) },
    );
    this.persist();
    return true;
  }

  /**
   * Sends what is due. `send` gets the action's id and payload. Pass `canSend` false while there is
   * no installed game or no link: nothing starts and nothing is sent.
   */
  pump(
    now: number,
    canSend: boolean,
    send: (n: number, round: number, action: A, timing: ShotTiming | null) => void,
  ): void {
    if (!canSend || this.round === null) return;
    if (!this.out) {
      const next = this.waiting.shift();
      if (!next) return;
      this.out = {
        n: this.next++,
        round: this.round,
        action: next.action,
        timing: next.timing,
        resolve: next.resolve,
        sentAt: null,
      };
      this.persist();
    }
    const out = this.out;
    if (now - this.lastSend < MIN_GAP_MS) return;
    if (out.sentAt !== null && now - out.sentAt < ACTION_RETRY_MS) return;
    out.sentAt = now;
    this.lastSend = now;
    send(out.n, out.round, out.action, out.timing);
  }

  /** The round ended, was aborted or the lobby came back: everything waiting is "cancelled". */
  cancelAll(): void {
    this.finish({ outcome: "cancelled" });
    for (const w of this.waiting.splice(0)) w.resolve({ outcome: "cancelled" });
    this.round = null;
    this.next = 1;
    this.store.write(null);
  }

  /** The session closed: answer promises, but keep the stored action for the next page. */
  close(): void {
    this.finish({ outcome: "cancelled" });
    for (const w of this.waiting.splice(0)) w.resolve({ outcome: "cancelled" });
  }

  private finish(answer: ActionAnswer): void {
    const out = this.out;
    this.out = null;
    out?.resolve?.(answer);
  }

  private persist(): void {
    if (this.round === null) return;
    const saved: SavedActions = { r: this.round, next: this.next };
    if (this.out) saved.o = { n: this.out.n, a: this.out.action, s: this.out.timing };
    this.store.write(saved);
  }
}
