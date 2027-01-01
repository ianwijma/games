/** What everybody has to know at a moment of the day, one line at a time. What else happens in the city stands at the same place. */
import type { PlayerId } from "@games/game";
import { useEffect, useRef, useState } from "react";
import { clockOf } from "../../designer/clock";
import { moneyText } from "../../designer/moneytext";
import { EVENING, isWaiting, LAST_CALL, type Run } from "../../play/run";
import type { Notice, Says } from "../../room/boardpart";
import type { RoomPage } from "../../room/page";
import { whoFirst } from "./app-words";

/** Milliseconds between two looks at the clock, and seconds until it says again that everybody sees their cash. */
const [LOOK, QUIET] = [400, 60];

/**
 * What everybody has to know at that moment. What the day says by itself is here: it begins, it is almost over, everybody sees their cash.
 * `says`: what the parts of the screen say of something that happened, such as that somebody was at the bank.
 */
export function useNotices(
  page: RoomPage | null,
  run: Run | null,
  nameOf: (id: PlayerId) => string,
  says: Says,
): Notice | null {
  const [notice, setNotice] = useState<Notice | null>(null);
  const now = useRef({ run, nameOf });
  now.current = { run, nameOf };
  useEffect(() => {
    if (!page) return;
    page.onNews = (news) => {
      // Of an event that nobody knows nothing comes, also when it is called `constructor`.
      if (!Object.hasOwn(says, news.k)) return;
      const { run, nameOf } = now.current;
      const name = (id: PlayerId) => (id === page.me ? "You" : nameOf(id));
      // The one with the name of an event gets that event. TypeScript only knows that when it knows which one it is.
      const notice = says[news.k]?.(news as never, { page, run, name });
      if (notice) setNotice(notice);
    };
    return () => {
      page.onNews = null;
    };
  }, [page, says]);
  // That the quota is there says a card of the phone: see `hud-message.tsx`.
  const { day = 0, phase = null, quota = 0 } = run ?? {};
  const waits = run !== null && isWaiting(run);
  const alone = (run?.crew ?? 1) < 2;
  useEffect(() => {
    if (phase !== "day") return;
    if (waits) {
      const about = `The clock starts ${whoFirst(alone ? 1 : 2)}`;
      setNotice({ key: `morning ${day}`, title: `Day ${day}`, about });
      return;
    }
    const about = `Bring ${moneyText(quota)} to the bank before ${clockOf(EVENING)}`;
    setNotice({ key: `day ${day}`, title: `Day ${day} begins`, about });
  }, [phase, day, quota, waits, alone]);
  const { banked = 0 } = run?.report ?? {};
  useEffect(() => {
    if (phase !== "night") return;
    const about = `${moneyText(banked)} in the bank. Go shopping!`;
    setNotice({ key: `night ${day}`, title: `Day ${day} done`, about });
  }, [phase, day, banked]);
  useEffect(() => {
    if (!page || phase !== "day") return;
    // Once every time their bag gets too full. Not again for a few dollars more or less.
    let [before, last] = [page.world?.loaded === true, Number.NEGATIVE_INFINITY];
    const timer = setInterval(() => {
      const { world } = page;
      const full = world?.loaded === true;
      if (full && !before && page.now - last > QUIET) {
        last = page.now;
        const about = "On foot the police see you sooner. Drive, or go to a bank";
        setNotice({ key: `full ${last.toFixed(0)}`, title: "Everybody sees your cash", about });
      }
      before = full;
    }, LOOK);
    return () => clearInterval(timer);
  }, [page, phase]);
  useEffect(() => {
    if (!page || phase !== "day") return;
    let said = false;
    const timer = setInterval(() => {
      const { run: r } = now.current;
      if (!r || said || isWaiting(r) || !(r.until - page.now <= LAST_CALL)) return;
      said = true;
      const about = "What is not in the bank by then is lost";
      // Whoever comes in for the last half minute sees it on the clock.
      if (r.until - page.now < LAST_CALL - 30) return;
      setNotice({ key: `late ${r.day}`, title: "Two minutes left", about });
    }, LOOK);
    return () => clearInterval(timer);
  }, [page, phase]);
  return phase === null || phase === "day" || phase === "night" ? notice : null;
}
