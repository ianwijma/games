/**
 * For tests: one short code for all that a drawing asks for, so a pin can say that something is still drawn as it was. What counts is every
 * box, its place, its height, its colour and its pattern, in their order. To the millimetre, so the last bit of a sine never matters.
 */
import { hashText } from "../map/num";
import { Solids } from "./solids";

export class Calls extends Solids {
  readonly calls: string[] = [];
  private tells(what: string, all: readonly unknown[]) {
    const mm = (_: string, v: unknown) =>
      typeof v === "number" ? Math.round(v * 1000) / 1000 + 0 : v;
    this.calls.push(`${what} ${JSON.stringify(all, mm)}`);
  }
  override at(...all: Parameters<Solids["at"]>): this {
    this.tells("at", all);
    return super.at(...all);
  }
  override box(...all: Parameters<Solids["box"]>) {
    this.tells("box", all);
    super.box(...all);
  }
  override round(...all: Parameters<Solids["round"]>) {
    this.tells("round", all);
    super.round(...all);
  }
  override beam(...all: Parameters<Solids["beam"]>) {
    this.tells("beam", all);
    super.beam(...all);
  }
  override gable(...all: Parameters<Solids["gable"]>) {
    this.tells("gable", all);
    super.gable(...all);
  }
  override heap(...all: Parameters<Solids["heap"]>) {
    this.tells("heap", all);
    super.heap(...all);
  }
}

/** How many calls a drawing takes in all these states together, and a code for them. */
export function codeOfStates(states: number, draw: (s: Calls, state: number) => void): string {
  const s = new Calls();
  for (let k = 0; k < states; k++) draw(s, k);
  return `${s.calls.length} ${hashText(s.calls.join("\n")).toString(36)}`;
}

/** One of a list, by the number of a state. Lists of other lengths get through all that can be together. */
export const nth = <T>(k: number, ...of: readonly T[]): T => of[k % of.length] as T;
