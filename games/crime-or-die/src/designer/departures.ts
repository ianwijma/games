/** The signs of trams and trains: what comes here, and where the one they are in stops next. */

/** "now", "40 s", "3 min". */
export const waitText = (seconds: number) =>
  seconds < 1
    ? "now"
    : seconds < 60
      ? `${Math.ceil(seconds)} s`
      : `${Math.round(seconds / 60)} min`;
