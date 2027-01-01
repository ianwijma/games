/** Jobs for the whole group on the screen of a room: where one sends them next, and what somebody has to say about theirs. */
import { quotaOf } from "../../play/quota";
import type { BoardPart } from "../../room/boardpart";
import type { Head } from "../../room/head";
import { toDo } from "./app-cards";
import { JobLine, JobTalk } from "./hud-line";
import { cardsOf } from "./rules-list";
import { type JobId, NO_JOBS } from "./types";
import "./hud.css";
import type { LinePart } from "../../room/linepart";
import { JobCallCard } from "./app-next";

/** The question to join one, what to do now, or how it ended. */
export const JOBS: LinePart = { id: "job", Line: JobLine };

/** What they see where a job begins. At night that is about tomorrow, once it is known in which city they wake up. */
function talkOf(at: JobId | "board", head: Head, elsewhere: boolean) {
  const { run, jobs, code, police } = head;
  const cards = (day: number | null) => cardsOf(code, day, police !== "off");
  if (run?.phase !== "night") {
    const all = at === "board" ? cards(run?.day ?? null) : [at];
    return { at, run, jobs, cards: all, tomorrow: null };
  }
  const day = run.day + 1;
  const next = { ...run, day, quota: quotaOf(day, run.crew, run.rules) };
  return { at, run: next, jobs: NO_JOBS, cards: cards(day), tomorrow: !elsewhere };
}

/** The message of a job, when there is none about the day. */
export const call: BoardPart = {
  id: "job call",
  Show: ({ head, page, me, name, buzz, call: { rings, read } }) => {
    const world = page?.world;
    if (buzz.card || !rings || !world) return null;
    const next = head && toDo(head.jobs, world.job, me, name);
    return next && <JobCallCard world={world} read={read} {...next} />;
  },
};

export const talk: BoardPart = {
  id: "job talk",
  covers: ({ over }) => over.asking !== null,
  Show: ({ head, world, me, here, name, wants, over, elsewhere, stopsAsking }) => {
    if (!over.asking || !head || !world || over.picks || over.asleep) return null;
    return (
      <JobTalk
        {...talkOf(over.asking, head, elsewhere)}
        {...{ me, name }}
        here={here.map((p) => p.id)}
        wants={(id, what) => {
          wants(id, what);
          // From here on it says at the top of the screen how it stands.
          if (what !== "leave") stopsAsking();
        }}
        close={stopsAsking}
      />
    );
  },
};
