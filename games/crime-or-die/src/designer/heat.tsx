/** The lights of the police, and whether they see somebody. */
import type { CSSProperties } from "react";
import { ARMY, type Law, MOST_HEAT } from "../play/law";
import { Knows } from "./knows";

/** One for every level of heat. The last one is that of the army (feedback 228). */
const LIGHTS = Array.from({ length: MOST_HEAT }, (_, n) => n);

export const EYE =
  "M12 5c5 0 8.800 3.600 10.500 7-1.700 3.400-5.500 7-10.500 7S3.200 15.400 1.500 12C3.200 8.600 7 5 12 5zm0 2.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400zm0 2.200a2 2 0 1 1 0 4 2 2 0 0 1 0-4z";
/**
 * Whether the police see them (feedback 258), below their lights. Out of sight it fills up while they stay there, and when it is
 * full the police give up (feedback 259). It begins together with the circle on the map.
 */
export function Sight({
  law: { heat, circle, hides },
}: {
  law: Pick<Law, "heat" | "circle" | "hides">;
}) {
  if (heat === 0) return null;
  const hidden = circle !== null;
  return (
    <p
      className="cod-sight"
      data-hidden={hidden || undefined}
      style={{ "--hides": hidden ? hides : 0 } as CSSProperties}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fillRule="evenodd" d={EYE} />
        {hidden && <path className="cod-sight-shut" d="M3.500 21 20.500 3" />}
      </svg>
      <span role="status">{hidden ? "Hidden" : "They see you"}</span>
    </p>
  );
}

export function Heat({ law }: { law: Pick<Law, "heat" | "seen" | "known" | "looks"> }) {
  const { heat, seen } = law;
  return (
    <div
      className="cod-heat"
      data-heat={heat > 0 || undefined}
      // Slow and dim while the police do not see you.
      data-hides={(heat > 0 && !seen) || undefined}
      data-army={heat >= ARMY || undefined}
    >
      <Knows law={law} />
      {/* Only for who asked for clear lights: see hints.css. The lights say it to a screen reader already. */}
      <b className="cod-heat-number" aria-hidden="true">
        {heat}
      </b>
      <div
        className="cod-lights"
        role="img"
        aria-label={heat > 0 ? `Heat ${heat} of ${MOST_HEAT}` : "No police after you"}
      >
        {LIGHTS.map((n) => (
          <svg key={n} viewBox="0 0 24 16" aria-hidden="true" data-on={n < heat || undefined}>
            <path d="M5 12a7 7 0 0 1 14 0z" />
            <path d="M3 12h18v3H3z" />
            <path d="M10.6 11 12 7.2 13.4 11z" />
          </svg>
        ))}
      </div>
    </div>
  );
}
