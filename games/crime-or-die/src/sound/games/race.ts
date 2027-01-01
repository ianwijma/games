/** Tin Crooks: the chips, and what it brought. The race itself is heard in `designer/crooks/`. */
import type { CrooksView } from "../../casino/crooksview";
import type { TableSound } from "../tablesound";

export const RACE: TableSound<CrooksView> = {
  chips: (t) => t.put,
  over: (t, { bet }) => t.over && bet > 0,
};
