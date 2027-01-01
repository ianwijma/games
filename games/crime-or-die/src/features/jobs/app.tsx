/** Odd Jobs, on the phone: the jobs for the whole group. */
import type { RoomApp } from "../../room/apppart";
import { OddJobs } from "./app-oddjobs";
import { cardsOf } from "./rules-list";
import { NO_JOBS } from "./types";
import "./app.css";
import { oddJobsIcon } from "./icons-app";

export const oddJobs: RoomApp = {
  ...{ id: "jobs", name: "Odd Jobs", colour: "#ffd65c", icon: oddJobsIcon },
  // Somebody wants to do one, and waits for a friend. Or theirs goes on somewhere else.
  news: ({ head, me, call }) => {
    const now = head?.jobs.now;
    return call.rings || (now?.phase === "asks" && me !== null && !now.crew.includes(me)) ? 1 : 0;
  },
  Screen: ({ head, run, me, here, name, wants, page, lead, call }) => {
    const cards = cardsOf(head?.code ?? "", run?.day ?? null, head?.police !== "off");
    const jobs = head?.jobs ?? NO_JOBS;
    return <OddJobs {...{ jobs, cards, run, me, here, name, wants, page, lead, call }} />;
  },
};
