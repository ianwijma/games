/** What this server asks GitHub: to make an issue, to change its text, and to keep files on a branch of their own. */
import type { Attached } from "./files";
import { BRANCH, folderOf } from "./issue";

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** Milliseconds one question may take. A report asks some eight of them. */
const PATIENCE = 12_000;
/** Two reports at once both move the branch. The second one tries again from where it is then. */
const TRIES = 3;

/** Whether GitHub surely made nothing: a clear no. After an error of its own, or no answer, there may be an issue. */
export class Refused extends Error {}

const shaOf = (v: unknown): string => {
  const sha = (v as { sha?: unknown } | null)?.sha;
  if (typeof sha !== "string" || !/^[0-9a-f]{40,64}$/.test(sha)) throw new Error("no sha");
  return sha;
};

export class GitHub {
  constructor(
    private readonly repository: string,
    private readonly token: string,
    private readonly fetch: Fetch,
  ) {}

  private async ask(method: string, path: string, body?: unknown) {
    const answer = await this.fetch(`https://api.github.com/repos/${this.repository}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "games-feedback",
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(PATIENCE),
    });
    const { ok, status } = answer;
    return { ok, status, json: ok ? ((await answer.json()) as Record<string, unknown>) : null };
  }

  /** Its number. */
  async open(issue: { title: string; body: string; labels: string[] }): Promise<number> {
    const { ok, status, json } = await this.ask("POST", "issues", issue);
    if (!ok) {
      const why = `issues answered ${status}`;
      throw status < 500 ? new Refused(why) : new Error(why);
    }
    const number = json?.number;
    if (!Number.isSafeInteger(number) || (number as number) <= 0) throw new Error("no number");
    return number as number;
  }

  async write(number: number, body: string): Promise<void> {
    const { ok, status } = await this.ask("PATCH", `issues/${number}`, { body });
    if (!ok) throw new Error(`issue answered ${status}`);
  }

  /** All files of one report in one commit. Throws when they are not there afterwards. */
  async keep(number: number, files: readonly Attached[]): Promise<void> {
    const made = async (path: string, body: unknown) => {
      const { status, json } = await this.ask("POST", `git/${path}`, body);
      if (!json) throw new Error(`${path} answered ${status}`);
      return shaOf(json);
    };
    const tree = await Promise.all(
      files.map(async ({ name, bytes }) => {
        const content = Buffer.from(bytes).toString("base64");
        const sha = await made("blobs", { content, encoding: "base64" });
        return { path: `${folderOf(number)}/${name}`, mode: "100644", type: "blob", sha };
      }),
    );
    for (let k = 0; k < TRIES; k++) {
      const ref = await this.ask("GET", `git/ref/heads/${BRANCH}`);
      if (!ref.json && ref.status !== 404) throw new Error(`ref answered ${ref.status}`);
      // The first report of all makes the branch, with nothing else on it.
      const head = ref.json ? shaOf(ref.json.object) : null;
      const base = head && shaOf((await this.ask("GET", `git/commits/${head}`)).json?.tree);
      const own = await made("trees", { ...(base && { base_tree: base }), tree });
      const message = `Files of report ${number}`;
      const sha = await made("commits", { message, tree: own, parents: head ? [head] : [] });
      const moved = head
        ? await this.ask("PATCH", `git/refs/heads/${BRANCH}`, { sha, force: false })
        : await this.ask("POST", "git/refs", { ref: `refs/heads/${BRANCH}`, sha });
      if (moved.ok) return;
      // Another report was first.
      if (moved.status !== 422 && moved.status !== 409) break;
    }
    throw new Error("the branch did not move");
  }
}
