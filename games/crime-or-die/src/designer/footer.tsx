/** The buttons at the bottom of the screen while somebody plays. */
import type { MouseEvent, PointerEvent } from "react";
import { armOf } from "../people/arms";
import { type Action, actionsOf, keysOf, wanted } from "../play/actions";
import type { Does } from "../play/keys";
import type { World } from "../play/world";
import { ActionWheel } from "./actionwheel";
import { WeaponWheel } from "./gunwheel";
import { HitButton } from "./hit";
import type { Input } from "./input";
import { Key, wordFor } from "./ownkeys";
import type { Seen } from "./seen";
import { isAwake } from "./vitals";
import { Ammo } from "./wheel";

/** The order of the buttons with words, for who has keys. The one they need most is closest to the corner. */
const ORDER: Action["place"][] = ["transit", "deal", "machine", "friend", "pick up", "vehicle"];
/** Dropping your bag is always possible, so it is no button but only a key, beside the cash. */
function wordsOf(all: readonly Action[]): (Action & { does: Does | null })[] {
  const keys = keysOf(all, (does) => wordFor(does) !== null);
  return all
    .map((a, i) => ({ ...a, does: keys[i] ?? null }))
    .filter((a) => a.place !== "put down")
    .sort((a, b) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place))
    .flatMap(({ does, more, ...a }) =>
      more ? more.map((o, i) => ({ ...a, ...o, does: i === 0 ? does : null })) : [{ ...a, does }],
    );
}

/** For a button that counts as long as somebody holds it. */
const hold = (what: { current: boolean }) => ({
  onPointerDown: (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    what.current = true;
  },
  onPointerUp: () => {
    what.current = false;
  },
  onPointerCancel: () => {
    what.current = false;
  },
  onContextMenu: (e: MouseEvent) => e.preventDefault(),
});

export function Footer({
  seen,
  world,
  fingers,
  input: { hand, special, horn, helps, arms, thumb },
}: {
  /** Null before the first look at the game. The footer is there already, with nothing in it. */
  seen: Seen | null;
  world: World | null;
  fingers: boolean;
  input: Input;
}) {
  const inCar = seen?.car !== null && seen !== null;
  /** What the big button says at the wheel. */
  const stops = seen?.floats ? "Brake" : "Hand­brake";
  const { vitals } = seen ?? {};
  const holds = vitals?.holds ?? null;
  const awake = isAwake(vitals);
  /** On their own feet, with their hands free. */
  const walks = seen !== null && !inCar && !seen.working && awake;
  /** In a car the button to shoot is there with a gun, and small for who drives. */
  const leans = seen?.leans === true;
  const armed = walks || leans;
  /** The big button has another job than hitting. */
  const other =
    fingers && !seen?.along && awake && (!walks || holds !== null || seen.fence !== null);
  const swap = (group: number) => world?.fight.swap(group);
  /** Does what they want most, as it is at this moment. */
  const most = () => {
    const a = world && wanted(actionsOf(world));
    a?.act();
    return Boolean(a);
  };
  return (
    <footer data-thumbs={fingers || undefined}>
      {vitals?.gown && !vitals.bed && (
        <button type="button" onClick={() => world?.discharge()}>
          {!fingers && <Key does="leave" />} Go outside
        </button>
      )}
      {!fingers && holds && (
        <button type="button" className="cod-play-help" {...hold(helps)}>
          <i style={{ scale: `${holds.part} 1` }} />
          <Key does="use" /> <span>{holds.label}</span>
        </button>
      )}
      {fingers && seen?.horn && awake && (
        <button type="button" className="cod-play-held" {...hold(horn)}>
          Horn
        </button>
      )}
      {/* It is on the wheel too. But whoever forgets it finds their boat somewhere else. */}
      {fingers &&
        awake &&
        seen?.actions
          .filter((a) => a.sign === "anchor")
          .map(({ short, act }) => (
            <button key="anchor" type="button" className="cod-play-held" onClick={act}>
              {short}
            </button>
          ))}
      {fingers && seen?.lamps && awake && (
        <button type="button" className="cod-play-held" onClick={() => world?.dims()}>
          {seen.lamps === "on" ? "Lamps off" : "Lamps on"}
        </button>
      )}
      {seen?.special && (
        <button type="button" className="cod-play-held" {...hold(special)}>
          {!fingers && <Key does="special" />} {seen.special}
        </button>
      )}
      {/* With thumbs all of these are on the wheel (row 341). */}
      {!fingers &&
        wordsOf(seen?.actions ?? []).map(({ does, sign, label, off, act }) => (
          <button key={label} type="button" data-sign={sign} disabled={off} onClick={act}>
            {does && <Key does={does} />} {label}
          </button>
        ))}
      {!fingers && seen?.fence && (
        <button type="button" onClick={() => world?.climbOver()}>
          <Key does="hand" /> {seen.fence}
        </button>
      )}
      {/* These stay together, so whatever comes up beside them never moves them from under a thumb. */}
      <div className="cod-play-thumb">
        {seen && awake && !seen.law.cuffs && !(fingers && seen.sinking) && (
          <div className="cod-play-hands">
            {armed && (!fingers || seen.left !== null || seen.loads !== null) && (
              <Ammo
                armed={seen.weapons.armed}
                {...{ left: seen.left, clicks: seen.clicks, loads: seen.loads }}
              />
            )}
            {fingers ? (
              <ActionWheel {...{ swap, weapons: seen.weapons }} actions={seen.actions} tap={most} />
            ) : (
              <WeaponWheel
                {...{ swap, weapons: seen.weapons }}
                take={(n) => world?.fight.take(n)}
                handle={arms}
              />
            )}
          </div>
        )}
        {fingers && armed && !holds && !seen.fence && (
          <HitButton
            arm={armOf(seen.weapons.armed)}
            idle={seen.idle}
            thumb={thumb}
            small={leans && !seen.along}
          />
        )}
        {fingers && seen?.sinking && (
          // Right under the thumb that was on the brake, also for who sits beside the driver.
          <button
            type="button"
            key="out"
            className="cod-play-main"
            data-help
            onPointerDown={() => world?.leave()}
          >
            <span>Get out</span>
          </button>
        )}
        {other && !seen?.sinking && (
          // Another job is another button, so a thumb that is still down does not run on.
          <button
            type="button"
            key={holds ? "help" : "main"}
            className="cod-play-main"
            data-help={holds !== null || undefined}
            {...hold(holds ? helps : hand)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              if (holds) helps.current = true;
              // Before a fence it climbs, and does not run on as well.
              else if (!world?.climbOver()) hand.current = true;
            }}
          >
            {holds && <i style={{ scale: `1 ${holds.part}` }} />}
            <span>
              {holds?.short ?? (inCar ? stops : seen?.working ? "Lower" : (seen?.fence ?? "Climb"))}
            </span>
          </button>
        )}
      </div>
    </footer>
  );
}
