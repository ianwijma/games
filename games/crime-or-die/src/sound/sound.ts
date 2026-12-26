/** What a sound is, for all lists of them. */
export interface Sound {
  /** How loud it is right beside you, from 0 to 1. */
  loud: number;
  /** It goes round and round until somebody stops it. */
  round: boolean;
  /** Makes it, as samples: see `RATE` in `dsp.ts`. Always the same. */
  make: () => Float32Array;
}
export type Bank = Readonly<Record<string, Sound>>;

export const once = (loud: number, make: Sound["make"]): Sound => ({ loud, make, round: false });
export const round = (loud: number, make: Sound["make"]): Sound => ({ loud, make, round: true });
