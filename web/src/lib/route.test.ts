import { describe, it, expect } from "vitest";
import { routeFromHash } from "./route";

describe("routeFromHash", () => {
  it("maps the empty and root hash to the main experience", () => {
    expect(routeFromHash("")).toBe("");
    expect(routeFromHash("#/")).toBe("");
  });

  it("keeps the old #/experience link on the main experience", () => {
    expect(routeFromHash("#/experience")).toBe("");
  });

  it("routes #/try to the consumer app", () => {
    expect(routeFromHash("#/try")).toBe("try");
  });

  it("keeps in-page anchors on the consumer app instead of routing to Not found", () => {
    expect(routeFromHash("#demo")).toBe("try");
    expect(routeFromHash("#fixes")).toBe("try");
    expect(routeFromHash("#modes")).toBe("try");
  });

  it("passes lab routes and unknown routes through unchanged", () => {
    expect(routeFromHash("#/chaos")).toBe("chaos");
    expect(routeFromHash("#/board")).toBe("board");
    expect(routeFromHash("#/method")).toBe("method");
    expect(routeFromHash("#/nope")).toBe("nope");
  });
});
