export interface ReadResult {
  audio: string;
  mime: string;
  cleaned: string;
  fixes: string[];
  applied: string[];
  shieldMs: number;
  chunks: number;
  language: string;
  voice: string;
  cached: boolean;
}

export interface ConsumerExample {
  id: string;
  mode: string;
  title: string;
  text: string;
  cleaned: string;
  fixes: string[];
  applied: string[];
  audioFile: string;
  language: string;
  voice: string;
  chunks: number;
  shieldMs: number;
}

let apiBasePromise: Promise<string> | null = null;

/** Runtime config: `config.json` next to the app can point the static mirror at the Railway API. */
export function loadApiBase(): Promise<string> {
  if (!apiBasePromise) {
    apiBasePromise = fetch(`${import.meta.env.BASE_URL}config.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { apiBase: "" }))
      .then((j: { apiBase?: string }) => (typeof j.apiBase === "string" ? j.apiBase.replace(/\/+$/, "") : ""))
      .catch(() => "");
  }
  return apiBasePromise;
}

export async function readText(input: { text: string; language: string; mode: string }): Promise<ReadResult> {
  const base = await loadApiBase();
  const res = await fetch(`${base}/api/read`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = (await res.json().catch(() => ({}))) as Partial<ReadResult> & { message?: string };
  if (!res.ok) throw new Error(typeof json.message === "string" ? json.message : "Something went wrong. Please try again.");
  return json as ReadResult;
}

export async function loadConsumerExamples(): Promise<ConsumerExample[]> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/consumer.json`, { cache: "no-cache" });
    if (!res.ok) return [];
    const j = (await res.json()) as { examples?: ConsumerExample[] };
    return j.examples ?? [];
  } catch {
    return [];
  }
}

export function audioUrl(file: string): string {
  return `${import.meta.env.BASE_URL}${file}`;
}
