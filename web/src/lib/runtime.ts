/** Ports that serve the local API: the Express server (8787) and the Vite dev proxy (5173). */
export const LOCAL_API_PORTS = ["8787", "5173"] as const;

/** True only on the local server / Vite dev, never on the static GitHub Pages deploy. */
export function hasLocalApi(
  loc: Pick<Location, "port"> | undefined = typeof window === "undefined" ? undefined : window.location,
): boolean {
  return !!loc && (LOCAL_API_PORTS as readonly string[]).includes(loc.port);
}
