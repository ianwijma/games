/** Trams and elevated trains: from one side of the city to the other. */
import { TAU } from "../num";
import { numberOf } from "../settings";
import { addLine } from "./line";
import type { Planner } from "./planner";
import { smooth } from "./ways";

/** Lines from one side of the city, through the middle, to the other side. */
export function layOverground(
  planner: Planner,
  system: "tram" | "express",
  gap: string,
  wide: number,
) {
  const count = planner.count(`${system}-lines`);
  const { plan } = planner.o;
  const { systems } = planner;
  const gate = planner.gate();
  // The fastest system there is goes to the airport.
  const fast = systems.includes("metro")
    ? "metro"
    : systems.includes("express")
      ? "express"
      : "tram";
  const out = gate >= 0 && fast === system ? (planner.angle[gate] as number) : null;
  const base = out ?? (system === "express" ? plan.working : planner.rng.range(0, TAU / 2));
  const ends: number[] = [];
  for (let n = 0; n < count; n++) {
    const angle = base + (n * TAU) / 2 / count;
    const reach = Math.min(wide, TAU / 4 / count + 0.25);
    const a = n === 0 && out !== null ? gate : planner.end(angle, reach, ends);
    const b = planner.end(angle + TAU / 2, reach, ends);
    const via = a >= 0 && b >= 0 ? [a, planner.hub, b] : [a >= 0 ? a : b, planner.hub];
    if ((via[0] as number) < 0) continue;
    const path = smooth(planner, system, via);
    if (path.length < 6) continue;
    ends.push(a, b);
    addLine(
      planner,
      system,
      `${system === "tram" ? "T" : "E"}${n + 1}`,
      path,
      numberOf(planner.o.settings, gap),
    );
  }
}
