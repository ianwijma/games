/** The words of the hints for who is new (row 78), with the key, the button or the thumb that they play with. */
import type { HintId } from "../play/hints";
import { walkWord, wordFor } from "./ownkeys";
import { padUsed } from "./pads";
import { steersNow } from "./steering";
import "./hints.css";

type Says = readonly [title: string, about: string];
/** `thumbs`: they play with fingers. `quota`: there is a bank to bring it to. */
export function saysOf(id: HintId, thumbs: boolean, quota: boolean): Says {
  const key = (does: Parameters<typeof wordFor>[0]) => wordFor(does) ?? "?";
  switch (id) {
    case "walk":
      return thumbs
        ? ["Drag anywhere to walk", "Further out, and you run"]
        : padUsed()
          ? ["The left stick walks", "All the way out, and you run"]
          : [`${walkWord()} walks`, `Hold ${key("run")} to run`];
    case "steal":
      return [
        thumbs ? "Tap the round button to take this car" : `${key("use")} takes this car`,
        "Every car in the city is yours, if you want it",
      ];
    case "drive":
      return thumbs
        ? steersNow("thumb") === "points"
          ? ["Push where the car should go", "The big button is the handbrake"]
          : ["Left and right turn the wheel", "Up is the gas, down is the brake"]
        : [
            `${key("hand")} is the handbrake`,
            `${key("horn")} is the horn, ${key("radio")} the radio`,
          ];
    case "arms":
      return thumbs
        ? ["Drag the red button to aim", "Past the ring it shoots"]
        : padUsed()
          ? ["Aim with the right stick", `${key("arms")}: hold it for all your weapons`]
          : ["Aim with the mouse, click to shoot", `${key("arms")} has all your weapons`];
    case "cash":
      return quota
        ? ["The cash on you is not safe yet", "Bring it to a bank. They are on your map"]
        : ["The cash on you is not safe", "When you go down, your bag stays there"];
    case "bank":
      return [
        thumbs ? "Tap the round button to bank it" : `${key("deal")} brings it to the bank`,
        "Only what is in the bank counts for the quota",
      ];
    case "heat":
      return ["The police want you", "Get out of their circle, and stay out of sight"];
    case "job":
      return [
        thumbs ? "Tap the round button to talk" : `${key("use")} to talk`,
        "They have a job for all of you together",
      ];
    case "sell":
      return ["A chop shop buys this car", "The orange car on your map. Dents cost money"];
    case "phone":
      return [
        thumbs ? "Tap the clock for your phone" : `${key("apps")} takes your phone out`,
        "The map, the way to a place, and jobs",
      ];
  }
}

export function HintLine({ id, thumbs, quota }: { id: HintId; thumbs: boolean; quota: boolean }) {
  const [title, about] = saysOf(id, thumbs, quota);
  return (
    <p className="cod-hint" role="status">
      <strong>{title}</strong>
      <span>{about}</span>
    </p>
  );
}
