/** Hash routing for the app + lab. In-page anchors (`#demo`, `#fixes`, `#modes`) stay on the consumer Home. */
const IN_PAGE_ANCHORS = new Set(["#demo", "#fixes", "#modes"]);

export function routeFromHash(hash: string): string {
  if (IN_PAGE_ANCHORS.has(hash)) return "";
  return (hash || "#/").replace(/^#\/?/, "");
}
