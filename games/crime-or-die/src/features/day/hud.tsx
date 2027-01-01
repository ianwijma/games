/**
 * The day and its quota on the screen of a room, from the morning until the report at night. This file loads the two style sheets of those
 * screens, in this order, and no other one does.
 */
import "./hud-morning.css";
import "./hud-night.css";
import type { BoardNow, BoardPart } from "../../room/boardpart";
import { BuzzCard } from "./hud-message";
import { Morning } from "./hud-morning";
import { KeepsDay, Night, NightLine } from "./hud-night";
import { useNotices } from "./hud-notices";

/** The message on their phone: the quota is there, or a friend wants to end the day. */
export const message: BoardPart = {
  id: "message",
  Show: ({ buzz, act }) => <BuzzCard buzz={buzz} say={(on) => act({ type: "ready", on })} />,
};
/** At night, while they walk around in the safehouse. */
export const nightLine: BoardPart = {
  id: "night line",
  Show: ({ run, page, me, here, making, isOwner, act }) =>
    page && run?.phase === "night" ? (
      <NightLine {...{ run, page, me, here, making, isOwner }} go={() => act({ type: "go" })} />
    ) : null,
};

/** The last thing that everybody has to know: what the day says by itself, or what a part of the screen says of something that happened. */
function Notices({ page, world, inside, run, nameOf, says }: BoardNow) {
  const notice = useNotices(world ? page : null, run, nameOf, says);
  if (!notice || !inside) return null;
  return (
    <p className="cod-room-rule" key={notice.key} role="status">
      <strong>{notice.title}</strong>
      <span>{notice.about}</span>
    </p>
  );
}
export const notices: BoardPart = { id: "notices", Show: Notices };

/** Keeps the game after every day. */
export const saves: BoardPart = {
  id: "saves",
  Show: ({ run }) =>
    run && (run.phase === "night" || run.phase === "over") ? (
      <KeepsDay day={run.day} over={run.phase === "over"} />
    ) : null,
};
/** How the day went. */
export const report: BoardPart = {
  id: "report",
  covers: ({ over }) => over.asleep || over.reading,
  Show: ({ over, stopsReading, chat, again, act, ...now }) => {
    const { page, run, head, making, me, here, isOwner, colour } = now;
    if (!page || !run || !(over.asleep || over.reading)) return null;
    return (
      <Night
        {...{ run, page, making, me, here, isOwner, colour, again }}
        close={over.asleep ? null : stopsReading}
        random={head?.dice != null}
        chat={over.asleep ? chat?.inline() : null}
        say={(on) => act({ type: "ready", on })}
        go={() => act({ type: "go" })}
      />
    );
  },
};
/** Where the day begins, and where somebody who roams free comes in. */
export const morning: BoardPart = {
  id: "morning",
  covers: ({ over }) => over.picks,
  Show: ({ page, world, run, me, here, colour, over, act, begins }) => {
    if (!page || !world || !over.picks) return null;
    return (
      <Morning
        {...{ page, world, run, me, colour }}
        here={here.map((p) => ({ ...p, there: p.id === me || page.mate(p.id) !== null }))}
        pick={(place) => act({ type: "pick", place })}
        begin={begins}
      />
    );
  },
};
