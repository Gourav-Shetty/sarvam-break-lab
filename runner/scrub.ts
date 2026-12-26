import type { RunResult } from "./types";

export interface Secrets {
  modelId: string;
  previewHost: string;
  apiKey?: string;
  /** Voice Agents (Samvaad) API key from the dashboard — never exported. */
  voiceAgentsApiKey?: string;
}

const REQUEST_ID_KEY = /"request_?id"\s*:/i;
const REQUEST_ID_VALUE = /\b\d{8}_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** Replaces embedded Sarvam request IDs (e.g. 20261224_xxxx-...) with a placeholder. */
export function redactRequestIds(text: string): string {
  return text.replace(REQUEST_ID_VALUE, "[redacted-request-id]");
}

/** Returns the labels of any secrets found in the text. */
export function scanSecrets(text: string, secrets: Secrets): string[] {
  const hits: string[] = [];
  if (secrets.modelId && text.includes(secrets.modelId)) hits.push("modelId");
  if (secrets.previewHost && text.includes(secrets.previewHost)) hits.push("previewHost");
  if (secrets.apiKey && secrets.apiKey.length > 0 && text.includes(secrets.apiKey)) hits.push("apiKey");
  if (secrets.voiceAgentsApiKey && secrets.voiceAgentsApiKey.length > 0 && text.includes(secrets.voiceAgentsApiKey)) {
    hits.push("voiceAgentsApiKey");
  }
  return hits;
}

/** Throws if a public artifact contains a secret, a request id key, or an embedded request id. */
export function assertPublicSafe(value: unknown, secrets: Secrets): void {
  const text = JSON.stringify(value);
  const hits = scanSecrets(text, secrets);
  if (hits.length > 0) throw new Error(`Public export contains forbidden secret(s): ${hits.join(", ")}`);
  if (REQUEST_ID_KEY.test(text)) throw new Error("Public export contains a request id key");
  REQUEST_ID_VALUE.lastIndex = 0;
  if (REQUEST_ID_VALUE.test(text)) throw new Error("Public export contains an embedded request id");
  REQUEST_ID_VALUE.lastIndex = 0;
}

/** Removes requestId fields and redacts embedded request ids from finding messages. */
export function scrubRun(run: RunResult): RunResult {
  return {
    ...run,
    cases: run.cases.map(({ requestId: _requestId, ...rest }) => ({
      ...rest,
      findings: rest.findings.map((f) => ({ ...f, message: redactRequestIds(f.message) })),
    })),
  };
}
