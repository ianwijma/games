/**
 * The app with the cars that somebody wants today: what each looks like, what it pays, and about where one is parked (row 74). The sheet of these
 * cards is `room/wanted.css`, because the hit list wears it too: `room/apps.tsx` loads it.
 */
import { useEffect, useState } from "react";
import { Picture } from "../../designer/carpicture";
import { moneyText } from "../../designer/moneytext";
import type { Goal } from "../../play/goal";
import { labelOf } from "../../play/models";
import { farText } from "../../play/placewords";
import { raised } from "../../play/upgrades";
import type { RoomPage } from "../../room/page";
import type { Wanted, WantedCar } from "./types";

export function WantedCars({
  wanted,
  better,
  page,
  lead,
}: {
  wanted: Wanted;
  /** How many times the team made better deals with who buys cars. */
  better: number;
  page: RoomPage | null;
  lead: (goal: Goal) => void;
}) {
  // How far it is changes while they look.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const { x = 0, y = 0 } = page?.world?.hero ?? {};
  const far = (c: WantedCar) => Math.hypot(c.x - x, c.y - y);
  // What is sold goes to the end.
  const list = [...wanted.cars].sort((a, b) => Number(a.sold) - Number(b.sold) || far(a) - far(b));
  if (list.length === 0) return <p>Nobody wants anything now. Look again in a moment.</p>;
  return (
    <div className="cod-wants">
      <p>
        Bring one to any chop shop, to the garage of a safehouse, or to the crane in the harbour.
        Each pays once. Dents cost money.
      </p>
      {list.map((c) => (
        <article key={c.name} data-sold={c.sold || undefined}>
          <Picture name={c.name} colour={c.colour} />
          <div>
            <h3>{labelOf(c.name)}</h3>
            <b>{c.sold ? "Sold" : moneyText(raised(c.price, better))}</b>
          </div>
          {!c.sold && (
            <>
              <p>
                One is parked in <strong>{c.area}</strong>, {farText(far(c))} away.
              </p>
              <button
                type="button"
                onClick={() => lead({ x: c.x, y: c.y, name: `${labelOf(c.name)}, around here` })}
              >
                Show me the way
              </button>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
