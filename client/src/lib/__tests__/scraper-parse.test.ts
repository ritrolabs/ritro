import ogs from "open-graph-scraper";
import { describe, expect, it } from "vitest";

// Runs the real HTML parser, unmocked. The other scraper tests replace open-graph-scraper,
// so a broken parser dependency would pass them while every saved link lost its metadata.
describe("open-graph-scraper parsing", () => {
  it("reads the title, description and image from a page", async () => {
    const html = `<!doctype html><html><head>
      <title>Fallback</title>
      <meta property="og:title" content="A title">
      <meta property="og:description" content="A description">
      <meta property="og:image" content="https://example.com/a.png">
    </head><body><p>Hello</p></body></html>`;

    const { result } = await ogs({ html });

    expect(result.ogTitle).toBe("A title");
    expect(result.ogDescription).toBe("A description");
    expect(result.ogImage?.[0]?.url).toBe("https://example.com/a.png");
  });
});
