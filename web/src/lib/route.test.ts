import { describe, it, expect } from "vitest";
import { routeFromHash } from "./route";

describe("routeFromHash", () => {
  it("maps the empty and root hash to the consumer Home", () => {
    expect(routeFromHash("")).toBe("");
    expect(routeFromHash("#/")).toBe("");
  });

  it("keeps in-page anchors on the Home instead of routing to Not found", () => {
    expect(routeFromHash("#demo")).toBe("");
    expect(routeFromHash("#fixes")).toBe("");
    expect(routeFromHash("#modes")).toBe("");
  });

  it("passes lab routes and unknown routes through unchanged", () => {
    expect(routeFromHash("#/chaos")).toBe("chaos");
    expect(routeFromHash("#/board")).toBe("board");
    expect(routeFromHash("#/method")).toBe("method");
    expect(routeFromHash("#/nope")).toBe("nope");
  });
});
