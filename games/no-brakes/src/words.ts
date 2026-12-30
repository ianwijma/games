/** A distance as somebody says it. */
export const far = (metres: number): string =>
  metres < 1000
    ? `${Math.round(metres)} m`
    : `${(metres / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} km`;
