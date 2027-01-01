/** One line at the top of the screen, as long as they are in the middle of a job on their own list (row 50). */
import { useBeat } from "../../designer/beat";
import { countdown } from "../../designer/clock";
import { moneyText } from "../../designer/moneytext";
import type { RoomPage } from "../../room/page";
import { placeOf } from "./app-where";
import { cargoOf } from "./rules";
import type { HitKind } from "./types";

/** Seconds left from which on the line warns. */
const HURRY = 20;
/** What they are in the middle of. The one with a clock first. */
export function HitLine({ page }: { page: RoomPage }) {
  useBeat();
  const { world } = page;
  const on = world?.hits.filter((h) => h.state === "on") ?? [];
  const hit = on.find((h) => h.seconds !== undefined) ?? on[0];
  if (!world || !hit) return null;
  const { kind, to, pays, until, name = "" } = hit;
  const left = until - page.now;
  const where = kind === "supply" ? name : to ? placeOf(world, ...to) : "";
  const line = to ? `Bring ${cargoOf(hit)} to ${where}` : "Lose the police";
  const ways: Partial<Record<HitKind, string>> = {
    ...{ parcel: `${countdown(left)} left`, boat: "By boat", supply: "No police" },
  };
  const about = ways[kind] ?? "All of them";
  return (
    <section
      className="cod-job cod-errand"
      data-hurry={(kind === "parcel" && left < HURRY) || undefined}
      aria-label="Your hit list"
    >
      <p>
        <strong>{line}</strong>
        <span>
          {about}, {moneyText(pays)}
        </span>
      </p>
    </section>
  );
}
