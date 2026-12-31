/** What they have on them, and what the team has in the bank. */
import type { DayNow } from "../play/daynow";

/** What the team has in the bank of what it needs, and behind that what this player still has on them. */
export function Quota({ cash, day: { banked, quota } }: { cash: number; day: DayNow }) {
  const part = (n: number) => `${Math.min(100, (n / Math.max(1, quota)) * 100)}%`;
  const made = banked >= quota;
  return (
    <span className="cod-quota" data-made={made || undefined}>
      <small>
        {made ? "Made" : "Bank"} <b>{banked.toLocaleString("en")}</b> / {quota.toLocaleString("en")}
      </small>
      <i>
        <i style={{ width: part(banked + cash) }} />
        <i style={{ width: part(banked) }} />
      </i>
    </span>
  );
}
