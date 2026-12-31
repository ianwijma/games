"use client";
/**
 * The screen of a room: the city from edge to edge, the controls of the map page over it, the names of the
 * others, and a small menu. The city itself is made here from the same settings as on the owner's device.
 */
import "../designer/designer.css";
import "./room.css";
import { GameOver, useFeedback, useFeedbackSource, useHideChat } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { useComfort } from "../designer/comfort";
import { PadMenus } from "../designer/padmenus";
import { appsOf } from "../designer/phone";
import { Play } from "../designer/play";
import type { FromWorker, Job } from "../designer/worker";
import { detailOf } from "../draw/detail";
import type { Other } from "../draw/other";
import { rowOf, sees } from "../draw/others";
import { fromQuery } from "../map/link";
import { heightAt } from "../map/terrain";
import { cardsOf, type JobId, NO_JOBS } from "../play/jobs";
import { mixer } from "../sound/mixer";
import { quitOf, ROOM_APPS } from "./apps";
import { BuzzCard, useBuzz } from "./buzz";
import type { Config } from "./config";
import { floats, Gains } from "./gains";
import { type Action, type Gone, type Head, tomorrow } from "./game";
import { JobCallCard, useJobCall } from "./jobcall";
import { isOld, keepLevel, keptLevel } from "./levels";
import { Morning } from "./morning";
import { useUnread } from "./news";
import { KeepsDay, Night, NightLine } from "./night";
import { JobTalk, toDo, type Wants } from "./oddjobs";
import { COLOURS, RoomPage } from "./page";
import { RoomLines } from "./roomlines";
import { quotaOf } from "./run";
import { dayNow, useNotices } from "./today";
import { type Controls, NEUTRAL, type Snapshot, type TownEvent } from "./wire";

type Props = RealtimeBoardProps<Head, Controls, Action, Config, Snapshot, TownEvent, Gone>;
/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** How long after somebody came in their device makes a file of the city. Then the loading is long over. */
const KEEP_AFTER_MS = 12_000;
const newWorker = () =>
  new Worker(new URL("../designer/worker.ts", import.meta.url), { type: "module" });

/** Where this browser keeps whether it shows flashes. Without it: what the device says about movement. */
const FLASHES = "crime-or-die:flashes";
const keepFlashes = (on: boolean) => {
  try {
    localStorage.setItem(FLASHES, on ? "on" : "off");
  } catch {
    // A private window. Then it is for this visit only.
  }
};
const keptFlashes = (): boolean | null => {
  try {
    const kept = localStorage.getItem(FLASHES);
    return kept === null ? null : kept === "on";
  } catch {
    return null;
  }
};

/** What they see where a job begins. At night that is about tomorrow, once it is known in which city they wake up. */
function talkOf(at: JobId | "board", head: Head) {
  const { run, jobs, code, police } = head;
  const cards = (day: number | null) => cardsOf(code, day, police !== "off");
  if (run?.phase !== "night") {
    const all = at === "board" ? cards(run?.day ?? null) : [at];
    return { at, run, jobs, cards: all, tomorrow: null };
  }
  const day = run.day + 1;
  const next = { ...run, day, quota: quotaOf(day, run.crew, run.rules) };
  return { at, run: next, jobs: NO_JOBS, cards: cards(day), tomorrow: tomorrow(head) === null };
}

