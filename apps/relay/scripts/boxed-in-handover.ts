/**
 * Boxed In handover timing test (the automatable part of plan P3, goal G2). Three real headless
 * browser contexts play a round on the test map through a real relay (in this process, with a hook
 * that timestamps what the relay sees):
 *
 *   host    desktop, creates the room and simulates
 *   phone   390x844, touch, a guest
 *   desktop a guest
 *
 * Each scenario runs in its own fresh room:
 *   A  the host tab is closed
 *   B  the host is frozen with its socket alive (CDP Debugger.pause), then returns
 *   C  the network is pulled on the host (context.setOffline), then returns
 *
 * Measured on one clock (Date.now() here, performance.timeOrigin + performance.now() in the pages):
 * from the relay seeing the close (A) or its last accepted save (B, and C when the relay did not see
 * a close) to the first restored frame that accepts input on each guest. Gates: A within 1 s,
 * B and C within 4 s. After each, the phone's touch stick must still move its token (CDP touch
 * events), and in B and C the old host must come back and receive the game (plays or spectates).
 *
 *   npm run handover:boxed-in -w @games/relay
 *   npm run handover:boxed-in -w @games/relay -- --skip-build   # reuse apps/web/out built for this relay port
 *
 * Options: --relay-port P (default 6791, baked into the site), --freeze-mode debugger|lifecycle
 * (default debugger: Debugger.pause stops the page's JavaScript with the socket open; lifecycle
 * uses Page.setWebLifecycleState, which did not freeze headless Chromium in our runs), --only
 * A|B|C|AB..., --skip-build, --headed.
 *
 * Cannot be automated, and is NOT covered here: locking a hosting phone (OS suspends the tab and
 * its radio), real wifi loss and the real network's latency and upload. Those stay with the owner
 * (plan P3, run by Ian). Exits non-zero when a gate is missed.
 */
import { encode } from "@games/protocol";
import type { RealtimeStats } from "@games/realtime";
import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  chromium,
  type Page,
} from "playwright";
import { startRelay } from "../src/server";
import {
  argValue,
  buildSite,
  fmt,
  type Gate,
  hasFlag,
  onCleanup,
  printGates,
  printTable,
  runMain,
  serveStatic,
  sleep,
} from "./boxed-in-common";

const RELAY_PORT = Number(argValue("relay-port") ?? 6791);
/** "lifecycle" (Page.setWebLifecycleState) did not freeze headless Chromium here, so "debugger" is the default. */
const FREEZE_MODE = argValue("freeze-mode") ?? "debugger";
const log = (line: string) => console.log(line);

// -- the relay, with a hook ---------------------------------------------------------------

interface ConnRecord {
  id: number;
  commits: number;
  lastCommit: number;
  closedAt: number | null;
  errors: string[];
}

async function startHookedRelay() {
  const relay = await startRelay({
    port: RELAY_PORT,
    host: "127.0.0.1",
    allowedGames: ["boxed-in"],
    maxConnectionsPerIp: 256,
    log: () => {},
  });
  onCleanup(() => relay.close({ skipSnapshot: true }));
  const conns: ConnRecord[] = [];
  const fullSizes: { t: number; bytes: number }[] = [];
  const events: { t: number; text: string }[] = [];
  const connect = relay.hub.connect.bind(relay.hub);
  relay.hub.connect = (connection) => {
    const rec: ConnRecord = {
      id: conns.length + 1,
      commits: 0,
      lastCommit: 0,
      closedAt: null,
      errors: [],
    };
    conns.push(rec);
    const original = connection.send.bind(connection);
    connection.send = (message) => {
      if (message.t === "error" || message.t === "bye") rec.errors.push(JSON.stringify(message));
      original(message);
    };
    const session = connect(connection);
    const receive = session.receive.bind(session);
    session.receive = (message) => {
      const m = message as { t?: string; d?: { k?: string } };
      if (m.t === "commit") {
        rec.commits++;
        rec.lastCommit = Date.now();
      } else if (m.t === "send" && m.d?.k === "f") {
        fullSizes.push({ t: Date.now(), bytes: Buffer.byteLength(encode(message as never)) });
      }
      receive(message);
    };
    const disconnected = session.disconnected.bind(session);
    session.disconnected = () => {
      rec.closedAt = Date.now();
      events.push({ t: rec.closedAt, text: `connection ${rec.id} closed` });
      disconnected();
    };
    return session;
  };
  return { relay, conns, fullSizes, events };
}
type HookedRelay = Awaited<ReturnType<typeof startHookedRelay>>;

