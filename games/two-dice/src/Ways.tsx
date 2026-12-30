import { DICE } from "./look";
import { SEVEN } from "./odds";
import { chanceOf } from "./words";

/** Where the spots of a side are, in a square of 12. */
const [A, B, C] = [3, 6, 9] as const;
const SPOTS: readonly (readonly (readonly [number, number])[])[] = [
  [[B, B]],
  [
    [A, C],
    [C, A],
  ],
  [
    [A, C],
    [B, B],
    [C, A],
  ],
  [
    [A, A],
    [A, C],
    [C, A],
    [C, C],
  ],
  [
    [A, A],
    [A, C],
    [B, B],
    [C, A],
    [C, C],
  ],
  [
    [A, A],
    [A, B],
    [A, C],
    [C, A],
    [C, B],
    [C, C],
  ],
];
const Side = ({ eyes, x }: { eyes: number; x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <rect width="12" height="12" rx="2.4" fill={DICE.colour} />
    {SPOTS[eyes - 1]?.map(([cx, cy]) => (
      <circle key={`${cx}.${cy}`} cx={cx} cy={cy} r="1.35" fill={DICE.spots} />
    ))}
  </g>
);

/** Every way in which two dice are this together. */
export const pairsOf = (sum: number): (readonly [number, number])[] =>
  [1, 2, 3, 4, 5, 6].flatMap((a) => (sum - a >= 1 && sum - a <= 6 ? [[a, sum - a] as const] : []));

/** Why a 7 comes first more often: all the ways to throw it, above those of the number. */
export function Ways({ point }: { point: number }) {
  const first = Math.round(chanceOf(SEVEN, point));
  return (
    <div className="td-ways">
      {(
        [
          [7, first],
          [point, 100 - first],
        ] as const
      ).map(([sum, often]) => {
        const pairs = pairsOf(sum);
        return (
          <p key={sum} data-seven={sum === 7 || undefined}>
            <b>{sum}</b>
            <svg viewBox="0 0 192 12" aria-hidden="true">
              {pairs.map(([a, b], k) => (
                <g key={a} transform={`translate(${k * 32.4} 0)`}>
                  <Side eyes={a} x={0} />
                  <Side eyes={b} x={13} />
                </g>
              ))}
            </svg>
            <span className="sr-only">{`${pairs.length} ways,`}</span>
            <span>{`${often}%`}</span>
          </p>
        );
      })}
    </div>
  );
}
