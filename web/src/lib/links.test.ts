import { describe, it, expect } from "vitest";
import { RAILWAY_APP_URL, isMirror, tryHref } from "./links";

describe("links", () => {
  it("points at the Railway live app", () => {
    expect(RAILWAY_APP_URL).toBe("https://chaosvoice-production.up.railway.app/sarvam-break-lab/");
  });

  it("keeps Try it in-app outside the GitHub Pages mirror", () => {
    expect(isMirror()).toBe(false);
    expect(tryHref()).toBe("#/try");
  });

  it("sends Try it to the live Railway app from the GitHub Pages mirror", () => {
    const g = globalThis as { window?: unknown };
    const prev = g.window;
    g.window = { location: { hostname: "gourav-shetty.github.io" } };
    try {
      expect(isMirror()).toBe(true);
      expect(tryHref()).toBe(`${RAILWAY_APP_URL}#/try`);
    } finally {
      if (prev === undefined) delete g.window;
      else g.window = prev;
    }
  });
});
