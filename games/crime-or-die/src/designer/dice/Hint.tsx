/**
 * A few words for who is new at a table with dice or with cards that bend: they point at the thing they are about, and never come
 * back once it was done.
 */
import { type CSSProperties, type ReactNode, useCallback, useState } from "react";

/** Those of `all` that somebody had written down. */
export function readKnown<News extends string>(text: string | null, all: readonly News[]): News[] {
  try {
    const kept: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(kept) ? all.filter((one) => kept.includes(one)) : [];
  } catch {
    // Somebody else wrote there.
    return [];
  }
}
/** What somebody knows already. This browser keeps it under the name `kept`, for all tables of that kind together. */
export function useKnows<News extends string>(kept: string, all: readonly News[]) {
  const [knows, setKnows] = useState((): readonly News[] => {
    try {
      return readKnown(localStorage.getItem(kept), all);
    } catch {
      // A private window: then everybody is new.
      return [];
    }
  });
  const learn = useCallback(
    (...some: News[]) => {
      setKnows((was) => {
        const fresh = some.filter((one) => !was.includes(one));
        if (fresh.length === 0) return was;
        const next = [...was, ...fresh];
        try {
          localStorage.setItem(kept, JSON.stringify(next));
        } catch {
          // Then it counts until the page closes.
        }
        return next;
      });
    },
    [kept],
  );
  return { knows, learn };
}

/** Half of the widest that it is, and how far it stays from the edge of the picture, in pixels. */
const [HALF, EDGE] = [132, 6] as const;
/** `at`: what it points at, in pixels of a picture that is so `wide`. `gap`: how far it stays away from the middle of that. */
export function Hint({
  news,
  at,
  gap,
  wide,
  below = false,
  onOk,
  children,
}: {
  news: string;
  at: { x: number; y: number };
  gap: number;
  wide: number;
  below?: boolean;
  /** With it there is a button that says it is clear. */
  onOk?: () => void;
  children: ReactNode;
}) {
  const half = Math.min(HALF, wide / 2 - EDGE);
  const left = Math.max(half + EDGE, Math.min(wide - half - EDGE, at.x));
  const style = {
    ...{ left, top: below ? at.y + gap : at.y - gap, width: half * 2 },
    "--tip": `${at.x - left + half}px`,
  } as CSSProperties;
  return (
    <div
      className="cod-dice-hint"
      key={news}
      data-news={news}
      data-below={below || undefined}
      style={style}
    >
      <p>{children}</p>
      {onOk && (
        <button type="button" onClick={onOk}>
          OK
        </button>
      )}
    </div>
  );
}
