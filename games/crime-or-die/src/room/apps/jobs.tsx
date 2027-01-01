/** Odd Jobs, on the phone: the jobs for the whole group. */
import { APP_ICONS } from "../../designer/phone";
import { cardsOf } from "../../play/joblist";
import { NO_JOBS } from "../../play/jobsight";
import type { RoomApp } from "../apppart";
import { OddJobs } from "../oddjobs";
// Only until the run of `jobs-screen.mjs` is in: the app brought this along, and with it the order of loading stays what it was.
import "../../sound/mixer";
import "../oddjobs.css";

export const oddJobs: RoomApp = {
  ...{ id: "jobs", name: "Odd Jobs", colour: "#ffd65c", icon: APP_ICONS.jobs },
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
