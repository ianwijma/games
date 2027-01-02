/**
 * The helper: one worker (`cityworker.ts`) for the lobby, the game and the map maker together, that stays. Its code is warm after the first
 * city, so the next one takes half the time. It does one job at a time, in the order in which they were asked.
 *
 * - **Who asks can drop it again,** and hears nothing more of it then. The helper stops at its next step. Does it take too long over that,
 *   then another one takes its place, and that one is cold.
 * - **After a mistake it is replaced too:** nobody knows what it still holds.
 * - **It goes** when no screen uses it any more, and on a phone as soon as somebody plays: see `plays`.
 * - **The lands beside the city have one of their own,** or who stands there waits for a whole city: see `LandHelper`.
 */
import type { LandHelp, LandJob, LandMade } from "../draw/landhelp";
import type { Answer, FromWorker, Job, ToWorker } from "./cityworker";

/** A dropped job has so long to stop, ms. A cold helper costs about as much, and a step of a normal city takes less than 200. */
export const PATIENCE = 1200;
/** After the last screen that used it is gone it waits so long for the next one, ms: the game comes after the lobby. */
export const STAYS = 10_000;
/** A land is asked in pieces, and a slow phone needs a second for the biggest. Who says nothing for so long hangs, ms. */
export const SILENT = 10_000;

interface Asked {
  n: number;
  job: Job;
  hears: (answer: never) => void;
  fails: (why: string) => void;
  /** Nobody waits for it any more. */
  dropped: boolean;
}

export class Helper {
  private worker: Worker | null = null;
  private readonly waiting: Asked[] = [];
  /** What it does now. */
  private now: Asked | null = null;
  /** The number of the last job. */
  private last = 0;
  private screens = 0;
  /** Somebody plays on a phone, so it goes when it is done. */
  private goes = false;
  private patience: ReturnType<typeof setTimeout> | undefined;
  private leaving: ReturnType<typeof setTimeout> | undefined;

  /**
   * Asks for this, after what was asked before. `hears` gets every answer, and `fails` why it went wrong: an empty text when the browser does
   * not say. Gives back what drops it, which does nothing when the job is over.
   */
  ask<J extends Job>(
    job: J,
    hears: (answer: Answer<J>) => void,
    fails: (why: string) => void = () => {},
  ): () => void {
    const asked: Asked = { n: ++this.last, job, hears, fails, dropped: false };
    this.waiting.push(asked);
    this.next();
    return () => this.drop(asked);
  }

  /** A screen that asks more than once says so here, and the helper stays. Gives back what ends that. */
  stay(): () => void {
    this.screens++;
    clearTimeout(this.leaving);
    let here = true;
    return () => {
      if (!here) return;
      here = false;
      this.screens--;
      this.next();
    };
  }

  /**
   * The city is there, and somebody plays in it. A phone needs the memory for that, so there it goes as soon as it has nothing to do. The next
   * job gets another one, that stays until somebody says this again.
   */
  plays() {
    if (!matchMedia("(pointer: coarse)").matches) return;
    this.goes = true;
    this.next();
  }

  private drop(asked: Asked) {
    if (asked.dropped) return;
    asked.dropped = true;
    const at = this.waiting.indexOf(asked);
    if (at >= 0) this.waiting.splice(at, 1);
    if (this.now !== asked) return;
    this.tell({ drop: asked.n });
    this.patience = setTimeout(() => {
      this.ends();
      this.next();
    }, PATIENCE);
  }

  /** The next job, when it has nothing to do. Without one: whether it may stay. */
  private next() {
    if (this.now) return;
    clearTimeout(this.leaving);
    const next = this.waiting.shift();
    if (next) {
      this.now = next;
      try {
        this.tell({ n: next.n, job: next.job });
      } catch (error) {
        // The browser starts no worker here, or cannot send this. The jobs behind it still get their turn.
        this.over(next, error instanceof Error ? error.message : String(error));
      }
    } else if (this.goes) this.ends();
    else if (this.worker && this.screens === 0) this.leaving = setTimeout(() => this.ends(), STAYS);
  }

  private tell(message: ToWorker) {
    this.worker ??= this.hire();
    this.worker.postMessage(message);
  }

  private hire(): Worker {
    const w = new Worker(new URL("./cityworker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      const { now } = this;
      // One that was replaced can still have something on its way.
      if (w !== this.worker || now?.n !== data.n) return;
      if (!("says" in data)) this.over(now, data.error);
      else if (!now.dropped) now.hears(data.says as never);
    };
    // It did not load, or there is no memory left.
    w.onerror = (e) => {
      if (w !== this.worker) return;
      if (this.now) this.over(this.now, e.message || "");
      else this.ends();
    };
    return w;
  }

  /** This job is done, or stopped. `error`: it went wrong. */
  private over(job: Asked, error?: string) {
    if (error !== undefined) this.ends();
    clearTimeout(this.patience);
    this.now = null;
    if (error !== undefined && !job.dropped) job.fails(error);
    this.next();
  }

  /** Away with this one. Who asks something after this gets another. */
  private ends() {
    clearTimeout(this.patience);
    clearTimeout(this.leaving);
    this.worker?.terminate();
    this.worker = null;
    this.now = null;
    this.goes = false;
  }
}

/**
 * The helper for the lands beside the city (`Shores.help`). It comes with the first question and goes when nobody is close to a land any more.
 * One is enough, however fast somebody goes: the numbers are in `docs/crime-or-die/lands.md`.
 *
 * **It breaks or hangs: then another one gets the same question, once.** After that `fails` hears it, and the page makes its lands itself.
 */
export class LandHelper implements LandHelp {
  private readonly own = new Helper();
  /** Lets it go. Null: nobody is close to a land. */
  private leaves: (() => void) | null = null;

  ask(job: LandJob, hears: (made: LandMade) => void, fails: (why: string) => void): () => void {
    this.leaves ??= this.own.stay();
    let drop = () => {};
    let tries = 0;
    const asks = () => {
      const mine = ++tries;
      const over = (why: string) => {
        clearTimeout(silent);
        if (mine === 1) return asks();
        this.rests();
        fails(why);
      };
      const silent = setTimeout(() => {
        drop();
        over("It says nothing");
      }, SILENT);
      const stops = this.own.ask(
        job,
        (made: LandMade) => {
          clearTimeout(silent);
          hears(made);
        },
        over,
      );
      // Where the browser starts no worker it is over already, and the second try has its own.
      if (mine !== tries) return;
      drop = () => {
        clearTimeout(silent);
        stops();
      };
    };
    asks();
    return () => drop();
  }

  rests() {
    this.leaves?.();
    this.leaves = null;
    this.own.plays();
  }
}

/** The ones of this page. */
export const helper = new Helper();
export const landHelper = new LandHelper();
