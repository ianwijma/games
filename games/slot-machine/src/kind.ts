/** Which machine this page is about. What a machine is, and the ones there are, is in `@games/wheels/slots`. */
import type { Kind } from "@games/wheels/slots";
import { createContext, useContext } from "react";

export type { Kind } from "@games/wheels/slots";
export { pictureOf } from "@games/wheels/slots";

export const KindContext = createContext<Kind | null>(null);
export function useKind(): Kind {
  const kind = useContext(KindContext);
  if (!kind) throw new Error("There is no machine around this");
  return kind;
}
