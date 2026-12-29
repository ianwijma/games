/** The bundler replaces this. True in `next dev` and in the preview of a pull request, never in a release. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/**
 * A jackpot comes about once in 11 cards, and nobody plays that long to see whether it looks good. So a preview has
 * a button for it. `scripts/check-test-tools.mjs` proves that a release has none of this.
 */
export const TESTING = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";
