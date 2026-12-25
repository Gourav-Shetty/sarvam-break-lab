import type { SarvamClient } from "./sarvam";

export interface CriticFixInput {
  nodeId: string;
  trap: string;
  beforeScore: number;
  afterScore: number;
  rule: string | null;
  coveredBy: string[];
  beforeTranscript?: string;
  afterTranscript?: string;
}

export interface CriticInput {
  run: { total: number; breaks: number; maxScore: number; generations: number };
  baseline?: { pass: number; warn: number; fail: number; total: number };
  immunized: CriticFixInput[];
  topBreaks: { id: string; trap: string; score: number; category?: string }[];
}

export interface CriticFix {
  nodeId: string;
  verdict: "ship" | "revise" | "reject";
  reason: string;
}

export interface CriticReport {
  model: string;
  verdict: "ship" | "ship-with-caveats" | "block";
  summary: string;
  strengths: string[];
  risks: string[];
  fixes: CriticFix[];
  latencyMs: number;
}

const CRITIC_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["ship", "ship-with-caveats", "block"] },
    summary: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    risks: { type: "array", items: { type: "string" } },
    fixes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nodeId: { type: "string" },
          verdict: { type: "string", enum: ["ship", "revise", "reject"] },
          reason: { type: "string" },
        },
        required: ["nodeId", "verdict", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["verdict", "summary", "strengths", "risks", "fixes"],
  additionalProperties: false,
};

export const CRITIC_MODEL = "deepseekv4.1-flash-1214";

/**
 * Token Factory critic: a second model family (DeepSeek V4.1 Flash via Token Factory)
 * reviews the healer's fixes and the run, and returns a release-readiness verdict.
 */
export async function critiqueRun(
  client: Pick<SarvamClient, "chatWith">,
  input: CriticInput,
  opts: { model?: string } = {},
): Promise<CriticReport | null> {
  const model = opts.model ?? CRITIC_MODEL;
  const started = Date.now();
  try {
    const content = await client.chatWith(
      model,
      [
        {
          role: "system",
          content:
            "You are a skeptical release reviewer for a text-to-speech preflight shield. You did not build it. " +
            "Judge whether the fixes are safe to ship to production. Be specific and concise; do not invent facts beyond the data. " +
            "verdict: 'ship' if the fixes are safe and residual risk is acceptable, 'ship-with-caveats' if there are real risks to flag, " +
            "'block' if any fix is unsafe. For each immunized fix: 'ship' (safe and general), 'revise' (works but needs a narrower rule or more tests), " +
            "or 'reject' (unsafe or over-broad). Keep summary under 70 words, at most 3 strengths and 3 risks.",
        },
        { role: "user", content: JSON.stringify(input) },
      ],
      {
        responseFormat: {
          type: "json_schema",
          json_schema: { name: "chaosvoice_critic", strict: true, schema: CRITIC_SCHEMA },
        },
        maxTokens: 1400,
        temperature: 0.2,
        reasoningEffort: "none",
        timeoutMs: 60_000,
      },
    );
    const parsed = JSON.parse(content) as Partial<CriticReport>;
    if (
      !parsed ||
      !["ship", "ship-with-caveats", "block"].includes(parsed.verdict ?? "") ||
      typeof parsed.summary !== "string" ||
      !Array.isArray(parsed.fixes)
    ) {
      return null;
    }
    const fixes: CriticFix[] = parsed.fixes
      .filter((f) => f && typeof f.nodeId === "string" && ["ship", "revise", "reject"].includes(f.verdict) && typeof f.reason === "string")
      .map((f) => ({ nodeId: f.nodeId, verdict: f.verdict, reason: f.reason }));
    return {
      model,
      verdict: parsed.verdict as CriticReport["verdict"],
      summary: parsed.summary,
      strengths: (parsed.strengths ?? []).filter((s): s is string => typeof s === "string").slice(0, 3),
      risks: (parsed.risks ?? []).filter((s): s is string => typeof s === "string").slice(0, 3),
      fixes,
      latencyMs: Date.now() - started,
    };
  } catch {
    return null;
  }
}
