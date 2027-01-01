/** The police, and a car that goes down, as parts of the screen. What they look like is in `law.tsx` and `sinks.tsx`. */
import { LawLine } from "./law";
import type { HudNow } from "./part";
import { SinkLine } from "./sinks";

/** Nothing the police do matters more than this. */
export const Sinks = ({ seen: { sinking } }: HudNow) => sinking && <SinkLine sinking={sinking} />;

export const Police = ({ seen }: HudNow) => !seen.sinking && <LawLine law={seen.law} />;
