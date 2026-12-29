/**
 * Takes a report of a player and makes an issue of it in the private repository for that (docs/feedback.md). It has no database and
 * keeps nothing: what a report holds goes to GitHub, and nowhere in a log.
 *
 * In this order, so whatever costs something comes last:
 *   1. it comes from a page of ours;
 *   2. the server has its keys;
 *   3. it is not too big, and every part of it is what it should be;
 *   4. Cloudflare Turnstile says that it is no robot;
 *   5. there were not too many already;
 *   6. the issue is made, then its files are kept, and then the issue gets a link to them.
 */
import {
  type Answer,
  type Config,
  type Details,
  type FileField,
  isKind,
  isSane,
  LIMITS,
  MOST_BYTES,
  PROBLEMS,
  type Problem,
} from "@games/feedback";
import { filesOf } from "./files";
import { type Fetch, GitHub, Refused } from "./github";
import { type Files, issueOf, type Known, MOST_TEXT, type Report } from "./issue";
import { Limits } from "./limits";

export interface Settings {
  /** Pages that may send, such as `https://games.wijma.cloud`. */
  origins: readonly string[];
  /** Also the previews of pull requests. */
  previews: boolean;
  /** `owner/name`. */
  repository: string | null;
  githubToken: string | null;
  turnstileSecret: string | null;
  siteKey: string | null;
  known: Known;
  fetch?: Fetch;
  now?: () => number;
  /** Hears what went wrong with GitHub or Turnstile: never anything of a player. */
  log?: (line: string) => void;
}

const TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const PREVIEW = /^https:\/\/games-pr-([1-9]\d{0,6})\.wijma\.cloud$/;
/** Reports that are looked at at the same time. Unpacking a save takes some memory. */
const AT_ONCE = 4;

class No extends Error {
  constructor(
    readonly problem: Problem,
    readonly file?: FileField,
  ) {
    super(problem);
  }
}

/** The whole body, and never more than it may be. */
async function bodyOf(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get("content-length") ?? 0) > MOST_BYTES) throw new No("big");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const { done, value } = (await reader?.read()) ?? { done: true };
    if (done || !value) break;
    size += value.length;
    if (size > MOST_BYTES) throw new No("big");
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

async function formOf(request: Request): Promise<FormData> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type)) throw new No("bad");
  const body = await bodyOf(request);
  let form: FormData;
  try {
    form = await new Response(body, { headers: { "content-type": type } }).formData();
  } catch {
    throw new No("bad");
  }
  if ([...form.keys()].length > LIMITS.parts) throw new No("bad");
  return form;
}

/** The few things in it that the server itself reads. The rest is only shown. */
function detailsOf(text: FormDataEntryValue | null): Details {
  if (typeof text !== "string") throw new No("bad");
  if (Buffer.byteLength(text) > LIMITS.details) throw new No("big");
  let own: unknown;
  try {
    own = JSON.parse(text);
  } catch {
    throw new No("bad");
  }
  if (!isSane(own)) throw new No("bad");
  const { game, build } = own as Partial<Details>;
  if (typeof game?.id !== "string" || typeof game.title !== "string") throw new No("bad");
  if (typeof build?.version !== "string") throw new No("bad");
  return own as Details;
}