// -- browser helpers ----------------------------------------------------------------------

interface Player {
  name: string;
  context: BrowserContext;
  page: Page;
  problems: string[];
}

async function newPlayer(
  browser: Browser,
  name: string,
  options: Parameters<Browser["newContext"]>[0],
): Promise<Player> {
  const context = await browser.newContext(options);
  await context.addInitScript("globalThis.__RT_STATS__ = true;");
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
  });
  return { name, context, page, problems };
}

const stats = (p: Player): Promise<RealtimeStats | null> =>
  p.page.evaluate("globalThis.__rtStats ?? null") as Promise<RealtimeStats | null>;

async function restoredAfter(p: Player, t: number): Promise<number | null> {
  try {
    const s = await stats(p);
    return s?.restoredFrames.find((x) => x > t) ?? null;
  } catch {
    return null;
  }
}

/** A real touch drag on the left half of the phone: CDP touch events become pointer events. */
async function touchDrag(cdp: CDPSession): Promise<void> {
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: { x: number; y: number }[],
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 })),
    });
  await send("touchStart", [{ x: 110, y: 560 }]);
  for (let i = 1; i <= 8; i++) {
    await sleep(40);
    await send("touchMove", [{ x: 110 + i * 9, y: 560 - i * 5 }]);
  }
  await sleep(1200);
  await send("touchEnd", []);
}

interface Pose {
  x: number;
  y: number;
  tick: number;
  at: number;
}
const poseOf = async (p: Player): Promise<Pose | null> => (await stats(p))?.pose ?? null;

/** Drags until the phone's token has moved, for up to `ms`: it may still be gliding at first. */
async function phoneMoves(phone: Player, cdp: CDPSession, ms: number): Promise<number | null> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const before = await poseOf(phone);
    await touchDrag(cdp);
    await sleep(150);
    const after = await poseOf(phone);
    if (before && after) {
      const moved = Math.hypot(after.x - before.x, after.y - before.y);
      if (moved > 0.5) return moved;
    }
  }
  return null;
}

interface Room {
  host: Player;
  phone: Player;
  desk: Player;
  phoneCdp: CDPSession;
  code: string;
}

