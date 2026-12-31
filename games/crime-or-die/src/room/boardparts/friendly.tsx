/** Friendly fire goes on or off while they play: everybody has to know at once. */
import { useEffect, useRef, useState } from "react";
import type { BoardNow, BoardPart } from "../boardpart";

function Says({ head, inside }: BoardNow) {
  const friendly = head?.friendly ?? true;
  const [rule, setRule] = useState<{ friendly: boolean; times: number } | null>(null);
  const before = useRef<boolean | null>(null);
  useEffect(() => {
    if (!inside) return;
    if (before.current !== null && before.current !== friendly) {
      setRule((old) => ({ friendly, times: (old?.times ?? 0) + 1 }));
    }
    before.current = friendly;
  }, [inside, friendly]);
  if (!rule) return null;
  return (
    // Another time is another label, so it comes up again.
    <p className="cod-room-rule" key={rule.times} role="status">
      <strong>Friendly fire is {rule.friendly ? "on" : "off"}</strong>
      <span>{rule.friendly ? "You can hurt each other" : "You cannot hurt each other"}</span>
    </p>
  );
}
export const friendlyFire: BoardPart = { id: "friendly fire", Show: Says };
