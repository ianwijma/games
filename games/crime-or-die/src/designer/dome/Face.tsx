/** A side of a die, for on a button and on the cloth. */
const [A, B, C] = [6.5, 12, 17.5] as const;
const SPOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = (() => {
  const [left, right] = [
    [A, C],
    [C, A],
  ] as const;
  const [low, high] = [
    [A, A],
    [C, C],
  ] as const;
  const middle = [B, B] as const;
  return {
    ...{ 1: [middle], 2: [left, right], 3: [left, middle, right] },
    ...{ 4: [left, right, low, high], 5: [left, right, low, high, middle] },
    6: [left, right, low, high, [A, B], [C, B]],
  };
})();
export const Face = ({ eyes }: { eyes: number }) => (
  <svg className="cod-dome-face" viewBox="0 0 24 24" role="img" aria-label={`${eyes}`}>
    <rect
      x="1"
      y="1"
      width="22"
      height="22"
      rx="4"
      fill="#fbf4e4"
      stroke="#17101f"
      strokeWidth="2"
    />
    {(SPOTS[eyes] ?? []).map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="2.4" fill="#17101f" />
    ))}
  </svg>
);
