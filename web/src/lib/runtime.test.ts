import { describe, expect, it } from "vitest";
import { hasLocalApi, LOCAL_API_PORTS } from "./runtime";

describe("hasLocalApi", () => {
  it("is true on the local server and Vite dev ports only", () => {
    for (const port of LOCAL_API_PORTS) expect(hasLocalApi({ port })).toBe(true);
    for (const port of ["", "4173", "80", "443"]) expect(hasLocalApi({ port })).toBe(false);
    expect(hasLocalApi(undefined)).toBe(false);
  });
});
