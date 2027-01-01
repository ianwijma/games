/** Odd Jobs, on the phone: the jobs for the whole group. */
import { cardsOf } from "../../play/joblist";
import { NO_JOBS } from "../../play/jobsight";
import type { RoomApp } from "../apppart";
import { OddJobs } from "../jobapp";
import "../jobapp.css";
import { oddJobsIcon } from "../jobicons";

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
