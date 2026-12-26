/** Makes the sounds away from the page, so no picture has to wait for them. */
import { type SoundName, soundOf } from "./bank";

export interface Baked {
  name: SoundName;
  data: Float32Array;
}
/** Only what this file uses; the DOM types describe a page, not a worker. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<SoundName>) => void) | null;
  postMessage: (m: Baked, give: ArrayBuffer[]) => void;
};
scope.onmessage = ({ data: name }) => {
  const data = soundOf(name).make();
  scope.postMessage({ name, data }, [data.buffer as ArrayBuffer]);
};
