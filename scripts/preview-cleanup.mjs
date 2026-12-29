// Switches off old PR previews (docs/deployment.md, "Which previews stay on").
//
//   GH_TOKEN=... GITHUB_REPOSITORY=owner/name node scripts/preview-cleanup.mjs
//
//   DRY_RUN=true   only lists what would be switched off
//   MAX_AGE_DAYS   a preview goes off this many days after it started (default 7)
//   MAX_PREVIEWS   only this many of the newest previews stay on (default 10)
//
// A preview starts with the last push or with the last time the label was added, whichever is later.
// Switching off means: remove the `preview` label from the PR and say so in its preview comment.
// Argo CD then deletes the preview. A PR that also has `preview-keep` is never switched off and
// does not count towards MAX_PREVIEWS.
//
// Run by .github/workflows/preview-expiry.yml. No dependencies, so it needs no `npm ci`.
import { pathToFileURL } from "node:url";

export const LABEL = "preview";
export const KEEP_LABEL = "preview-keep";
/** First line of the one comment preview.yml keeps up to date on a PR. */
export const MARKER = "<!-- games-preview -->";

const DAY_MS = 86_400_000;

/**
 * Decides for each PR with a preview whether it stays on.
 *
 * @param prs `{ number, sha, labels, committedAt, labelledAt }[]`, times in ms. `labelledAt` is when
 *   `preview` was last added, or null when that is not known.
 * @returns the same PRs, newest first, with `off`: null (stays on), "age" or "limit".
 */
export function plan(prs, { now, maxAgeDays, maxPreviews }) {
  // The clock starts at the last push or when the label was last added. By PR number or commit alone,
  // an old preview would go off again right after somebody brought it back.
  const startedAt = (pr) => Math.max(pr.committedAt, pr.labelledAt ?? 0);
  const newestFirst = [...prs].sort((a, b) => startedAt(b) - startedAt(a) || b.number - a.number);
  let on = 0;
  return newestFirst.map((pr) => {
    if (pr.labels.includes(KEEP_LABEL)) return { ...pr, off: null };
    if (now - startedAt(pr) > maxAgeDays * DAY_MS) return { ...pr, off: "age" };
    on += 1;
    return { ...pr, off: on > maxPreviews ? "limit" : null };
  });
}

/** The PR comment for a preview that was switched off. */
export function comment(pr, { repo, maxAgeDays, maxPreviews }) {
  const commit = `[\`${pr.sha.slice(0, 7)}\`](https://github.com/${repo}/commit/${pr.sha})`;
  const why =
    pr.off === "age"
      ? `it is more than ${maxAgeDays} days since the last push and since it got the \`${LABEL}\` label`
      : `only the newest ${maxPreviews} previews stay on`;
  return `${MARKER}
### Preview switched off

The preview for this PR (${commit}) was removed because ${why}.

Add the \`${LABEL}\` label again to bring it back, at the same address. Add \`${KEEP_LABEL}\` too to
keep it until this PR is merged or closed.`;
}

/** One node of the GraphQL answer as `plan` wants it. */
export function fromNode(node) {
  const labelled = node.timelineItems.nodes
    .filter((event) => event.label?.name === LABEL)
    .map((event) => Date.parse(event.createdAt));
  return {
    number: node.number,
    sha: node.headRefOid,
    labels: node.labels.nodes.map((label) => label.name),
    committedAt: Date.parse(node.commits.nodes[0].commit.committedDate),
    labelledAt: labelled.length > 0 ? Math.max(...labelled) : null,
  };
}

const QUERY = `query($owner: String!, $name: String!, $label: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, labels: [$label], first: 50, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        isCrossRepository
        headRefOid
        labels(first: 50) { nodes { name } }
        commits(last: 1) { nodes { commit { committedDate } } }
        timelineItems(itemTypes: [LABELED_EVENT], last: 50) {
          nodes { ... on LabeledEvent { createdAt label { name } } }
        }
      }
    }
  }
}`;

function github(token) {
  return async (method, path, body) => {
    const response = await fetch(`https://api.github.com${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    // The label is already gone: somebody was first.
    if (method === "DELETE" && response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    }
    return response.status === 204 ? null : response.json();
  };
}

async function readPreviews(api, repo) {
  const [owner, name] = repo.split("/");
  const prs = [];
  let after = null;
  do {
    const answer = await api("POST", "/graphql", {
      query: QUERY,
      variables: { owner, name, label: LABEL, after },
    });
    if (answer.errors) throw new Error(`GraphQL: ${JSON.stringify(answer.errors)}`);
    const { nodes, pageInfo } = answer.data.repository.pullRequests;
    // Fork PRs never get a preview, label or not.
    prs.push(...nodes.filter((node) => !node.isCrossRepository).map(fromNode));
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after);
  return prs;
}

async function switchOff(api, pr, options) {
  const issue = `/repos/${options.repo}/issues/${pr.number}`;
  await api("DELETE", `${issue}/labels/${LABEL}`);
  // GitHub starts no workflow for a label removed with GITHUB_TOKEN, so preview.yml does not
  // update the comment. Do it here.
  const body = comment(pr, options);
  for (let page = 1; ; page++) {
    const comments = await api("GET", `${issue}/comments?per_page=100&page=${page}`);
    const own = comments.find(
      (c) => c.user?.login === "github-actions[bot]" && c.body.startsWith(MARKER),
    );
    if (own) {
      await api("PATCH", `/repos/${options.repo}/issues/comments/${own.id}`, { body });
      return;
    }
    if (comments.length < 100) break;
  }
  await api("POST", `${issue}/comments`, { body });
}

function positiveNumber(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be 1 or more`);
  return value;
}

async function main() {
  const { GH_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!token || !repo) throw new Error("Set GH_TOKEN and GITHUB_REPOSITORY");
  const dryRun = process.env.DRY_RUN === "true";
  const options = {
    repo,
    now: Date.now(),
    maxAgeDays: positiveNumber("MAX_AGE_DAYS", 7),
    maxPreviews: positiveNumber("MAX_PREVIEWS", 10),
  };
  const api = github(token);
  const prs = plan(await readPreviews(api, repo), options);
  if (dryRun) console.log("Dry run: nothing will be changed");
  if (prs.length === 0) console.log(`No open PRs with the ${LABEL} label`);
  for (const pr of prs) {
    if (!pr.off) {
      console.log(`#${pr.number}: on${pr.labels.includes(KEEP_LABEL) ? ` (${KEEP_LABEL})` : ""}`);
      continue;
    }
    console.log(`#${pr.number}: ${dryRun ? "would go off" : "going off"} (${pr.off})`);
    if (dryRun) continue;
    try {
      await switchOff(api, pr, options);
    } catch (error) {
      // One PR that fails must not keep the others on.
      console.error(`::error::#${pr.number}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
