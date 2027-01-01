/**
 * The clock of the city on a player's page. Messages come in unevenly, but the picture has to move evenly.
 * So the page shows the city a bit late: late enough that the next message is nearly always there already.
 * Where something is between two of them: `play/track.ts`.
 */

/** Seconds the picture is behind the owner's device: two messages, and a bit for one that is slow. */
export const LATE = 0.14;
/** Seconds past the last message that things still move on by themselves. After that all stands still. */
export const BEYOND = 0.25;

export class Tempo {
  /** Seconds the city's clock is ahead of the one of this device, as the quickest messages say. */
  private lead = Number.NaN;
  private newest = Number.NEGATIVE_INFINITY;
  private shown = Number.NEGATIVE_INFINITY;

  /** A message from this moment in the city came in. `local` in seconds. */
  heard(moment: number, local: number) {
    const lead = moment - local;
    this.newest = Math.max(this.newest, moment);
    // The quickest one says most. Slower ones only count bit by bit, or every hiccup would be felt.
    if (Number.isNaN(this.lead) || Math.abs(lead - this.lead) > 1) this.lead = lead;
    else this.lead += (lead - this.lead) * (lead > this.lead ? 0.25 : 0.01);
  }

  /** The moment to show now. It never goes back, but for a new start. */
  now(local: number): number {
    if (Number.isNaN(this.lead)) return Number.NaN;
    const goal = Math.min(local + this.lead - LATE, this.newest + BEYOND);
    if (goal > this.shown || goal < this.shown - 1) this.shown = goal;
    return this.shown;
  }
  clear() {
    this.lead = Number.NaN;
    this.newest = Number.NEGATIVE_INFINITY;
    this.shown = Number.NEGATIVE_INFINITY;
  }
}
