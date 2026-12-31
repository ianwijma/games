/** The chat of the room, on the phone. */
import { useEffect } from "react";
import { APP_ICONS } from "../../designer/phone";
import type { Props, RoomApp, RoomNow } from "../apppart";

/** As long as it is open nothing in it is news. */
function Talk({ chat, unread }: { chat: NonNullable<Props["chat"]>; unread: RoomNow["unread"] }) {
  const { read } = unread;
  // Also for every message that comes in while they look at it: then `read` is another one.
  useEffect(() => read(), [read]);
  return chat.inline();
}
export const chat: RoomApp = {
  ...{ id: "chat", name: "Chat", colour: "#4fdcff", icon: APP_ICONS.chat },
  there: (now) => Boolean(now.chat),
  news: ({ unread }) => unread.unread,
  Screen: (now) => now.chat && <Talk chat={now.chat} unread={now.unread} />,
};
