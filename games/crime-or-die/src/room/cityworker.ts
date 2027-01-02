/**
 * What the helper does in the background, so the page stays smooth: it makes a city, opens one from a file, or keeps one, and it makes the lands
 * beside a city a piece at a time. For a room, for the small map in the lobby and for the map maker. Who wants something asks `helper.ts`, that
 * starts this and says which job is next.
 *
 * **Another kind of work:** what it is asked in `Job`, what it says in `Answer`, and a line in `does`. Long work asks `goesOn` after every
 * piece, or nobody can stop it.
 */
import { type LandJob, type LandMade, landMade, memoryOfLand } from "../draw/landhelp";
import { type Given, Lister, memoryIn } from "../draw/lister";
import { checkStart, type Level, LevelError, openLevel, START } from "../level/index";
import { partsOf } from "../level/steps";
import { generate, stepsOf } from "../map/generate";
import type { Settings } from "../map/settings";
import type { Step } from "../map/types";
import { keepCity, keepShown, keptCity } from "./levels";

/**
 * `with`: what the page gets along with the city, so it does not have to make that itself. "lists" is all that `CityView.adds` takes, for who
 * draws it. "harbours" is only what `withQuays` takes. `shown`: the lobby shows this city, so its file is kept behind the last part, and Start
 * opens that. It needs a `with`.
 * `rough`: also the rough coasts, before all else: see `generate`. Not when the city comes out of a file, because then all of it is there as soon.
 */
type Make = { make: Settings; with?: "lists" | "harbours"; shown?: true; rough?: true };
type Open = { open: Blob };
/** First the level, and then what goes along with each step that `stepsOf` makes of its city. */
type OpenToDraw = { open: Blob; with: "lists" };
/** Makes the city with this map code once more, and keeps its file: see `room/levels.ts`. */
type Keep = { keep: Settings; code: string };
/** `LandJob` is one thing of a land beside the city: see `draw/landhelp.ts`. */
export type Job = Make | Open | OpenToDraw | Keep | LandJob;
/**
 * What it says to a job. To `make` once for every step, also when the city comes out of the file that this device kept: see `room/levels.ts`.
 * `ms`: how long making or opening it took, without what goes along.
 */
export type Answer<J extends Job = Job> = J extends Make
  ? { step: Step; ms: number; given?: Given }
  : J extends OpenToDraw
    ? { level: Level; ms: number } | { given: Given }
    : J extends Open
      ? { level: Level; ms: number }
      : J extends LandJob
        ? LandMade
        : { kept: boolean };

/** One job at a time, each with a number of its own. `drop`: nobody waits for that one any more. */
export type ToWorker = { n: number; job: Job } | { drop: number };
/** `over`: that job is done or dropped, and the next one may come. With `error` it went wrong. */
export type FromWorker = { n: number; says: Answer } | { n: number; over: true; error?: string };

/** Only what this file uses; the DOM types describe a page, not a worker. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
  postMessage: (m: FromWorker, give?: ArrayBuffer[]) => void;
};

/** What a job has to do its work with. */
interface Turn {
  says: (answer: Answer, give?: ArrayBuffer[]) => void;
  /** Lets in what the page said meanwhile. False: nobody waits for this any more. */
  goesOn: () => Promise<boolean>;
  /** How long it is busy with this, ms. */
  ms: () => number;
}

/** The memory behind every list of numbers in here. */
function buffersIn(value: unknown, out: ArrayBuffer[] = []): ArrayBuffer[] {
  if (ArrayBuffer.isView(value)) out.push(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object") {
    for (const part of Object.values(value)) buffersIn(part, out);
  }
  return out;
}

async function make(
  { make: settings, with: more, shown, rough }: Make,
  { says, goesOn, ms }: Turn,
) {
  // Did this device keep that city, then it comes out of its file. Who asks sees no difference, only that it is quick.
  const kept = await keptCity(settings);
  const parts = kept ? partsOf(kept.city) : generate(settings, { rough });
  if (!(await goesOn())) return;
  if (!more) {
    for (const step of parts) {
      // The biggest part of a map goes over without a copy, or a phone runs out of memory.
      says({ step, ms: ms() }, step.type === "built" ? buffersIn(step.built) : []);
      if (!(await goesOn())) return;
    }
    return;
  }
  // What goes along with the last part follows from the whole city. So here that stays until the end, and the page gets a copy.
  const lister = new Lister(more === "lists", kept?.harbours);
  let extra = 0;
  for (const step of parts) {
    const made = ms();
    if (!(await goesOn())) return;
    const given = lister.add(step);
    says({ step, ms: made - extra, given }, memoryIn(given));
    extra += ms() - made;
    if (!(await goesOn())) return;
  }
  if (shown && !kept && lister.city) await keepShown(settings, lister.city, goesOn);
}

/** What goes along with every step of a city that the page has already. */
async function lists(city: Level["city"], { says, goesOn }: Turn) {
  const lister = new Lister();
  for (const step of stepsOf(city)) {
    if (!(await goesOn())) return;
    const given = lister.add(step);
    says({ given }, memoryIn(given));
  }
}

async function open(file: Blob, toDraw: boolean, turn: Turn) {
  const { says, goesOn, ms } = turn;
  let level: Level;
  try {
    // Someone can pick a film of a few gigabytes. The first bytes already say that it is no level.
    checkStart(new Uint8Array(await file.slice(0, START).arrayBuffer()));
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!(await goesOn())) return;
    level = await openLevel(bytes);
  } catch (error) {
    // Whatever else goes wrong with a file is about reading it, and the browser says that its own way.
    throw error instanceof LevelError ? error : new Error("This file could not be read.");
  }
  says({ level, ms: ms() }, toDraw ? [] : buffersIn(level.city));
  if (toDraw) await lists(level.city, turn);
}

async function does(job: Job, turn: Turn) {
  if ("make" in job) await make(job, turn);
  else if ("open" in job) await open(job.open, "with" in job, turn);
  else if ("land" in job) {
    const made = landMade(job);
    turn.says(made, memoryOfLand(made));
  } else turn.says({ kept: await keepCity(job.keep, job.code, turn.goesOn) });
}

/** What the page says comes in only when nothing runs here. Not with a timer: a browser makes every one of those wait for 4 ms. */
const giveWay = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(null);
  });

/** The job that was dropped, when that is the one it is at. */
let dropped: number | null = null;

scope.onmessage = async ({ data }) => {
  if ("drop" in data) {
    dropped = data.drop;
    return;
  }
  dropped = null;
  const { n, job } = data;
  const start = performance.now();
  try {
    await does(job, {
      says: (says, give) => scope.postMessage({ n, says }, give),
      goesOn: async () => {
        await giveWay();
        return dropped !== n;
      },
      ms: () => performance.now() - start,
    });
    scope.postMessage({ n, over: true });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    scope.postMessage({ n, over: true, error: why });
  }
};
