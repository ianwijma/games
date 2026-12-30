/** "now", "40 s", "3 min". */
export const waitText = (seconds: number) =>
  seconds < 1
    ? "now"
    : seconds < 60
      ? `${Math.ceil(seconds)} s`
      : `${Math.round(seconds / 60)} min`;
