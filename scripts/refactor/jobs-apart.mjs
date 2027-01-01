// Part X03 of the refactor of Crime or Die, before the jobs for the whole group go through the lists: what others ask of their files goes to
// small files of its own, and what is theirs comes out of the files of others. How to run it: README.md in this folder. `feature-jobs.mjs`
// moves what is left.
//
// Others ask how far two spots are from each other, whether a wall is in the way, whether a parked car is still there, and they draw a ring of
// light and a sack. The buyers and everybody's own list were drawn in the same file. And the list of the jobs comes apart from who runs one,
// because who has a job asks that list, and is asked by who runs it.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X03, the jobs apart from what others ask of them",
  moves: [
    {
      from: "src/play/jobs",
      to: "src/play/joblist",
      about:
        "Every job for the whole group: the list of them, which ones a day has, what each pays, and how close a crew is to enough of it. Who runs one: `jobs.ts`. No screen.",
      names: [
        ...["together", "LIST", "JOB_IDS", "eachOf", "DEFS", "JOBS", "WHO", "Todo", "listOf"],
        ...["stepSays", "Close", "Counted", "goalOf", "A_DAY", "AGAIN_PAYS", "CARDS", "cardsOf"],
        ...["ENOUGH", "dealOf", "shutOf", "jobsOf"],
      ],
    },
    {
      from: "src/play/jobs",
      to: "src/play/jobsight",
      names: ["JobId", "JobNow", "JobBoard", "NO_JOBS", "ASKED", "Asked"],
    },
    {
      from: "src/play/cargo",
      to: "src/play/between",
      about: "How far two spots are from each other.",
      names: ["Spot", "between"],
    },
    {
      from: "src/play/stage",
      to: "src/play/crosses",
      about: "Whether something stands between two spots.",
      names: ["crosses"],
    },
    {
      from: "src/play/stage",
      to: "src/play/parked",
      about: "Whether a car that the map parked is still there.",
      names: ["isParked"],
    },
    { from: "src/play/indoors/home", to: "src/play/world/chores", names: ["offers", "talks"] },
    {
      from: "src/draw/jobs",
      to: "src/draw/ring",
      about: "A ring of light on the ground, round what somebody is after.",
      names: ["LIGHT", "ring", "SEEN", "BERTH"],
    },
    {
      from: "src/draw/jobs",
      to: "src/draw/sack",
      about: "A sack: on the ground, on a pallet, and on somebody's back.",
      names: ["CLOTH", "ROPE", "Looks", "sack", "sackOn"],
    },
    {
      from: "src/draw/jobs",
      to: "src/draw/wanted",
      about: "A ring round a car that a buyer wants.",
      names: ["TELLS", "drawWanted"],
    },
    {
      from: "src/draw/jobs",
      to: "src/draw/hitlist",
      about: "What is on somebody's own list, in the city. Nobody else sees it.",
      names: ["CARD", "TAPE", "drawHits"],
    },
  ],
  exports: [
    ...["ring", "SEEN"].map((name) => ({
      ...{ file: "src/draw/ring", name },
      why: "The jobs, the buyers and everybody's own list draw with it.",
    })),
    { file: "src/draw/sack", name: "sack", why: "A job puts them on the ground and on a pallet." },
    { file: "src/draw/sack", name: "Looks", why: "The same." },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
