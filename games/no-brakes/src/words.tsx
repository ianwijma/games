/** Numbers as somebody says them, and a bar for how far something is. */
export const big = (n: number): string => n.toLocaleString("en");
export const far = (metres: number): string =>
  metres < 1000
    ? `${Math.round(metres)} m`
    : `${(metres / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} km`;

export function Bar({ part }: { part: number }) {
  const full = Math.max(0, Math.min(1, part));
  return (
    <span className="nb-bar" aria-hidden="true">
      <span className="nb-full" style={{ transform: `scaleX(${full})` }} />
    </span>
  );
}
