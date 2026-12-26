/** What a shop sells, for who stands at its till: the name, the price, and what it does for you (feedback 214). */
import type { ReactElement } from "react";
import { STEPS } from "../play/upgrades";
import type { Goods } from "../shops/kinds";
import { type Buyer, doesFor, type Use, type UseIcon } from "../shops/uses";
import { keyOf } from "./flick";

const ICONS: Record<UseIcon, ReactElement> = {
  health: (
    <path d="M12 21C5 15.400 2.500 12 2.500 8.300a4.900 4.900 0 0 1 9.500-1.700 4.900 4.900 0 0 1 9.500 1.700C21.500 12 19 15.400 12 21z" />
  ),
  armour: <path d="M12 2.500 20 5v6.500c0 5-3.400 8.300-8 10-4.600-1.700-8-5-8-10V5z" />,
  gun: <path d="M3 6.500h17a1 1 0 0 1 1 1v4h-9l-1 2.600H9.200L7.800 20H3.400l1.800-8.500H3z" />,
  look: (
    <path d="M8 3h2.200a1.800 1.800 0 0 0 3.600 0H16l5.500 3.500-2 4-2-1V21h-11V9.500l-2 1-2-4z" />
  ),
  speed: <path d="M13.500 2 5 13.500h5.500L9 22l9.500-12H13z" />,
  car: (
    <path d="M6 5h12l2.400 5.400A2 2 0 0 1 21.500 12v6h-3v-2h-13v2h-3v-6a2 2 0 0 1 1.100-1.600zm1.300 2-1.300 3h12l-1.300-3zM6.500 14a1.200 1.200 0 1 0 0-2.400 1.200 1.200 0 0 0 0 2.400zm11 0a1.200 1.200 0 1 0 0-2.400 1.200 1.200 0 0 0 0 2.400z" />
  ),
  key: (
    <path d="M8 3a5.500 5.500 0 0 1 5.300 7H22v4h-2.500v3h-4v-3h-2.200A5.500 5.500 0 1 1 8 3zm0 3.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
  ),
  team: (
    <path d="M8 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm8.500 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1.500 20c0-4 2.500-7 6.500-7s6.500 3 6.500 7zm14.500 0c0-2.700-.8-5-2.300-6.700.8-.2 1.700-.3 2.800-.3 3.500 0 6 2.800 6 7z" />
  ),
  bag: (
    <path d="M8 2.500h8l-1.600 4.200c4 1.700 6.600 5.600 6.600 9.400 0 3.700-3.200 5.400-9 5.400s-9-1.700-9-5.400c0-3.800 2.600-7.700 6.600-9.400z" />
  ),
  fun: (
    <path d="m12 2.500 2.900 6.300 6.800.8-5 4.700 1.300 6.800-6-3.400-6 3.400 1.300-6.800-5-4.700 6.800-.8z" />
  ),
};

export type Offered = Goods & { use: Use | null };
/** Everything on sale, with what it does for whoever stands there now. */
export const offered = (goods: readonly Goods[], who: Buyer): Offered[] =>
  // Of an upgrade that cannot get any better they still want to know what it does, and of their car where it is.
  goods.map((g) => ({ ...g, use: g.theirs && !g.up && !g.tells ? null : doesFor(g, who) }));

/** How far an upgrade is: a dot for every step, and a full one for what they have. */
function Steps({ done }: { done: number }) {
  return (
    <i className="cod-steps" role="img" aria-label={`${done} of ${STEPS} bought`}>
      {Array.from({ length: STEPS }, (_, k) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a dot has nothing else
        <i key={k} data-on={k < done || undefined} />
      ))}
    </i>
  );
}

export function GoodsList({
  goods,
  score,
  keys,
  buy,
}: {
  goods: readonly Offered[];
  /** What they have on them. */
  score: number;
  /** They have a keyboard, so every line shows its number. */
  keys: boolean;
  buy: (n: number) => void;
}) {
  return (
    <ul className="cod-play-goods" aria-label="For sale">
      {goods.map((g, i) => (
        <li key={g.name}>
          <button
            type="button"
            disabled={g.price > score || g.theirs || g.soon}
            onClick={() => buy(i)}
          >
            <span>
              {keys && keyOf(i) && <kbd>{keyOf(i)}</kbd>} {g.name}
              {(g.up || g.steps !== undefined) && (
                <Steps done={g.theirs ? STEPS : (g.steps ?? (g.up?.step ?? 1) - 1)} />
              )}
            </span>{" "}
            {g.does !== "floor" && (
              <b>
                {g.theirs
                  ? g.up || g.steps !== undefined
                    ? "Done"
                    : "Yours"
                  : g.gives
                    ? `+$${g.gives.toLocaleString("en")}`
                    : g.price === 0
                      ? "Take"
                      : `$${g.price.toLocaleString("en")}`}
              </b>
            )}
            {g.use && (
              <small data-idle={g.use.idle || undefined} data-use={g.use.icon}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {ICONS[g.use.icon]}
                </svg>
                {g.use.text}
              </small>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
