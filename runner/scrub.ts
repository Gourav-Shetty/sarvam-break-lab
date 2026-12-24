import type { RunResult } from "./types";

export interface Secrets {
  modelId: string;
  previewHost: string;
  apiKey?: string;
}

/** Returns the labels of any secrets found in the text. */
export function scanSecrets(text: string, secrets: Secrets): string[] {
  const hits: string[] = [];
  if (secrets.modelId && text.includes(secrets.modelId)) hits.push("modelId");
  if (secrets.previewHost && text.includes(secrets.previewHost)) hits.push("previewHost");
  if (secrets.apiKey && secrets.apiKey.length > 0 && text.includes(secrets.apiKey)) hits.push("apiKey");
  return hits;
}

/** Throws if a public artifact contains a secret or a requestId key. */
export function assertPublicSafe(value: unknown, secrets: Secrets): void {
  const text = JSON.stringify(value);
  const hits = scanSecrets(text, secrets);
  if (hits.length > 0) throw new Error(`Public export contains forbidden secret(s): ${hits.join(", ")}`);
  if (/"requestId"\s*:/.test(text)) throw new Error("Public export contains requestId");
}

/** Removes requestId from every case; keeps humanVerdict and everything else. */
export function scrubRun(run: RunResult): RunResult {
  return {
    ...run,
    cases: run.cases.map(({ requestId: _requestId, ...rest }) => rest),
  };
}
