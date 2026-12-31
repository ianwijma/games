/** Feedback, on the phone. Only when a report can be sent. */
import { FeedbackForm } from "@games/react";
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp } from "../apppart";

export const feedback: RoomApp = {
  ...{ id: "feedback", name: "Feedback", colour: "#ff9d7a", icon: APP_ICONS.feedback },
  there: (now) => now.feedback !== null,
  Screen: (now) => now.feedback && <FeedbackForm api={now.feedback} close={now.close} />,
};