export function createFeedback(settings: Settings) {
  const { repository, githubToken, turnstileSecret, siteKey, known } = settings;
  const fetcher: Fetch = settings.fetch ?? ((url, init) => fetch(url, init));
  const log = settings.log ?? (() => {});
  const now = settings.now ?? Date.now;
  // A busy day of the previews does not take the place of who plays the real thing.
  const limits = { release: new Limits(), preview: new Limits() };
  const github = repository && githubToken ? new GitHub(repository, githubToken, fetcher) : null;
  const ready = github && turnstileSecret && siteKey ? { github, turnstileSecret } : null;
  let busy = 0;

  /** Null: not a page of ours. */
  const pageOf = (origin: string): { preview: number | null } | null => {
    if (settings.origins.includes(origin)) return { preview: null };
    const pull = settings.previews ? PREVIEW.exec(origin)?.[1] : undefined;
    return pull ? { preview: Number(pull) } : null;
  };

  async function isHuman(secret: string, token: string, origin: string, address: string | null) {
    const body = new URLSearchParams({ secret, response: token });
    if (address) body.set("remoteip", address);
    try {
      const signal = AbortSignal.timeout(8000);
      const answer = await fetcher(TURNSTILE, { method: "POST", body, signal });
      const said = (await answer.json()) as { success?: unknown; hostname?: unknown };
      // A check that was solved on another page does not count here.
      return said.success === true && said.hostname === new URL(origin).hostname;
    } catch (e) {
      log(`turnstile: ${(e as Error).name}`);
      return false;
    }
  }

  async function take(
    request: Request,
    origin: string,
    preview: number | null,
    address: string | null,
  ): Promise<number> {
    if (!ready || !repository) throw new No("unavailable");
    const form = await formOf(request);
    const [text, kind, token] = ["message", "kind", "token"].map((k) => form.get(k));
    const message = typeof text === "string" ? text.trim() : "";
    const { length } = Array.from(message);
    if (length < 1 || length > LIMITS.message) throw new No("bad");
    if (kind !== null && !isKind(kind)) throw new No("bad");
    if (typeof token !== "string" || token === "" || token.length > 4096) throw new No("robot");
    const report: Report = {
      ...{ message, kind: kind ?? null, preview },
      details: detailsOf(form.get("details") ?? null),
    };
    const files = await filesOf(form);
    if (!Array.isArray(files)) throw new No(files.problem, files.file);
    const names = files.map((f) => f.name);
    const issue = (state: Files) => issueOf(report, state, known, repository);
    // With the longest number there is. GitHub would only say no after somebody waited for it.
    const longest = issue({ state: "kept", names, number: Number.MAX_SAFE_INTEGER });
    if (longest.body.length > MOST_TEXT) throw new No("big");

    if (!(await isHuman(ready.turnstileSecret, token, origin, address))) throw new No("robot");
    // Without an address everybody shares one count, so then it still ends somewhere.
    const undo = limits[preview === null ? "release" : "preview"].hit(address ?? "all", now());
    if (!undo) throw new No("often");

    let number: number;
    try {
      number = await ready.github.open(issue({ state: "making", names }));
    } catch (e) {
      log(`github: ${(e as Error).message}`);
      // Only when there surely is no issue. Else they could make one after the other.
      if (e instanceof Refused) undo();
      throw new No("failed");
    }
    if (files.length === 0) return number;
    // The words matter most. Without its files a report is still sent, and it says so.
    let state: Files = { state: "kept", names, number };
    try {
      await ready.github.keep(number, files);
    } catch (e) {
      log(`github, files: ${(e as Error).message}`);
      state = { state: "failed", names };
    }
    try {
      await ready.github.write(number, issue(state).body);
    } catch (e) {
      log(`github, link: ${(e as Error).message}`);
    }
    return number;
  }

  /** `address`: of who sends it, or null when nobody can tell. */
  return async function handle(request: Request, address: string | null): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") return new Response("ok\n");
    const origin = request.headers.get("origin") ?? "";
    const page = pageOf(origin);
    const headers = new Headers({
      ...{ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin" },
      ...(page && { "Access-Control-Allow-Origin": origin }),
    });
    const say = (body: Answer | Config, status: number) => Response.json(body, { status, headers });
    const no = (problem: Problem, file?: FileField) =>
      say({ problem, ...(file && { file }) }, PROBLEMS[problem]);

    if (!["/config", "/report"].includes(pathname)) return new Response(null, { status: 404 });
    if (!page) return no("origin");
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET, POST");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      headers.set("Access-Control-Max-Age", "600");
      return new Response(null, { status: 204, headers });
    }
    if (pathname === "/config" && request.method === "GET") {
      return say({ siteKey: ready ? siteKey : null }, 200);
    }
    if (pathname !== "/report" || request.method !== "POST") {
      return new Response(null, { status: 405, headers });
    }
    if (busy >= AT_ONCE) return no("often");
    busy++;
    try {
      return say({ number: await take(request, origin, page.preview, address) }, 201);
    } catch (e) {
      if (e instanceof No) return no(e.problem, e.file);
      log(`report: ${(e as Error).name}`);
      return no("failed");
    } finally {
      busy--;
    }
  };
}