async function openRoom(browser: Browser, site: string): Promise<Room> {
  const desktop = { viewport: { width: 1280, height: 720 } };
  const host = await newPlayer(browser, "host", desktop);
  const phone = await newPlayer(browser, "phone", {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const desk = await newPlayer(browser, "desktop", desktop);
  onCleanup(async () => {
    for (const p of [host, phone, desk]) await p.context.close().catch(() => {});
  });

  await host.page.goto(`${site}/boxed-in/`);
  await host.page.fill("#games-name", "Host");
  await host.page.getByRole("button", { name: "Create game" }).click();
  await host.page.locator(".plaque strong").waitFor({ timeout: 20_000 });
  const code = (await host.page.locator(".plaque strong").innerText()).trim();
  // The small test board, through the lobby setting.
  await host.page.selectOption("#bx-map", "test");
  for (const guest of [phone, desk]) {
    await guest.page.goto(`${site}/boxed-in/`);
    await guest.page.fill("#games-name", guest.name === "phone" ? "Phone" : "Desktop");
    await guest.page.fill("#games-code", code);
    await guest.page.getByRole("button", { name: "Join", exact: true }).click();
    await guest.page.getByRole("button", { name: "I'm ready" }).click();
  }
  await host.page.getByText("Everyone's ready").waitFor({ timeout: 20_000 });
  await host.page.getByRole("button", { name: /^Start$/ }).click();
  for (const p of [host, phone, desk]) {
    await p.page.waitForFunction(
      "globalThis.__rtStats && globalThis.__rtStats.fulls.length > 0",
      undefined,
      {
        timeout: 30_000,
      },
    );
  }
  const phoneCdp = await phone.context.newCDPSession(phone.page);
  return { host, phone, desk, phoneCdp, code };
}

// -- scenarios ----------------------------------------------------------------------------

interface Outcome {
  label: string;
  /** ms from the reference point to the first restored frame, per guest. */
  restored: { name: string; ms: number | null }[];
  reference: string;
  /** ms from the physical action. */
  fromAction: { name: string; ms: number | null }[];
  relaySawClose: boolean;
  fullBytes: number;
  moved: number | null;
  returned: string;
  gate: number;
}

type Action = (room: Room, relay: HookedRelay) => Promise<{ undo?: () => Promise<void> }>;

async function scenario(
  label: string,
  browser: Browser,
  site: string,
  hooked: HookedRelay,
  gateMs: number,
  act: Action,
  returns: boolean,
): Promise<Outcome> {
  log(`\n== ${label}`);
  const errorsBefore = hooked.conns.flatMap((c) => c.errors).length;
  const room = await openRoom(browser, site);
  log(`room ${room.code}; round running, settling for 4 s`);
  await sleep(4000);
  const guests = [room.phone, room.desk];

  // The host's connection is the one that committed most recently.
  const hostConn = hooked.conns.reduce((a, b) => (b.lastCommit > a.lastCommit ? b : a));
  const commitsBefore = hostConn.commits;
  const tAction = Date.now();
  const { undo } = await act(room, hooked);
  log(`action done; host connection ${hostConn.id} had ${commitsBefore} commits`);

  // Wait for every guest's first restored, input-accepting frame after the action.
  const got = new Map<string, number>();
  const deadline = Date.now() + 15_000;
  while (got.size < guests.length && Date.now() < deadline) {
    for (const g of guests) {
      if (got.has(g.name)) continue;
      const at = await restoredAfter(g, tAction);
      if (at !== null) got.set(g.name, at);
    }
    await sleep(25);
  }
  const lastSave = hostConn.lastCommit;
  const sawClose = hostConn.closedAt !== null;
  log(
    `old host connection: ${hostConn.commits - commitsBefore} more commits after the action, ${sawClose ? "closed" : "still open"} at the relay`,
  );
  const reference = sawClose ? (hostConn.closedAt as number) : lastSave;
  const refText = sawClose ? "relay saw the close" : "last save the relay accepted";
  const restored = guests.map((g) => ({
    name: g.name,
    ms: got.has(g.name) ? (got.get(g.name) as number) - reference : null,
  }));
  const fromAction = guests.map((g) => ({
    name: g.name,
    ms: got.has(g.name) ? (got.get(g.name) as number) - tAction : null,
  }));
  const fullBytes = Math.max(
    0,
    ...hooked.fullSizes.filter((f) => f.t >= tAction - 100).map((f) => f.bytes),
  );
  log(
    `restored: ${restored.map((r) => `${r.name} ${r.ms === null ? "never" : `${fmt(r.ms, 0)} ms`}`).join(", ")} after ${refText}`,
  );

  // (e) the phone's touch stick still moves its token.
  const moved = await phoneMoves(room.phone, room.phoneCdp, 20_000);
  log(`phone touch: token ${moved === null ? "did NOT move" : `moved ${fmt(moved, 2)} units`}`);

  // (d) the old host returns and plays or spectates.
  let returned = "n/a (tab was closed)";
  if (returns && undo) {
    const tReturn = Date.now();
    await undo();
    const back = await (async () => {
      const until = Date.now() + 15_000;
      while (Date.now() < until) {
        try {
          const s = await stats(room.host);
          const full = s?.fulls.find((f) => f.at > tReturn);
          const frame = s?.restoredFrames.find((t) => t > tReturn);
          if (full && frame)
            return { full: full.at - tReturn, frame: frame - tReturn, tick: s?.pose?.tick ?? -1 };
        } catch {
          // still coming back
        }
        await sleep(100);
      }
      return null;
    })();
    if (back) {
      await sleep(1500);
      const after = await stats(room.host);
      const advanced = (after?.pose?.tick ?? -1) > back.tick;
      returned = advanced
        ? `ok: got the game ${fmt(back.full, 0)} ms after returning, input frame at ${fmt(back.frame, 0)} ms, snapshots flowing`
        : `FAILED: got the game but its snapshots did not advance (tick ${back.tick})`;
    } else returned = "FAILED: the old host never received the game within 15 s";
    // The others must still be fine after the old host came back.
    const poseA = await poseOf(room.desk);
    await sleep(1000);
    const poseB = await poseOf(room.desk);
    if (!poseA || !poseB || poseB.tick <= poseA.tick)
      returned += "; BUT the guests stopped receiving snapshots";
  }
  log(`old host: ${returned}`);

  const problems = [room.host, room.phone, room.desk].flatMap((p) =>
    p.problems.map((x) => `${p.name}: ${x}`),
  );
  if (problems.length > 0) log(`page problems: ${problems.slice(0, 3).join(" | ")}`);
  const newErrors = hooked.conns.flatMap((c) => c.errors).slice(errorsBefore);
  if (newErrors.length > 0)
    log(
      `relay errors in this scenario (${newErrors.length}): ${newErrors.slice(0, 4).join(" | ")}`,
    );
  for (const p of [room.host, room.phone, room.desk]) await p.context.close().catch(() => {});
  return {
    label,
    restored,
    reference: refText,
    fromAction,
    relaySawClose: sawClose,
    fullBytes,
    moved,
    returned,
    gate: gateMs,
  };
}

async function main(): Promise<boolean> {
  const relayWs = `ws://127.0.0.1:${RELAY_PORT}/ws`;
  const siteDir = await buildSite(relayWs, hasFlag("skip-build"));
  const site = await serveStatic(siteDir);
  const hooked = await startHookedRelay();
  log(`relay on ${relayWs}, site on ${site.url}, freeze mode ${FREEZE_MODE}`);
  const browser = await chromium.launch({ headless: !hasFlag("headed") });
  onCleanup(() => browser.close());

  const outcomes: Outcome[] = [];

  const only = (argValue("only") ?? "ABC").toUpperCase();

  if (only.includes("A"))
    outcomes.push(
      await scenario(
        "A: host tab closed",
        browser,
        site.url,
        hooked,
        1000,
        async (room) => {
          await room.host.page.close();
          return {};
        },
        false,
      ),
    );

  if (only.includes("B"))
    outcomes.push(
      await scenario(
        `B: host frozen with its socket alive (${FREEZE_MODE})`,
        browser,
        site.url,
        hooked,
        4000,
        async (room) => {
          const cdp = await room.host.context.newCDPSession(room.host.page);
          if (FREEZE_MODE === "debugger") {
            await cdp.send("Debugger.enable");
            void cdp.send("Debugger.pause").catch(() => {});
            return { undo: async () => void (await cdp.send("Debugger.resume")) };
          }
          await cdp.send("Page.enable");
          await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
          return {
            undo: async () =>
              void (await cdp.send("Page.setWebLifecycleState", { state: "active" })),
          };
        },
        true,
      ),
    );

  if (only.includes("C"))
    outcomes.push(
      await scenario(
        "C: network pulled on the host (setOffline)",
        browser,
        site.url,
        hooked,
        4000,
        async (room) => {
          await room.host.context.setOffline(true);
          return { undo: () => room.host.context.setOffline(false) };
        },
        true,
      ),
    );

  const gates: Gate[] = [];
  const rows: [string, string][] = [];
  for (const o of outcomes) {
    const worst = Math.max(...o.restored.map((r) => r.ms ?? Number.POSITIVE_INFINITY));
    const best = Math.min(...o.restored.map((r) => r.ms ?? Number.POSITIVE_INFINITY));
    // C is held to the close gate when the relay saw a close, else to the freeze gate.
    const gate = o.label.startsWith("C") ? (o.relaySawClose ? 1000 : 4000) : o.gate;
    rows.push([
      o.label,
      `${o.restored.map((r) => `${r.name} ${r.ms === null ? "never" : `${fmt(r.ms, 0)} ms`}`).join(", ")} after the ${o.reference}; from the physical action ${o.fromAction.map((r) => (r.ms === null ? "never" : `${fmt(r.ms, 0)} ms`)).join(", ")}`,
    ]);
    gates.push({
      name: `${o.label}: both guests playable within ${gate} ms of the ${o.reference}`,
      ok: Number.isFinite(worst) && worst <= gate,
      detail: `best ${fmt(best, 0)} ms, worst ${fmt(worst, 0)} ms`,
    });
    gates.push({
      name: `${o.label}: phone touch stick moves its token afterwards`,
      ok: o.moved !== null,
      detail: o.moved === null ? "no movement" : `${fmt(o.moved, 2)} units`,
    });
    if (!o.returned.startsWith("n/a")) {
      gates.push({
        name: `${o.label}: the old host returns and receives the game`,
        ok: o.returned.startsWith("ok") && !o.returned.includes("BUT"),
        detail: o.returned,
      });
    }
  }
  printTable("Handover times (one machine, loopback, headless Chromium)", rows);
  printTable("Messages", [
    [
      "full-game message (largest seen at the relay)",
      `${Math.max(...outcomes.map((o) => o.fullBytes))} B`,
    ],
    [
      "relay errors (the old host's stale messages after it returns, rejected as not-host)",
      `${hooked.conns.flatMap((c) => c.errors).length} in all`,
    ],
  ]);
  console.log(
    "\nNOT automated (owner to do on real devices): locking a hosting phone, pulling real wifi,\nthe real network's latency and the host's real upload (plan P3, run by Ian).",
  );
  return printGates(gates);
}

runMain(main);
