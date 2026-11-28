import { describe, expect, it } from "vitest";
import { renderEmail } from "./channels";

describe("renderEmail", () => {
  const message = {
    title: "Outbid! Someone wants that <toaster> more.",
    body: "It's at $9 now.",
    url: "/listings/l1",
  };

  it("has the brand header (with the name as text if images are blocked) and one button", () => {
    const { html, text } = renderEmail(message, "https://lifesleftovers.com");
    expect(html).toContain('src="https://lifesleftovers.com/email/header"');
    expect(html).toContain('alt="Life\'s Leftovers"');
    expect(html).toContain('href="https://lifesleftovers.com/listings/l1"');
    expect(html).toContain("&lt;toaster&gt;"); // escaped, never raw HTML from data
    expect(text).toContain("https://lifesleftovers.com/listings/l1");
  });
});
