/** A report from a page to GitHub, with a GitHub and a Turnstile that only pretend. */
import { gzipSync } from "node:zlib";
import { type Details, LIMITS, MOST_BYTES } from "@games/feedback";
import { beforeEach, describe, expect, test } from "vitest";
import { PER_DAY, PER_HOUR } from "./limits";
import { createFeedback, type Settings } from "./server";

const SITE = "https://games.wijma.cloud";
const PREVIEW = "https://games-pr-160.wijma.cloud";
const sha = (n: number) => n.toString(16).padStart(40, "a");

interface Asked {
  method: string;
  path: string;
  body: Record<string, unknown>;
}
/** What GitHub was asked, and what it says when it is not in a good mood. */
let asked: Asked[];
let moods: Record<string, number[]>;
/** What Turnstile was asked: the secret, the token and the address. */
let robots: (string | null)[][];
let human: { success: boolean; hostname: string };
let lines: string[];
let clock: number;
let handle: ReturnType<typeof createFeedback>;

async function pretend(url: string, init: RequestInit): Promise<Response> {
  const { hostname, pathname } = new URL(url);
  if (hostname === "challenges.cloudflare.com") {
    const own = init.body as URLSearchParams;
    robots.push(["secret", "response", "remoteip"].map((name) => own.get(name)));
    return Response.json(human);
  }
  expect(hostname).toBe("api.github.com");
  expect(new Headers(init.headers).get("authorization")).toBe("Bearer gh-key");
  const path = pathname.replace("/repos/ann/reports/", "");
  const method = init.method ?? "GET";
  asked.push({ method, path, body: init.body ? JSON.parse(init.body as string) : {} });
  const mood = moods[`${method} ${path}`]?.shift();
  if (mood === 0) throw new TypeError("no line");
  if (mood && mood >= 400) return Response.json({ message: "no" }, { status: mood });
  if (path === "issues") return Response.json({ number: 42 }, { status: 201 });
  if (path === `git/ref/heads/attachments`) return Response.json({ object: { sha: sha(1) } });
  if (path.startsWith("git/commits/")) return Response.json({ tree: { sha: sha(2) } });
  return Response.json({ sha: sha(asked.length + 10) }, { status: 201 });
}

const settings = (own: Partial<Settings> = {}): Settings => ({
  ...{ origins: [SITE], previews: true, repository: "ann/reports", githubToken: "gh-key" },
  ...{ turnstileSecret: "ts-key", siteKey: "site-key" },
  known: { version: "0.5.0", games: ["crime-or-die", "ohno"] },
  ...{ fetch: pretend, now: () => clock, log: (line: string) => lines.push(line) },
  ...own,
});
beforeEach(() => {
  [asked, moods, robots, lines, clock] = [[], {}, [], [], 1_800_000_000_000];
  human = { success: true, hostname: "games.wijma.cloud" };
  handle = createFeedback(settings());
});

const details = (own: Partial<Details> = {}): Details => ({
  build: { version: "0.5.0", preview: false },
  game: { id: "crime-or-die", title: "Crime or Die", state: { day: 3 } },
  page: { path: "/crime-or-die/", app: false },
  ...{ device: {}, screen: {}, errors: [], leftOut: [] },
  ...own,
});
const webp = () => {
  const own = Buffer.alloc(60);
  own.write("RIFF", 0);
  own.writeUInt32LE(52, 4);
  own.write("WEBPVP8 ", 8);
  return own;
};
const save = (value: unknown = { world: 1 }) => gzipSync(JSON.stringify(value));

