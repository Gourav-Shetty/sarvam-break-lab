/** Canonical live app on Railway (frontend + API). */
export const RAILWAY_APP_URL = "https://chaosvoice-production.up.railway.app/sarvam-break-lab/";

/** True when the page is served from the static GitHub Pages mirror. */
export function isMirror(): boolean {
  return typeof window !== "undefined" && /\.github\.io$/i.test(window.location.hostname);
}

/** "Try it" goes to the live Railway app from the mirror, and stays in-app on Railway. */
export function tryHref(): string {
  return isMirror() ? `${RAILWAY_APP_URL}#/try` : "#/try";
}
