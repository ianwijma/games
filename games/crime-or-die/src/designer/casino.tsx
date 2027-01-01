/**
 * What is on the screen of who sits down in a casino: the machine or the table they play at. The upper part of the screen, or
 * the left one, stays the city. What comes of a bet the owner's device draws; here it is only shown. See
 * docs/crime-or-die/casino.md.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import type { TableView } from "../casino/table";
import { mixer } from "../sound/mixer";
import { type CasinoProps, sumText } from "./casinoparts";
import { Key, usePad } from "./ownkeys";
import type { Panel } from "./panel";
import { PANELS } from "./panels";
import { Party } from "./party";
import { gained } from "./winwords";
// In this order: what is in the last one wins, because it is about a wide and a low screen.
import "./casino.css";
import "./party.css";
import "./casinoparts.css";
import "./casinoeyes.css";
import "./casinowide.css";
import "./arcade.css";

/** Each line of the list has the view of its own game: the compiler sees to that there. */
const panelOf = (table: TableView) => PANELS[table.game] as Panel<TableView>;

export function Casino(props: CasinoProps) {
  const { table, covers, name, keys, leave } = props;
  // Without a table the owner's device did not say yet how it stands. Then nobody can win something either.
  const { Show = null, header: Beside, party = gained } = table ? panelOf(table) : {};
  const panel = useRef<HTMLElement>(null);
  const pad = usePad();
  useEffect(() => mixer.ready(), []);
  useLayoutEffect(() => {
    const el = panel.current;
    const whole = el?.parentElement;
    if (!el || !whole) return;
    const measure = () => {
      const [own, all] = [el.getBoundingClientRect(), whole.getBoundingClientRect()];
      // Over the whole width it lies below the picture, and otherwise beside it.
      if (own.width > all.width * 0.7) covers(0, own.height / all.height);
      else covers((all.right - own.left) / all.width, 0);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    watch.observe(whole);
    return () => {
      watch.disconnect();
      covers(0, 0);
    };
  }, [covers]);
  return (
    <section className="cod-casino" ref={panel} aria-label={name}>
      {Beside !== "none" && (
        <header>
          <h2>{name}</h2>
          {table && Beside && <Beside table={table} />}
        </header>
      )}
      {table && Show ? <Show {...props} table={table} /> : <p role="status">One moment</p>}
      {party !== "own" && <Party table={table} says={party} />}
      <footer>
        <button type="button" onClick={leave}>
          {(keys || pad) && <Key does={pad ? "leave" : "use"} />} Stand up
        </button>
        {table && (
          <p data-won={table.sum > 0 || undefined} data-lost={table.sum < 0 || undefined}>
            Here so far <b>{sumText(table.sum)}</b>
          </p>
        )}
      </footer>
    </section>
  );
}