type Parts = Record<string, string | Uint8Array | null>;
function formOf(parts: Parts = {}) {
  const form = new FormData();
  const usual = { message: "The bus is on fire", kind: "bug", token: "tok" };
  const all: Parts = { ...usual, details: JSON.stringify(details()), ...parts };
  for (const [name, v] of Object.entries(all)) {
    if (v !== null) form.set(name, typeof v === "string" ? v : new Blob([Buffer.from(v)]));
  }
  return form;
}
async function send(parts: Parts = {}, origin = SITE, address: string | null = "1.2.3.4") {
  const request = new Request("http://feedback/report", {
    ...{ method: "POST", headers: { origin }, body: formOf(parts) },
  });
  const answer = await handle(request, address);
  return { status: answer.status, says: await answer.json(), headers: answer.headers };
}
type Issue = { title: string; body: string; labels: string[] };
const issue = () => asked.find((a) => a.path === "issues")?.body as Issue;
const last = () => asked.at(-1)?.body.body as string;

describe("a report", () => {
  test("becomes an issue, and whoever sent it hears its number", async () => {
    const { status, says, headers } = await send();
    expect([status, says]).toEqual([201, { number: 42 }]);
    expect(headers.get("access-control-allow-origin")).toBe(SITE);
    expect(issue().title).toBe("Crime or Die: The bus is on fire");
    expect(issue().labels).toEqual(["from-game", "release", "crime-or-die", "v0.5.0", "bug"]);
    expect(issue().body).toContain('"day": 3');
    expect(issue().body).toContain("Not there: picture (not said), save (not said).");
    expect(robots).toEqual([["ts-key", "tok", "1.2.3.4"]]);
    // Without files there is nothing more to ask.
    expect(asked).toHaveLength(1);
  });

  test("with its files: they are kept in one commit, and the issue shows them", async () => {
    await send({ picture: webp(), save: save() });
    expect(issue().body).toContain("They get a link here once they are");
    const [picture, kept] = ["reports/42/picture.webp", "reports/42/save.json.gz"];
    expect(asked.find((a) => a.path === "git/trees")?.body).toMatchObject({
      base_tree: sha(2),
      tree: [{ path: picture }, { path: kept }],
    });
    expect(asked.filter((a) => a.path === "git/commits")).toHaveLength(1);
    expect(asked.at(-1)).toMatchObject({ method: "PATCH", path: "issues/42" });
    const at = "https://github.com/ann/reports/blob/attachments/reports/42";
    expect(last()).toContain(`![The game](${at}/picture.webp?raw=true)`);
    expect(last()).toContain(`[save.json.gz](${at}/save.json.gz)`);
    expect(last()).not.toContain("Not there");
  });

  test("from a preview says which one, and has no label of a release", async () => {
    human.hostname = "games-pr-160.wijma.cloud";
    expect((await send({}, PREVIEW)).status).toBe(201);
    expect(issue().labels).toEqual(["from-game", "preview", "crime-or-die", "pr-160", "bug"]);
    expect(issue().body).toContain("https://github.com/ianwijma/games/pull/160");
  });

  test("makes no labels out of what a page says", async () => {
    const own = (version: string, id: string) => {
      const said = details({ build: { version, preview: false }, game: { id, title: "X" } });
      return send({ kind: null, details: JSON.stringify(said) });
    };
    const wrong = { "9.9.9": "spam", "<b>": "a b", "0.5.1": "x" };
    for (const [version, id] of Object.entries(wrong)) {
      asked = [];
      expect((await own(version, id)).status).toBe(201);
      expect(issue().labels).toEqual(["from-game", "release"]);
      expect(issue().title).toMatch(/^A game: /);
    }
    asked = [];
    // Somebody who still plays the release before this one.
    await own("0.4.1", "ohno");
    expect(issue().labels).toContain("v0.4.1");
  });

  test("pings nobody, links nothing, and stays in its block", async () => {
    const message = "@ann see #12\n```\n# Big\n````\n<img src=x> </details>";
    await send({ message });
    const { title, body } = issue();
    expect(title).not.toMatch(/@ann|#12/);
    expect(body).not.toMatch(/@ann|#12/);
    const fence = /^(`+)text\n/.exec(body)?.[1] ?? "";
    expect(fence.length).toBe(5);
    expect(body.split(`\n${fence}\n`)[0]).toContain("</details>");
  });
});

describe("what does not get through", () => {
  const nothing = () => expect([asked, robots]).toEqual([[], []]);

  test("another site, also one that looks like ours", async () => {
    const evil = ["https://evil.example", `${SITE}.evil.example`, "https://games-pr-0.wijma.cloud"];
    for (const origin of ["", "null", ...evil]) {
      const { status, says, headers } = await send({}, origin);
      expect([status, says], origin).toEqual([403, { problem: "origin" }]);
      expect(headers.get("access-control-allow-origin")).toBeNull();
    }
    handle = createFeedback(settings({ previews: false }));
    expect((await send({}, PREVIEW)).status).toBe(403);
    nothing();
  });

  test("anything, as long as a key is missing", async () => {
    for (const gone of ["repository", "githubToken", "turnstileSecret", "siteKey"] as const) {
      handle = createFeedback(settings({ [gone]: null }));
      expect((await send()).says, gone).toEqual({ problem: "unavailable" });
      const config = new Request("http://f/config", { headers: { origin: SITE } });
      expect(await (await handle(config, null)).json(), gone).toEqual({ siteKey: null });
    }
    nothing();
  });

  test("a message, a kind or details that are not right", async () => {
    const wrong: Parts[] = [
      ...[{ message: " \n" }, { message: "x".repeat(LIMITS.message + 1) }, { message: null }],
      ...["{", "[]", "{}", null].map((text) => ({ details: text })),
      ...[{ kind: "spam" }, { extra: new Uint8Array(3) }],
    ];
    for (const parts of wrong) {
      const { says } = await send(parts);
      expect(says, JSON.stringify(parts).slice(0, 60)).toEqual({ problem: "bad" });
    }
    const much = JSON.stringify({ ...details(), more: "x".repeat(LIMITS.details) });
    expect((await send({ details: much })).says).toEqual({ problem: "big" });
    const plain = { method: "POST", headers: { origin: SITE }, body: "hi" };
    expect((await handle(new Request("http://f/report", plain), null)).status).toBe(400);
    nothing();
  });

  test("a file that is not what it says, or too big, also after unpacking", async () => {
    const tail = Buffer.concat([webp(), Buffer.from("more")]);
    const svg = Buffer.from("<svg onload=alert(1)>".padEnd(200));
    const bomb = gzipSync(Buffer.alloc(LIMITS.unzipped + 10, 32));
    const cases = [
      ...[svg, tail].map((bytes) => ["bad", "picture", bytes] as const),
      ["big", "picture", new Uint8Array(LIMITS.picture + 1)] as const,
      ...[Buffer.from('{"a":1}'), gzipSync("no json")].map((b) => ["bad", "save", b] as const),
      ["big", "save", bomb] as const,
    ];
    for (const [problem, file, bytes] of cases) {
      expect((await send({ [file]: bytes })).says).toEqual({ problem, file });
    }
    nothing();
  });

  test("a body that is too big, also when it does not say so", async () => {
    let sent = 0;
    const endless = new ReadableStream({
      pull(c) {
        sent += 65_536;
        c.enqueue(new Uint8Array(65_536));
      },
    });
    const headers = { origin: SITE, "content-type": "multipart/form-data; boundary=x" };
    const init = { method: "POST", headers, body: endless, duplex: "half" } as RequestInit;
    const answer = await handle(new Request("http://f/report", init), null);
    expect(await answer.json()).toEqual({ problem: "big" });
    expect(sent).toBeLessThan(MOST_BYTES + 5 * 65_536);
    nothing();
  });

  test("a robot, or a check that was solved on another page", async () => {
    human.success = false;
    expect((await send()).says).toEqual({ problem: "robot" });
    human = { success: true, hostname: "evil.example" };
    expect((await send()).says).toEqual({ problem: "robot" });
    expect((await send({ token: null })).says).toEqual({ problem: "robot" });
    expect(asked).toEqual([]);
  });
});

describe("how many", () => {
  test("so many an hour from one address, and another one still can", async () => {
    for (let k = 0; k < PER_HOUR; k++) expect((await send()).status).toBe(201);
    expect(await send()).toMatchObject({ status: 429, says: { problem: "often" } });
    expect((await send({}, SITE, "5.6.7.8")).status).toBe(201);
    clock += 61 * 60 * 1000;
    expect((await send()).status).toBe(201);
  });

  test("so many a day in all, and the previews have a count of their own", async () => {
    for (let k = 0; k < PER_DAY; k++) {
      expect((await send({}, SITE, `10.0.${k >> 3}.${k}`)).status).toBe(201);
    }
    expect((await send({}, SITE, "9.9.9.9")).status).toBe(429);
    human.hostname = "games-pr-160.wijma.cloud";
    expect((await send({}, PREVIEW, "9.9.9.9")).status).toBe(201);
  });

  test("a clear no of GitHub does not count, and when nobody knows it does", async () => {
    const no = Array.from({ length: PER_HOUR + 5 }, () => 403);
    const unknown = Array.from({ length: PER_HOUR }, (_, k) => (k % 2 ? 502 : 0));
    moods["POST issues"] = [...no, ...unknown];
    for (const _ of [...no, ...unknown]) {
      expect((await send()).says).toEqual({ problem: "failed" });
    }
    expect((await send()).says).toEqual({ problem: "often" });
  });
});

describe("when GitHub has a bad day", () => {
  test("the report is sent without its files, and says so", async () => {
    moods["POST git/blobs"] = [500, 500];
    expect((await send({ picture: webp() })).says).toEqual({ number: 42 });
    expect(last()).toContain("These files could not be kept: picture.webp.");
  });

  test("two reports at once: the second one goes on from the first", async () => {
    moods["PATCH git/refs/heads/attachments"] = [422];
    await send({ picture: webp() });
    expect(asked.filter((a) => a.path === "git/commits")).toHaveLength(2);
    // The picture itself is not sent again.
    expect(asked.filter((a) => a.path === "git/blobs")).toHaveLength(1);
    expect(last()).toContain("![The game]");
  });

  test("the first report of all makes the branch", async () => {
    moods["GET git/ref/heads/attachments"] = [404];
    await send({ picture: webp() });
    expect(asked.find((a) => a.path === "git/trees")?.body.base_tree).toBeUndefined();
    expect(asked.find((a) => a.path === "git/commits")?.body.parents).toEqual([]);
    expect(asked.find((a) => a.path === "git/refs")?.body.ref).toBe("refs/heads/attachments");
  });

  test("nothing of the player is in the log", async () => {
    moods["POST issues"] = [500];
    await send({ message: "my secret words" });
    expect(lines.join("\n")).toContain("issues answered 500");
    expect(lines.join("\n")).not.toMatch(/secret words|1\.2\.3\.4|gh-key|ts-key/);
  });
});

describe("the other doors", () => {
  const ask = (path: string, method = "GET", origin = SITE) =>
    handle(new Request(`http://f${path}`, { method, headers: { origin } }), null);

  test("the page gets the key for the check, and only our pages do", async () => {
    expect(await (await ask("/config")).json()).toEqual({ siteKey: "site-key" });
    expect((await ask("/config", "GET", "https://evil.example")).status).toBe(403);
  });
  test("a browser may ask first", async () => {
    const answer = await ask("/report", "OPTIONS");
    expect(answer.status).toBe(204);
    expect(answer.headers.get("access-control-allow-methods")).toContain("POST");
    expect(answer.headers.get("access-control-allow-origin")).toBe(SITE);
  });
  test("it says that it is alive, to everybody", async () => {
    expect((await ask("/healthz", "GET", "")).status).toBe(200);
  });
  test("there is nothing else", async () => {
    expect((await ask("/")).status).toBe(404);
    expect((await ask("/report")).status).toBe(405);
  });
});
