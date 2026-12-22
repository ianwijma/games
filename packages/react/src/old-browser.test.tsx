import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Entry, OLD_BROWSER_TEXT } from "./Entry";

describe("a browser that cannot pack state", () => {
  test("the entry screen shows the plain message as an alert", () => {
    const html = renderToStaticMarkup(
      <Entry
        title="Tic-tac-toe"
        description="d"
        online
        solo={false}
        prefillCode=""
        error={OLD_BROWSER_TEXT}
        onCreate={() => {}}
        onJoin={() => {}}
        onLocal={() => {}}
      />,
    );
    expect(html).toContain("This browser is too old to play. Update it, then try again.");
    expect(html).toContain('role="alert"');
  });
});
