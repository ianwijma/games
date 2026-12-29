/** Reads the settings from the environment and listens. What each of them is for: docs/feedback.md. */
import { createServer, type IncomingMessage } from "node:http";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { createFeedback } from "./server";

const { env } = process;
const text = (name: string) => env[name]?.trim() || null;
const fail = (why: string): never => {
  console.error(`feedback: ${why}`);
  process.exit(1);
};

const repository = text("FEEDBACK_REPOSITORY");
// Wrong is worse than missing: it would send what players wrote to somebody else.
if (repository && !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
  fail(`FEEDBACK_REPOSITORY must be owner/name, got "${repository}"`);
}
const origins = (text("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim());
/** `scripts/build.mjs` puts a constant in this very spot, so it has to stay written out like this. */
const known = JSON.parse(process.env.BUILT ?? '{"version":"0.0.0","games":[]}');
const ipHeader = text("CLIENT_IP_HEADER")?.toLowerCase() ?? null;
const port = Number(env.PORT ?? 6868);

const handle = createFeedback({
  origins: origins.filter(Boolean),
  previews: text("ALLOW_PREVIEWS") === "true",
  repository,
  githubToken: text("FEEDBACK_GITHUB_TOKEN"),
  turnstileSecret: text("TURNSTILE_SECRET"),
  siteKey: text("TURNSTILE_SITE_KEY"),
  known,
  log: (line) => console.error(`feedback: ${line}`),
});

/** Only from the header that the proxy in front sets. Without one it is the proxy itself, for everybody the same. */
function addressOf(req: IncomingMessage): string | null {
  const own = ipHeader ? req.headers[ipHeader] : req.socket.remoteAddress;
  return typeof own === "string" && isIP(own.trim()) ? own.trim() : null;
}

const server = createServer(async (req, res) => {
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (typeof value === "string") headers.set(name, value);
    }
    const { method = "GET" } = req;
    const body = method === "POST" ? (Readable.toWeb(req) as ReadableStream) : null;
    const request = new Request(new URL(req.url ?? "/", "http://feedback"), {
      ...{ method, headers, body },
      // Node wants to know that the answer only comes after the whole question.
      ...(body && { duplex: "half" }),
    } as RequestInit);
    const answer = await handle(request, addressOf(req));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
    // Whoever still sends after a no is not listened to.
    if (!req.complete) req.destroy();
  } catch (e) {
    console.error(`feedback: ${(e as Error).name}`);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
// A slow line may take its time for a report, but nobody keeps a line open for nothing.
Object.assign(server, { requestTimeout: 60_000, headersTimeout: 10_000 });
server.listen(port, env.HOST ?? "0.0.0.0", () => {
  const needs = ["FEEDBACK_REPOSITORY", "FEEDBACK_GITHUB_TOKEN"];
  const gone = [...needs, "TURNSTILE_SECRET", "TURNSTILE_SITE_KEY"].filter((name) => !text(name));
  console.log(
    `feedback listening on :${port} (version ${known.version}, origins: ${origins.join(",") || "none"}, ${
      gone.length > 0 ? `cannot send, missing: ${gone.join(", ")}` : `sends to ${repository}`
    })`,
  );
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