export function Board(props: Props) {
  const { handle, view: round, me, players, isOwner, phase, areaCache, areaVersion } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const gains = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<RoomPage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** What is being made, and how far it is. Null: the city is there. */
  const [busy, setBusy] = useState<{ text: string; part: number; more?: string } | null>({
    text: "",
    part: 0,
  });
  const [inside, setInside] = useState(false);
  /** They roam free, and still have to say where they come in. */
  const [choosing, setChoosing] = useState(false);
  /** They are in a safehouse for the night. Null: this city has none, or it is not known yet. */
  const [home, setHome] = useState<boolean | null>(null);
  /** They read how the last day went. */
  const [reading, setReading] = useState(false);
  /** The job that somebody tells them about, or the table in a safehouse with all of them. */
  const [asking, setAsking] = useState<JobId | "board" | null>(null);
  const names = useRef<HTMLDivElement>(null);
  const comfort = useComfort();

  const head = round.game?.game ?? null;
  const map = head?.map ?? null;
  const code = head?.code ?? "";

  // One page for one canvas, also when React runs this twice.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let own: RoomPage;
    try {
      own = new RoomPage(el);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      return;
    }
    own.flashes = keptFlashes() ?? own.flashes;
    setPage(own);
    // The browser can take the graphics memory back at any moment. The city is still here, so the game goes
    // on. If that fails: the room is still there after a reload, and so is this player.
    const lost = (e: Event) => e.preventDefault();
    const restored = () => {
      try {
        own.view.revive();
      } catch {
        window.location.reload();
      }
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      own.dispose();
      mixer.close();
    };
  }, []);
  // Also while they play: the slider is on the phone in the game.
  useEffect(() => {
    if (page) page.view.detail = detailOf(comfort.detail);
  }, [page, comfort.detail]);

  // The city: worked out next to the page, so the screen stays alive. One that an older map maker made comes
  // from its file: see `levels.ts`.
  const came = useRef(areaCache);
  came.current = areaCache;
  /** Shows how the last day went. Null: there was none yet. */
  const reads = useRef<(() => void) | null>(null);
  // Not a reason to make the city again when this one changes.
  const talk = useRef(handle);
  talk.current = handle;
  useEffect(() => {
    if (!page || !map) return;
    const settings = page.use(map);
    const total = Number(settings["island-count"]) * 2 + 1;
    let done = 0;
    let over = false;
    const w = newWorker();
    const fail = (why: string) => {
      w.terminate();
      setProblem(`This device could not make the city: ${why}.`);
    };
    w.onerror = (e) => fail(e.message || "it is too big");
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if ("error" in data) return fail(data.error);
      if ("level" in data) {
        page.open(data.level.city);
        setBusy(null);
        w.terminate();
      }
      if (!("step" in data)) return;
      const whole = page.add(data.step);
      done++;
      setBusy(whole ? null : { text: "Building the city", part: Math.min(1, done / total) });
      if (whole) w.terminate();
    };
    setBusy({ text: "Building the city", part: 0 });
    // Nobody walks around in it yet. That counts again when it is the next city, after a night with Random.
    setInside(false);
    if (!isOld(map)) w.postMessage({ make: settings } satisfies Job);
    else {
      const file = async () => {
        const own = await keptLevel(code);
        if (own) return own;
        // Not here: the owner's device sends it. That takes a minute or two, and only the first time.
        while (!over) {
          talk.current.setControls({ ...NEUTRAL, want: true });
          const { file } = came.current ?? {};
          const whole = file?.whole;
          if (whole) {
            await keepLevel(code, whole);
            return whole;
          }
          const part = file ? file.got / file.of : 0;
          setBusy({
            text: "Getting the city from the owner",
            part,
            more: "About two minutes. Only the first time.",
          });
          await new Promise((done) => setTimeout(done, 300));
        }
        return null;
      };
      file().then((bytes) => {
        if (!over && bytes) w.postMessage({ open: new Blob([bytes]) } satisfies Job);
      });
    }
    return () => {
      over = true;
      w.terminate();
    };
  }, [page, map, code]);

  // A while after they came in, this device keeps the city, so it still opens when the map maker changed.
  useEffect(() => {
    if (!inside || !map || !code || isOld(map)) return;
    let w: Worker | null = null;
    const later = setTimeout(() => {
      w = newWorker();
      w.onmessage = () => w?.terminate();
      w.onerror = () => w?.terminate();
      w.postMessage({ keep: fromQuery(map).settings, code } satisfies Job);
    }, KEEP_AFTER_MS);
    return () => {
      clearTimeout(later);
      w?.terminate();
    };
  }, [inside, map, code]);

  // What went before this player came in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the cache is changed in place, its version says when
  useEffect(() => {
    if (page && !busy && areaCache) page.missed(areaCache);
  }, [page, busy, areaCache, areaVersion]);

  useEffect(() => {
    if (!page) return;
    page.me = me;
    if (process.env.NEXT_PUBLIC_TEST_TOOLS !== "1") return;
    // For scripts that play along in a browser. Not in a release.
    Object.assign(window, { codRoom: page });
    return () => {
      Object.assign(window, { codRoom: undefined });
    };
  }, [page, me]);

  useEffect(() => {
    if (!page || busy) return;
    let next = 0;
    const loop = () => {
      next = requestAnimationFrame(loop);
      const frame = handle.frame();
      page.hear(frame);
      page.draw(frame.now / 1000);
      handle.setControls(page.controls());
      if (page.world) setInside(true);
      setChoosing(page.choosing);
      setHome(page.home);
      if (page.world) {
        page.world.report = reads.current;
        page.world.talk = setAsking;
        // Somebody knocked them over, or took them away.
        if (page.world.offers() === null) setAsking(null);
      }
      label(page, names.current);
      floats(page, gains.current);
    };
    next = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(next);
      handle.setControls(NEUTRAL);
    };
  }, [page, busy, handle]);

  // Friendly fire goes on or off while they play: everybody has to know at once.
  const friendly = head?.friendly ?? true;
  const [rule, setRule] = useState<{ friendly: boolean; times: number } | null>(null);
  const before = useRef<boolean | null>(null);
  useEffect(() => {
    if (!inside) return;
    if (before.current !== null && before.current !== friendly) {
      setRule((old) => ({ friendly, times: (old?.times ?? 0) + 1 }));
    }
    before.current = friendly;
  }, [inside, friendly]);

  const begin = useCallback(() => page?.world ?? null, [page]);
  const [flashes, setFlashes] = useState<boolean | null>(null);
  const news = useUnread(props.chat, me, props.serverNow);
  // The days and the quota, when this game has them.
  const run = head?.run ?? null;
  const night = run?.phase === "night";
  // In a city without a safehouse everybody looks at the report until all of them are ready.
  const asleep = (night && inside && !busy && home === null) || run?.phase === "over";
  reads.current = run?.report ? () => setReading(true) : null;
  const today = `${run?.day} ${run?.phase}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another day puts it away
  useEffect(() => {
    setReading(false);
    setAsking(null);
  }, [today]);
  const leaveTalk = useCallback(() => setAsking(null), []);
  // The chat is an app on the phone, and the phone says when there is news. So no button of its own, except as long
  // as the city is not there yet. At the end of a day it lies open beside the report.
  useHideChat((inside && !busy) || asleep);
  const own = {
    flashes: flashes ?? page?.flashes ?? true,
    setFlashes: (on: boolean) => {
      setFlashes(on);
      if (page) page.flashes = on;
      keepFlashes(on);
    },
  };
  // Refused only when it is not the time any more. Then the screen follows in a moment.
  const act = (a: Action) => void handle.act(a).catch(() => {});
  const wants: Wants = (id, what) => act({ type: "job", id, what });
  const seats = round.game?.seats ?? [];
  const nameOf = (id: string) => head?.players[id]?.name ?? "Somebody";
  const here = seats
    .filter((id) => players.find((p) => p.id === id)?.connected !== false)
    .map((id) => ({ id, name: nameOf(id) }));
  const buzz = useBuzz(inside && !busy ? page : null, run, me, here);
  const call = useJobCall(inside && !busy && !night ? page : null);
  /** "You" for whoever plays here. */
  const name = (id: string) => (id === me ? "You" : nameOf(id));
  const apps = appsOf(ROOM_APPS, {
    ...{ head, run, me, seats, players, here: here.map((p) => p.id), name, page, isOwner, act },
    ...{ backToLobby: props.backToLobby, wants, call, buzz, chat: props.chat, unread: news },
    ...{ feedback: useFeedback(), ...own },
  });
  const next = head && toDo(head.jobs, page?.world?.job ?? null, me, name);
  useFeedbackSource({
    picture: () => page?.picture() ?? null,
    state: () => ({
      mode: run ? "quota" : "free roam",
      ...(run && { day: run.day, phase: run.phase }),
      // The same settings make the same city.
      ...{ map, friendly, police: head?.police ?? null, ...page?.about() },
    }),
  });
  const wrong = page && !busy && code !== "" && page.code !== null && page.code !== code;

  const late = useRef(run);
  late.current = run;
  const day = useCallback(
    () => (page && late.current ? dayNow(late.current, page.now) : null),
    [page],
  );
  const notice = useNotices(inside && !busy ? page : null, run, nameOf);
  const colourOf = (id: string) => {
    const i = seats.indexOf(id);
    return i < 0 ? "#c4b8d4" : `rgb(${COLOURS[i % COLOURS.length]?.join(" ")})`;
  };
  // They look at the city from above and say where to begin: the team before every day, and who roams free for themselves.
  const picks = run ? run.phase === "wait" : choosing;
  const world = page && inside && !busy ? page.world : null;
  // The city of tomorrow, while it is made here or still has to come from the owner's device.
  const making = head && tomorrow(head) ? 0 : (busy?.part ?? null);

  return (
    <div
      className="cod-designer cod-room"
      data-text={comfort.text || undefined}
      data-clear={comfort.clear || undefined}
    >
      <PadMenus root=".cod-room" />
      <div className="cod-map">
        <canvas ref={canvas} aria-label="The city" />
        <div className="cod-room-names" ref={names} aria-hidden="true">
          {seats.map((id) =>
            id === me ? null : (
              <span key={id} data-player={id} hidden>
                {head?.players[id]?.name ?? ""}
              </span>
            ),
          )}
        </div>
        <Gains box={gains} />
        {page && inside && !busy && !asleep && !picks && !reading && !asking && (
          <>
            <Play view={page.view} apps={apps} quit={quitOf(props)} begin={begin} day={day} />
            {head && !night && (
              <RoomLines
                {...{ jobs: head.jobs, page, me, wants }}
                here={here.length}
                name={nameOf}
              />
            )}
            <BuzzCard buzz={buzz} say={(on) => act({ type: "ready", on })} />
            {!buzz.card && call.rings && page.world && next && (
              <JobCallCard world={page.world} read={call.read} {...next} />
            )}
            {night && (
              <NightLine
                {...{ run, page, me, here, making, isOwner }}
                go={() => act({ type: "go" })}
              />
            )}
          </>
        )}
        {notice && inside && (
          <p className="cod-room-rule" key={notice.key} role="status">
            <strong>{notice.title}</strong>
            <span>{notice.about}</span>
          </p>
        )}
        {rule && (
          // Another time is another label, so it comes up again.
          <p className="cod-room-rule" key={rule.times} role="status">
            <strong>Friendly fire is {rule.friendly ? "on" : "off"}</strong>
            <span>{rule.friendly ? "You can hurt each other" : "You cannot hurt each other"}</span>
          </p>
        )}
      </div>
      {run && (night || run.phase === "over") && (
        <KeepsDay day={run.day} over={run.phase === "over"} />
      )}
      {page && (asleep || reading) && run && (
        <Night
          run={run}
          close={asleep ? null : () => setReading(false)}
          random={head?.dice != null}
          making={making}
          page={page}
          me={me}
          here={here}
          isOwner={isOwner}
          colour={colourOf}
          chat={asleep ? props.chat?.inline() : null}
          say={(on) => act({ type: "ready", on })}
          go={() => act({ type: "go" })}
          again={() => void props.backToLobby().catch(() => {})}
        />
      )}
      {asking && head && world && !picks && !asleep && (
        <JobTalk
          {...talkOf(asking, head)}
          me={me}
          here={here.map((p) => p.id)}
          name={(id) => (id === me ? "You" : nameOf(id))}
          wants={(id, what) => {
            wants(id, what);
            // From here on it says at the top of the screen how it stands.
            if (what !== "leave") setAsking(null);
          }}
          close={leaveTalk}
        />
      )}
      {page && world && picks && (
        <Morning
          page={page}
          world={world}
          run={run}
          me={me}
          here={here.map((p) => ({ ...p, there: p.id === me || page.mate(p.id) !== null }))}
          colour={colourOf}
          pick={(place) => act({ type: "pick", place })}
          begin={(place) => {
            page.begin(place, seats.indexOf(me ?? ""));
            setChoosing(false);
          }}
        />
      )}
      {(busy || !inside) && !problem && !asleep && (
        <div className="cod-room-wait" role="status">
          <strong>{busy?.text || "Going into the city"}</strong>
          <progress max={1} value={busy ? busy.part : undefined} />
          {busy?.more && <small>{busy.more}</small>}
        </div>
      )}
      {(problem || wrong) && (
        <div className="cod-room-wait" role="alert">
          <strong>
            {problem ??
              "This device made another city than the owner's. Reload, or use another browser."}
          </strong>
          <button type="button" onClick={() => props.leave()}>
            Leave
          </button>
        </div>
      )}
      {phase === "ended" && (
        <GameOver
          headline="The round is over"
          players={players}
          isOwner={isOwner}
          backToLobby={props.backToLobby}
        />
      )}
    </div>
  );
}

const WAYS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
/** What stands over a friend who needs help: how long they have, and out of sight also where they are. */
function callFor(o: Other, x: number, y: number, away: boolean): string {
  if (!away) return `${o.name} is down: ${o.left} s`;
  const way = WAYS[(Math.round(Math.atan2(o.y - y, o.x - x) / (Math.PI / 4)) + 8) % 8];
  return `${way} ${o.name} is down: ${Math.round(Math.hypot(o.x - x, o.y - y))} m, ${o.left} s`;
}

/** Puts the names of the others over their heads, or over their cars. */
function label(page: RoomPage, box: HTMLDivElement | null) {
  if (!box) return;
  const { view } = page;
  const { clientWidth: wide, clientHeight: high } = view.canvas;
  for (const el of box.children as HTMLCollectionOf<HTMLElement>) {
    const o = page.mate(el.dataset.player ?? "");
    const world = page.world;
    // Who needs help is never out of sight: at the edge it says which way, and how far.
    const down = o?.state === "down";
    if (!o || !world || !view.city || (!down && !sees(world, o))) {
      el.hidden = true;
      continue;
    }
    // A name stands above the ground, so it leans outward like everything that is high.
    const { terrain } = view.city;
    const { x: hx, y: hy } = world.hero;
    const up = o.state === "ride" || o.state === "station" ? o.h : 0;
    const eye = world.travels?.level?.high ?? heightAt(terrain, hx, hy);
    const lift = heightAt(terrain, o.x, o.y) + up - eye;
    // Names in the same tram or car stand above each other.
    const row = rowOf(view.others, o, world);
    const [x0, y0] = view.toScreen(o.x, o.y - lift * 0.2);
    const y1 = y0 - row * 18;
    const seen = x0 > -40 && x0 < wide + 40 && y1 > -20 && y1 < high + 60;
    el.hidden = !seen && !down;
    if (el.hidden) continue;
    const text = down ? callFor(o, hx, hy, !seen) : o.name;
    if (el.textContent !== text) {
      el.textContent = text;
      el.toggleAttribute("data-down", down);
    }
    // Asking how wide it is lays out the page again. This is close enough to keep it on the screen.
    const half = text.length * 4.4 + 16;
    const [x, y] = down
      ? [Math.min(wide - half, Math.max(half, x0)), Math.min(high - 150, Math.max(178, y1))]
      : [x0, y1];
    // Their own colour cannot be read on red.
    el.style.color = down ? "#fff" : `rgb(${o.colour.join(" ")})`;
    el.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(${y.toFixed(1)}px - 40px)`;
  }
}
