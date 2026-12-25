/**
 * What is on the screen of who sits down in a casino: the machine or the table they play at. The upper part of the screen, or
 * the left one, stays the city. What comes of a bet the owner's device draws; here it is only shown. See
 * docs/crime-or-die/casino.md.
 */
import { useLayoutEffect, useRef } from "react";
import { Blackjack } from "./blackjack";
import { type CasinoProps, dollars, sumText } from "./casinoparts";
import { Slots } from "./slots";
import "./casino.css";

/** The game itself. Null: the owner's device did not say yet how it stands. */
function Game(props: CasinoProps) {
  const { table } = props;
  switch (table?.game) {
    case "slots":
      return <Slots {...props} table={table} />;
    case "blackjack":
      return <Blackjack {...props} table={table} />;
    default:
      return <p role="status">One moment</p>;
  }
}

export function Casino(props: CasinoProps) {
  const { table, covers, name, keys, leave } = props;
  const panel = useRef<HTMLElement>(null);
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
      <header>
        <h2>{name}</h2>
        {table && (
          <p>
            In the house <b>{dollars(table.purse)}</b>
          </p>
        )}
      </header>
      <Game {...props} />
      <footer>
        <button type="button" onClick={leave}>
          {keys && <kbd>E</kbd>} Stand up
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
