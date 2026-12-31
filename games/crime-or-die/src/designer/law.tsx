/**
 * What the screen says about the police: somebody calls them, an officer has you, you lost them, or you sit in the back of
 * their car. The lights are in `heat.tsx`, and the circle is in `minimap.tsx`. See docs/crime-or-die/police.md.
 */
import { CALL, LASTS, type Law, PAYS } from "../play/law";
import type { Alarm } from "../play/security";
import { Key } from "./ownkeys";

/** They closed a bridge, spikes in the tyres, the helicopter has somebody in its light, heat 5, heat 6, and one that shoots. */
export type News = "bridge" | "flat" | "air" | "pays" | "army" | "guns";
const SAYS: Record<News, readonly [title: string, more: string]> = {
  bridge: ["They closed a bridge", "The red sign on your map"],
  flat: ["Flat tyres", "Take another car, or find a garage"],
  air: ["The helicopter sees you", "Hide under a roof, or shoot it down"],
  pays: [`$${PAYS} every ${LASTS} seconds`, "For as long as they see you"],
  army: ["The army is coming", "Run when a red line points at you"],
  guns: ["An attack helicopter", "Keep running from the red ring"],
};

/** In a hospital, for whoever makes trouble there (feedback 268). */
const GUARDS: Record<Alarm, readonly [title: string, more: string]> = {
  after: ["Security is after you", "Get out, or fight back"],
  calls: ["They call for help", "More guards are coming"],
  police: ["They called the police", "Get out of here"],
};

/** What to do about it when they are about to be arrested: on foot, in a car, swimming and in a boat. */
const HELD = {
  walks: ["An officer has you!", "Run!"],
  drives: ["Drive off!", "They are at your door"],
  swims: ["An officer has you!", "Swim away!"],
  sails: ["Sail off!", "They lie beside you"],
} as const;

export interface LawSeen extends Law {
  /** How they get about, so holding on to them is about that. */
  by: keyof typeof HELD;
  /** The police gave up on them a moment ago. */
  lost: boolean;
  /** What happened a moment ago, and what the guards of a hospital did. */
  news: News | null;
  guards: Alarm | null;
  /** Caught, and about to wake up in a cell. */
  arrested: boolean;
  /** Whoever calls is off the screen: where at its edge, in pixels, and which way that is. */
  edge: { x: number; y: number; dir: number } | null;
  /** A ship close by burns and will explode. That matters more than any police. */
  ship: { left: number; aboard: boolean } | null;
}

/** Pixels that stay free at the edges of the screen: the top has the map and the cash, the bottom the buttons. */
const [TOP, SIDE, BOTTOM] = [150, 34, 250];
/** Where the phone of a caller comes at the edge. Null: they are in the picture, and there is one over their head. */
export function edgeOf(
  [x, y]: readonly [number, number],
  [wide, high]: readonly [number, number],
): LawSeen["edge"] {
  if (x > 0 && x < wide && y > 0 && y < high) return null;
  const [cx, cy] = [wide / 2, high / 2];
  const [dx, dy] = [x - cx, y - cy];
  // Straight towards them from the middle, until something is in the way.
  const across = (dx > 0 ? wide - SIDE - cx : cx - SIDE) / Math.max(1, Math.abs(dx));
  const down = (dy > 0 ? high - BOTTOM - cy : cy - TOP) / Math.max(1, Math.abs(dy));
  const part = Math.max(0.1, Math.min(across, down));
  return { x: cx + dx * part, y: cy + dy * part, dir: Math.atan2(dy, dx) };
}

const PHONE =
  "M6.6 3.2 9.4 8 7.4 9.9c1 2.6 4.1 5.7 6.7 6.7l1.9-2 4.8 2.8-.6 3.1c-.2.8-.9 1.3-1.7 1.2C10.6 21 3 13.4 2.3 5.5c-.1-.8.4-1.5 1.2-1.7z";

/** Whether `LawLine` says something now. Then whatever else would stand there has to wait. */
export const speaks = (law: LawSeen): boolean => {
  const { grip, caller, heat, lost, cuffs, arrested, news, guards, ship } = law;
  if (cuffs || arrested) return false;
  if (ship) return true;
  return grip > 0.05 || caller !== null || guards !== null || (heat > 0 ? news !== null : lost);
};

/** One line at a time: what matters most comes first. */
export function LawLine({ law }: { law: LawSeen }) {
  const { grip, caller, heat, lost, by, cuffs, arrested, edge, news, guards, ship } = law;
  if (cuffs || arrested) return null;
  if (ship) {
    const away = by === "swims" ? "Swim away from it" : "Get away from it";
    return (
      <p className="cod-law" data-kind="grip" role="alert">
        <strong>{ship.aboard ? "Jump off the ship!" : away}</strong>
        <span>It burns, and will explode</span>
        <i>
          <i style={{ scale: `${ship.left} 1` }} />
        </i>
      </p>
    );
  }
  if (grip > 0.05) {
    const [title, more] = HELD[by];
    return (
      <p className="cod-law" data-kind="grip" role="alert">
        <strong>{title}</strong>
        <span>{more}</span>
        <i>
          <i style={{ scale: `${Math.min(1, grip)} 1` }} />
        </i>
      </p>
    );
  }
  if (caller) {
    return (
      <>
        {edge && (
          <span className="cod-caller" style={{ translate: `${edge.x}px ${edge.y}px` }}>
            <i style={{ rotate: `${edge.dir}rad` }} />
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={PHONE} />
            </svg>
          </span>
        )}
        <p className="cod-law" data-kind="call" role="alert">
          <strong>Somebody calls the police</strong>
          <span>Stop them, or get away</span>
          <i>
            <i style={{ scale: `${1 - caller.left / CALL} 1` }} />
          </i>
        </p>
      </>
    );
  }
  if (guards) {
    const [title, more] = GUARDS[guards];
    return (
      <p className="cod-law" data-kind="guards" key={guards} role="alert">
        <strong>{title}</strong>
        <span>{more}</span>
      </p>
    );
  }
  if (news && heat > 0) {
    const [title, more] = SAYS[news];
    return (
      <p className="cod-law" data-kind={news === "pays" ? "pays" : "news"} role="status">
        <strong>{title}</strong>
        <span>{more}</span>
      </p>
    );
  }
  if (!lost || heat > 0) return null;
  return (
    <p className="cod-law" data-kind="lost" role="status">
      <strong>You lost them</strong>
    </p>
  );
}

/** In the back of a patrol car. */
export function Cuffed({ law, keys, yields }: { law: LawSeen; keys: boolean; yields: () => void }) {
  if (!law.cuffs || law.arrested) return null;
  return (
    <section className="cod-down cod-cuffed" aria-label="You are arrested">
      <p role="status">
        <strong>You are arrested</strong>
        <span>A friend can wreck this car before it is at the station</span>
      </p>
      <button type="button" onClick={yields}>
        {keys && <Key does="leave" />} Skip the ride
      </button>
    </section>
  );
}
