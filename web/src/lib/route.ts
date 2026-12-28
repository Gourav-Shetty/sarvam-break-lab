/** Hash routing: `#/` is the main experience, `#/try` is the consumer app, the rest is the lab. */
const IN_PAGE_ANCHORS = new Set(["#demo", "#fixes", "#modes"]);

export function routeFromHash(hash: string): string {
  if (IN_PAGE_ANCHORS.has(hash)) return "try";
  const route = (hash || "#/").replace(/^#\/?/, "");
  // The old #/experience link now lives on the main page.
  if (route === "experience") return "";
  return route;
}
