/** The line under the health: what they are in, and something about it. */
import type { CSSProperties } from "react";
import { walkWord, wordFor } from "./ownkeys";
import type { Seen } from "./seen";

/** What they are in or doing, such as how fast they drive. */
export interface Line {
  title: string;
  about: string;
  whole: number | null;
  /** How full the tank with nitro is, from 0 to 1. Null: there is none in this car. */
  nitro: number | null;
}

/** What it says under the health: what they are in, and something about it. On foot there is nothing to say. */
export function lineOf(s: Seen | null, fingers: boolean): Line | null {
  const says = (title: string, about: string, whole: number | null = null) => {
    return { title, about, whole, nitro: s?.nitro ?? null };
  };
  if (!s || s.vitals.condition !== "up") return null;
  if (s.sinking) return says("In the water", `The ${s.car} is lost`);
  if (s.car !== null && s.lies) {
    const keys = `${wordFor("left") ?? "Left"} or ${wordFor("right") ?? "right"} rolls it back`;
    const how = fingers ? "Drag to a side to roll it back, or get out" : keys;
    return says("Upside down", s.along ? "The driver can roll it back" : how, 100 - s.damage);
  }
  if (s.car !== null) {
    const more = s.flat ? "flat tyres" : s.lamps === "off" ? "lamps off" : s.wears;
    const what = more ? `${s.car}, ${more}` : s.car;
    const own = s.along ? `Riding along in the ${what}` : what;
    // The price goes on as it gets dented.
    const about = s.wish === null ? own : `${own}, wanted for $${s.wish.toLocaleString("en")}`;
    return says(`${s.speed} km/h`, about, s.damage > 5 ? 100 - s.damage : null);
  }
  if (s.ride) return says(s.ride.title, s.ride.next);
  if (s.team !== null)
    return says(`$${s.team.toLocaleString("en")}`, "of the team, to spend in here");
  if (!s.working) return null;
  const lower = wordFor("hand");
  const keys = `${walkWord()} moves the hook${lower ? `, hold ${lower} to lower it` : ""}`;
  const how = fingers ? "Drag to move the hook" : keys;
  return says("In the crane", how);
}

export function HudLine({ line }: { line: Line | null }) {
  if (!line) return null;
  return (
    <p className="cod-hud-line">
      <strong>{line.title}</strong>
      <span>{line.about}</span>
      {line.whole !== null && (
        <meter min={0} max={100} value={line.whole} aria-label="How whole the car is" />
      )}
      {line.nitro !== null && (
        <i
          className="cod-nitro"
          role="img"
          aria-label={line.nitro >= 1 ? "Nitro is ready" : "Nitro is filling up"}
          data-ready={line.nitro >= 1 || undefined}
          style={{ "--full": line.nitro } as CSSProperties}
        />
      )}
    </p>
  );
}
