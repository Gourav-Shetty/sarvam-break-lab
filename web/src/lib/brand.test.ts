import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const pub = resolve(__dirname, "../../public");
const exists = (rel: string) => existsSync(resolve(pub, rel));

describe("brand assets", () => {
  it("ships the CHAOS mark, favicons, app icons and social image", () => {
    for (const f of [
      "logo-chaos.png",
      "logo.svg",
      "favicon-16.png",
      "favicon-32.png",
      "favicon-64.png",
      "icons/icon-180.png",
      "icons/icon-192.png",
      "icons/icon-512.png",
      "og.png",
    ]) {
      expect(exists(f), f).toBe(true);
    }
  });

  it("manifest icons all exist and the manifest is valid UTF-8", () => {
    const raw = readFileSync(resolve(pub, "manifest.webmanifest"), "utf8");
    const manifest = JSON.parse(raw) as { name: string; icons: { src: string }[] };
    expect(manifest.name).toContain("ChaosVoice");
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) expect(exists(icon.src), icon.src).toBe(true);
  });
});
