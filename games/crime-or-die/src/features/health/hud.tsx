/**
 * What somebody sees who cannot get up, who is brought away and who wakes up in a bed, as parts of the screen. The bill that they get on
 * the way: `hud-bill.tsx`. How they are doing, as the whole screen knows it, and the bar at the top: `designer/vitals.tsx`.
 */
import { Key } from "../../designer/ownkeys";
import type { HudNow, HudPart } from "../../designer/part";
import type { Vitals } from "../../designer/vitals";
import { BLACK } from "../../people/health";
import { Bill } from "./hud-bill";
import "./hud.css";

/** Seconds before they wake up that their eyes close. That takes half a second, and then the bill is there. */
const CLOSES = BLACK + 0.5;
/** It gets black while they are brought away, and light again where they wake up (feedback 189). */
function Eyes({ v }: { v: Vitals }) {
  if (v.condition === "gone") {
    return <div className="cod-eyes" data-shut={v.left < CLOSES || undefined} aria-hidden="true" />;
  }
  // Every time is another one, so it begins again.
  return v.woke > 0 && <div className="cod-eyes" data-opens key={v.woke} aria-hidden="true" />;
}

/** The police keep it. Otherwise the bag still lies where they fell, and they can go back for it (row 342). */
const lostText = ({ lost, kept }: Vitals): string => {
  const much = `$${lost.toLocaleString("en")}`;
  return kept ? `You lost ${much}` : `Your bag with ${much} is where you fell`;
};

/** What they see in a bed of a hospital: they woke up there, or they are patched up. */
function InBed({
  v,
  keys,
  getUp,
  goOutside,
}: {
  v: Vitals;
  keys: boolean;
  getUp: () => void;
  goOutside: () => void;
}) {
  const { bed } = v;
  if (!bed) return null;
  const mends = bed.left !== null;
  return (
    <section className="cod-down cod-bed" aria-label={mends ? "Being patched up" : "You woke up"}>
      {bed.left !== null && <time aria-hidden="true">{Math.ceil(bed.left)}</time>}
      <p role="status">
        <strong>{mends ? "Lie still" : bed.of}</strong>
        <span>
          {mends
            ? "Somebody is patching you up"
            : v.lost > 0
              ? `${lostText(v)}. Walk out, or be outside at once`
              : "Walk out, or be outside at once"}
        </span>
      </p>
      <button type="button" onClick={getUp}>
        {keys && <Key does="use" />} Get up
      </button>
      {!mends && (
        <button type="button" data-first onClick={goOutside}>
          {keys && <Key does="leave" />} Go outside
        </button>
      )}
    </section>
  );
}

/** What they see while they cannot get up. */
function Down({ v, keys, giveUp }: { v: Vitals; keys: boolean; giveUp: () => void }) {
  if (v.condition === "up") return null;
  const gone = v.condition === "gone";
  if (gone && v.bill && v.left <= BLACK) {
    const lost = v.lost > 0 ? lostText(v) : "You had no cash on you";
    return <Bill {...{ bill: v.bill, left: v.left, lost, prison: v.sentenced }} />;
  }
  const off = v.sentenced ? "Off to prison" : "Off to the hospital";
  const title = v.arrested ? "Arrested" : gone ? off : "You are down";
  return (
    <section className={v.arrested ? "cod-down cod-cuffed" : "cod-down"} aria-label={title}>
      <time aria-hidden="true">{Math.ceil(v.left)}</time>
      <p role="status">
        <strong>{title}</strong>
        <span>
          {gone
            ? v.lost > 0
              ? lostText(v)
              : "You had nothing to lose"
            : v.helper
              ? `${v.helper} is helping you up`
              : "A friend can help you up"}
        </span>
      </p>
      {!gone && (
        <button type="button" onClick={giveUp}>
          {keys && <Key does="leave" />} Give up
        </button>
      )}
    </section>
  );
}

const Eyelids = ({ seen }: HudNow) => <Eyes v={seen.vitals} />;

const OnTheGround = ({ seen, world, fingers }: HudNow) => (
  <Down v={seen.vitals} keys={!fingers} giveUp={() => world.giveUp()} />
);

const HospitalBed = ({ seen, world, fingers }: HudNow) => (
  <InBed
    v={seen.vitals}
    keys={!fingers}
    getUp={() => world.getOutOfBed()}
    goOutside={() => world.discharge()}
  />
);

export const EYELIDS: HudPart = { id: "eyelids", Show: Eyelids };
export const ON_THE_GROUND: HudPart = { id: "on the ground", Show: OnTheGround };
export const HOSPITAL_BED: HudPart = { id: "hospital bed", Show: HospitalBed };
