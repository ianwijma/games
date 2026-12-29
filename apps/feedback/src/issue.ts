/**
 * The issue a report becomes. Whatever a player wrote is shown as plain text: it pings nobody, links nothing and cannot close the
 * block it stands in. Labels are only made from what this server knows itself.
 */
import { type Details, FILES, type Kind } from "@games/feedback";

/** GitHub takes no more characters than this in one issue. */
export const MOST_TEXT = 65_536;
const TITLE = 70;
/** Nobody sees it, and it breaks a mention or a number of an issue. */
const GAP = "\u200b";
const GAMES = "https://github.com/ianwijma/games";
/** Where the files are: a branch of its own, so nobody downloads them with the rest. */
export const BRANCH = "attachments";
export const folderOf = (issue: number) => `reports/${issue}`;

export interface Report {
  message: string;
  kind: Kind | null;
  details: Details;
  /** The number of the pull request, when it came from its preview. */
  preview: number | null;
}
/** What this build of the server knows: its own version, and the games of that release. */
export interface Known {
  version: string;
  games: readonly string[];
}
/** making: the files are not there yet. failed: they could not be kept. */
export type Files =
  | { state: "making" | "failed"; names: readonly string[] }
  | { state: "kept"; names: readonly string[]; number: number };

const quiet = (text: string) => text.replace(/@/g, `@${GAP}`).replace(/#(?=\w)/g, `#${GAP}`);
/** A block that the text in it cannot close: with one more backtick than the longest row in there. */
function block(text: string, language: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((row) => row.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${text}\n${fence}`;
}

const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
/** Whether a page can really have that version: a release, and not one from the future. */
export function isRelease(version: unknown, own: string): version is string {
  const [a, b] = [typeof version === "string" ? VERSION.exec(version) : null, VERSION.exec(own)];
  if (!a || !b) return false;
  for (let k = 1; k <= 3; k++) {
    const by = Number(a[k]) - Number(b[k]);
    if (by !== 0) return by < 0;
  }
  return true;
}

export function labelsOf({ kind, details, preview }: Report, known: Known): string[] {
  const { id } = details.game;
  const { version } = details.build;
  const release = isRelease(version, known.version) ? [`v${version}`] : [];
  return [
    "from-game",
    preview === null ? "release" : "preview",
    ...(known.games.includes(id) ? [id] : []),
    ...(preview === null ? release : [`pr-${preview}`]),
    ...(kind ? [kind] : []),
  ];
}

function filesPart(files: Files, repository: string, details: Details): string {
  const lines: string[] = [];
  const { names } = files;
  const all = names.join(", ");
  if (names.length > 0 && files.state === "making") {
    // Stays only when the next step fails, and says where to look then.
    lines.push(`Files: ${all}. They get a link here once they are on the \`${BRANCH}\` branch.`);
  } else if (names.length > 0 && files.state === "failed") {
    lines.push(`These files could not be kept: ${all}.`);
  } else if (files.state === "kept") {
    const link = (name: string) =>
      `https://github.com/${repository}/blob/${BRANCH}/${folderOf(files.number)}/${name}`;
    const picture = names.find((name) => name.startsWith("picture."));
    if (picture) lines.push(`![The game](${link(picture)}?raw=true)`, "");
    for (const name of names) lines.push(`- [${name}](${link(name)})`);
    if (names.includes("save.json.gz")) {
      lines.push("", "To play it: create a room of this game, World, Import, and pick the file.");
    }
  }
  const out = FILES.filter((file) => !names.some((name) => name.startsWith(`${file}.`)));
  const said = Array.isArray(details.leftOut) ? details.leftOut : [];
  const whyOf = (file: string) => {
    const why = said.find((o) => o?.file === file)?.why;
    // Only words this server knows.
    return ["none", "failed", "big", "refused"].includes(why as string) ? why : "not said";
  };
  const gone = out.map((file) => `${file} (${whyOf(file)})`).join(", ");
  if (gone) lines.push("", `Not there: ${gone}.`);
  return lines.join("\n").trim();
}

export function issueOf(report: Report, files: Files, known: Known, repository: string) {
  const { message, details, preview } = report;
  const clean = quiet(message);
  const first = clean.split(/\r\n|\r|\n/)[0]?.trim() ?? "";
  const named = known.games.includes(details.game.id) ? details.game.title : "A game";
  const title = `${quiet(String(named)).slice(0, 40)}: ${Array.from(first).slice(0, TITLE).join("")}`;
  const parts = [
    block(clean, "text"),
    ...(preview === null ? [] : [`From the preview of ${GAMES}/pull/${preview}`]),
    filesPart(files, repository, details),
    `<details><summary>About the game and the device</summary>\n\n${block(JSON.stringify(details, null, 2), "json")}\n\n</details>`,
  ];
  return { title, body: parts.filter(Boolean).join("\n\n"), labels: labelsOf(report, known) };
}
