/**
 * Day reports in the area (2C, "Day report"): the world keeps every report encoded; here they are
 * split into pieces of whole rows (`reportPieces`), and a seat's two deliveries are the newest
 * report pushed to it and one earlier report it asked for (`openReport`).
 */
import { GameError } from "@games/game";
import { AREA_PIECE_BYTES } from "@games/realtime";
import { M } from "../messages";
import type { DayReport, Head, World } from "../types";
import type { SeatArea } from "./state";
import { type Json, pieceBytes, type ReportHeader, type ReportPiece, type ReportRow } from "./wire";

/** The pieces of report `id`: the header in piece 0, then whole rows, each piece within the limit. */
export function reportPieces(world: World, host: string, id: number): ReportPiece[] {
  const cached = world.area.reports.get(id);
  if (cached) return cached;
  const text = Object.hasOwn(world.reports, String(id)) ? world.reports[String(id)] : undefined;
  if (text === undefined) return [];
  const report = JSON.parse(text) as DayReport;
  const header: ReportHeader = {
    day: report.day,
    startMoney: report.startMoney,
    quota: report.quota,
    money: report.money,
  };
  const measure = (i: number, rows: ReportRow[]): number =>
    pieceBytes(host, {
      k: "rep",
      id,
      i,
      n: 99,
      ...(i === 0 && { h: header }),
      rows,
    } as unknown as Json);
  const groups: ReportRow[][] = [[]];
  for (const row of report.rows) {
    const group = groups[groups.length - 1] as ReportRow[];
    // A little under the limit, so a longer host id later still fits.
    if (group.length > 0 && measure(groups.length - 1, [...group, row]) > AREA_PIECE_BYTES - 64) {
      groups.push([row]);
    } else {
      group.push(row);
    }
  }
  const n = groups.length;
  const pieces: ReportPiece[] = groups.map((rows, i) => ({
    k: "rep",
    id,
    i,
    n,
    ...(i === 0 && { h: header }),
    rows,
  }));
  // Few reports are asked for at once; keep the newest handful.
  if (world.area.reports.size >= 8) {
    const oldest = world.area.reports.keys().next().value;
    if (oldest !== undefined) world.area.reports.delete(oldest);
  }
  world.area.reports.set(id, pieces);
  return pieces;
}

/** The ids of the reports still kept: `reportFirst` to `reportId`, whole numbers. */
export const keptReport = (
  head: Pick<Head, "reportFirst" | "reportId">,
  id: unknown,
): id is number =>
  typeof id === "number" && Number.isInteger(id) && id >= head.reportFirst && id <= head.reportId;

/**
 * The action `openReport`: a seat asks for an earlier report, or (id null) closes the screen. The
 * verdict is ok unless the report is not kept. The report itself comes through the area.
 */
export function openReport(head: Head, seat: SeatArea, id: number | null): void {
  if (id === null) {
    seat.next = null;
    if (seat.open?.state === "asked") seat.open = null;
    return;
  }
  if (!keptReport(head, id)) throw new GameError(M.reportNotKept);
  // The newest comes by the push while the seat is owed or has had it; asking again changes
  // nothing. A seat that is not owed it (joined or loaded mid-day) asks like for an earlier one.
  if (id === head.reportId) {
    const n = seat.newest;
    const notOwed = n?.id === id ? n.state === "skipped" : head.phase === "day";
    if (!notOwed) return;
  }
  const open = seat.open;
  if (!open) {
    seat.open = { id, state: "asked" };
  } else if (open.state === "asked") {
    seat.open = { id, state: "asked" };
  } else if (open.id !== id) {
    seat.next = id;
  }
}

/**
 * A report to place for the seat now, in the order the seat is owed them: the newest, then the
 * earlier one asked for. A report no longer kept is dropped from the record.
 */
export function waitingReports(
  head: Head,
  seat: SeatArea,
): { kind: "newest" | "open"; id: number }[] {
  const out: { kind: "newest" | "open"; id: number }[] = [];
  if (seat.newest?.state === "want") out.push({ kind: "newest", id: seat.newest.id });
  if (seat.open?.state === "asked") {
    if (keptReport(head, seat.open.id)) out.push({ kind: "open", id: seat.open.id });
    else seat.open = null;
  }
  return out;
}

/** The newest report's state when the seat first appears or a day ends. */
export function noteDayEnd(head: Head, seat: SeatArea): void {
  if (head.reportId <= 0) {
    // Present before the first day end: owed report 1 (id 0 is "nothing yet", never sent).
    if (seat.newest === null) seat.newest = { id: 0, state: "done" };
    return;
  }
  if (seat.newest && seat.newest.id >= head.reportId) return;
  if (seat.newest === null && head.phase === "day") {
    // A joiner did not play that day: nothing to send.
    seat.newest = { id: head.reportId, state: "skipped" };
    return;
  }
  seat.newest = { id: head.reportId, state: "want" };
}

/** The seat acknowledged these reports as complete. */
export function reportsAcked(seat: SeatArea, ids: readonly number[]): void {
  for (const id of ids) {
    if (seat.newest?.id === id && seat.newest.state === "sending") seat.newest.state = "done";
    if (seat.open?.id === id && seat.open.state === "sending") {
      const next = seat.next;
      seat.open = next === null ? null : { id: next, state: "asked" };
      seat.next = null;
    }
  }
}

/** The stream restarted: pieces in flight may be lost, so every report starts from piece 0. */
export function reportsReset(seat: SeatArea): void {
  if (
    seat.newest &&
    seat.newest.id > 0 &&
    seat.newest.state !== "want" &&
    seat.newest.state !== "skipped"
  ) {
    seat.newest.state = "want";
  }
  if (seat.open?.state === "sending") {
    // A waiting request goes first; the guest asks again for the one still on its screen.
    const id = seat.next ?? seat.open.id;
    seat.open = { id, state: "asked" };
    seat.next = null;
  }
}

/** The seat has no use of reports any more (it left): nothing is owed. */
export function reportsGone(seat: SeatArea): void {
  seat.newest = null;
  seat.open = null;
  seat.next = null;
}
