/** A side of a die, for in a line of text or on a button. */
const [A, B, C] = [6, 12, 18] as const;
const SPOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[B, B]],
  2: [
    [A, A],
    [C, C],
  ],
  3: [
    [A, A],
    [B, B],
    [C, C],
  ],
  4: [
    [A, A],
    [C, C],
    [A, C],
    [C, A],
  ],
  5: [
    [A, A],
    [C, C],
    [A, C],
    [C, A],
    [B, B],
  ],
  6: [
    [A, A],
    [A, B],
    [A, C],
    [C, A],
    [C, B],
    [C, C],
  ],
};
export function Face({ eyes }: { eyes: number }) {
  return (
    <svg className="dm-face" viewBox="0 0 24 24" role="img" aria-label={`${eyes}`}>
      <rect width="24" height="24" rx="4.5" fill="#fbf4e2" stroke="#cbbd9b" strokeWidth="1" />
      {(SPOTS[eyes] ?? []).map(([x, y]) => (
        <circle key={`${x}.${y}`} cx={x} cy={y} r="2.5" fill="#231a14" />
      ))}
    </svg>
  );
}
