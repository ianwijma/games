/**
 * Where feedback goes (docs/feedback.md): one server for the release and all previews. Null, as in `next dev`: no button asks for it.
 * Set NEXT_PUBLIC_FEEDBACK_URL to try one that runs on this machine.
 */
export const feedbackUrl: string | null =
  process.env.NEXT_PUBLIC_FEEDBACK_URL ||
  (process.env.NODE_ENV === "production" ? "https://games-feedback.wijma.cloud" : null);
