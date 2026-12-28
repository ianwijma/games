/** From the page to the feedback server (`apps/feedback`): whether it takes reports, and one report. */
import {
  type Answer,
  type Config,
  type Details,
  detailsText,
  FILES,
  type FileField,
  type Kind,
  type Problem,
} from "@games/feedback";

/** Milliseconds. A report with files goes up, and then GitHub gets some eight questions before there is an answer. */
const [ASKS, SENDS] = [8_000, 60_000];

/** The key for the check, or null: no report can be sent now, so there is no button either. */
export async function siteKeyOf(url: string): Promise<string | null> {
  try {
    const answer = await fetch(`${url}/config`, { signal: AbortSignal.timeout(ASKS) });
    const { siteKey } = (await answer.json()) as Partial<Config>;
    return answer.ok && typeof siteKey === "string" && siteKey ? siteKey : null;
  } catch {
    return null;
  }
}

export interface Report {
  message: string;
  kind: Kind | null;
  details: Details;
  files: Partial<Record<FileField, Blob>>;
}
/** offline: nobody answered. */
export type Sent = { number: number } | { problem: Problem | "offline" };

const NAMES: Record<FileField, string> = { picture: "picture", save: "save.json.gz" };

export async function sendReport(url: string, report: Report, token: string): Promise<Sent> {
  let { details, files } = report;
  // A file that the server does not want stays here, and the rest goes once more. The words matter most.
  for (let k = 0; k <= FILES.length; k++) {
    const form = new FormData();
    form.set("message", report.message);
    if (report.kind) form.set("kind", report.kind);
    form.set("token", token);
    form.set("details", detailsText(details));
    for (const file of FILES) {
      const own = files[file];
      if (own) form.set(file, own, NAMES[file]);
    }
    let said: Answer;
    try {
      const signal = AbortSignal.timeout(SENDS);
      const answer = await fetch(`${url}/report`, { method: "POST", body: form, signal });
      said = (await answer.json()) as Answer;
    } catch {
      return { problem: "offline" };
    }
    if ("number" in said) return { number: said.number };
    const { file, problem } = said;
    if (!file || !files[file]) return { problem };
    const { [file]: _, ...rest } = files;
    files = rest;
    details = { ...details, leftOut: [...details.leftOut, { file, why: "refused" }] };
  }
  return { problem: "bad" };
}
