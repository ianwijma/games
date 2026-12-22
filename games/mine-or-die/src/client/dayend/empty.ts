import type { DayReport } from "../../types";

/**
 * A report with no data yet: what a graph box shows while its report has not been installed (2C: the
 * graphs draw when the report arrives and stay empty until then). Only the header the head knows.
 */
export const emptyReport = (id: number, day: number, quota: number): DayReport => ({
  id,
  day,
  startMoney: 0,
  quota,
  money: [],
  rows: [],
});
