import { describe, it, expect } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { critiqueRun, CRITIC_MODEL } from "../runner/critic";
import type { CriticInput } from "../runner/critic";
import { describeChange, runDictateDifferential } from "../runner/dictate";
import { runDubbing } from "../runner/dubbing";
import { preflightDocument } from "../runner/pdf-preflight";
import type { DocAiBlock } from "../runner/sarvam";
import { loadRules } from "../runner/shield";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-eco-"));
const rules = loadRules("data/shield-rules.json").rules;

function wavSine(n = 22050, sampleRate = 22050): Buffer {
  const dataSize = n * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.4 * 32767), 44 + i * 2);
  return buf;
}

describe("Document AI PDF preflight", () => {
  const blocks: DocAiBlock[] = [
    { text: "The Last Train Home", layoutTag: "headline", readingOrder: 1, page: 1 },
    {
      text: "The total budget is ₹1,50,000. Notes at https://sarvam.ai/last-train-home before release. 🎧",
      layoutTag: "paragraph",
      readingOrder: 2,
      page: 1,
    },
    {
      text: "<table><tr><td>Chapter</td><td>Budget</td></tr><tr><td>1</td><td>₹37,500</td></tr></table>",
      layoutTag: "table",
      readingOrder: 3,
      page: 1,
    },
    { text: "The platform empties and the clock ticks past eleven. ".repeat(14).trim(), layoutTag: "paragraph", readingOrder: 4, page: 1 },
  ];

  it("finds HTML, INR, URL, emoji and length hazards and shields them", () => {
    const res = preflightDocument(blocks, rules, 1);
    const ruleIds = res.hazards.map((h) => h.rule);
    expect(ruleIds).toEqual(expect.arrayContaining(["strip-html", "inr-amounts", "strip-urls", "strip-emoji", "chunk"]));
    expect(res.stats.htmlTags).toBeGreaterThan(0);
    expect(res.stats.inrAmounts).toBe(2);
    expect(res.stats.tableBlocks).toBe(1);
    expect(res.shielded).not.toContain("<table>");
    expect(res.shielded).not.toContain("https://");
    expect(res.shielded).not.toContain("🎧");
    expect(res.shielded).toContain("one lakh fifty thousand rupees");
    expect(res.shielded).toContain("thirty seven thousand five hundred rupees");
    expect(res.chunks.length).toBeGreaterThan(1);
    for (const c of res.chunks) expect(c.length).toBeLessThanOrEqual(500);
    expect(res.applied.map((a) => a.ruleId)).toEqual(expect.arrayContaining(["strip-html", "inr-amounts", "strip-urls", "strip-emoji"]));
  });

  it("reports no hazards for clean text", () => {
    const res = preflightDocument([{ text: "A quiet platform at midnight.", layoutTag: "paragraph", readingOrder: 1, page: 1 }], rules, 1);
    expect(res.hazards).toHaveLength(0);
    expect(res.shielded).toBe("A quiet platform at midnight.");
  });
});

describe("Dictate differential", () => {
  it("labels what Dictate changed", () => {
    expect(describeChange("The total is 100000 rupees payable today.", "The total is 1 lakh rupees payable today.")).toBe("Indian numbering");
    expect(describeChange("Ah, ah, no.", "No.")).toBe("fillers removed");
    expect(describeChange("आपका ऑर्डर कन्फर्म हो गया है।", "आपका order confirm हो गया है।")).toBe("code-mixed script");
    expect(describeChange("Listen to me, underscore, please underscore.", "Listen to me, _, please _.")).toBe("literal symbols");
    expect(describeChange("Same text.", "Same text.")).toBeUndefined();
  });

  it("runs Saaras and Dictate on the same clip and records the diff", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "limits-currency.wav"), wavSine());
    const client = {
      stt: async () => ({ ok: true, transcript: "The total is 100000 rupees payable today." }),
      dictate: async () => ({
        ok: true,
        transcript: "The total is 100000 rupees payable today.",
        text: "The total is 1 lakh rupees payable today.",
        corrections: [],
        degraded: null,
      }),
    } as never;
    const items = await runDictateDifferential(client, {
      audioDir: dir,
      outDir: dir,
      cases: [{ id: "limits-currency", title: "Currency", languageCode: "en-IN" }],
    });
    expect(items).toHaveLength(1);
    expect(items[0].ok).toBe(true);
    expect(items[0].changed).toBe(true);
    expect(items[0].change).toBe("Indian numbering");
    expect(items[0].audioFile).toBe("limits-currency.wav");
  });

  it("marks a missing clip as failed instead of throwing", async () => {
    const client = { stt: async () => ({ ok: true }), dictate: async () => ({ ok: true }) } as never;
    const items = await runDictateDifferential(client, {
      audioDir: tmp(),
      cases: [{ id: "nope", title: "Missing", languageCode: "en-IN" }],
    });
    expect(items[0].ok).toBe(false);
    expect(items[0].error).toMatch(/missing clip/);
  });
});

describe("Token Factory critic", () => {
  const input: CriticInput = {
    run: { total: 44, breaks: 30, maxScore: 70, generations: 4 },
    immunized: [
      { nodeId: "mut-g1-1", trap: "SSML", beforeScore: 70, afterScore: 20, rule: null, coveredBy: ["ssml-break"] },
      { nodeId: "mut-g2-26", trap: "homograph", beforeScore: 70, afterScore: 20, rule: null, coveredBy: ["ssml-break"] },
    ],
    topBreaks: [{ id: "mut-g1-1", trap: "SSML", score: 70, category: "markup" }],
  };

  it("parses a structured verdict and filters unknown fixes", async () => {
    const chatWith = async () =>
      JSON.stringify({
        verdict: "ship-with-caveats",
        summary: "Fixes are safe but narrow.",
        strengths: ["Clean rules", "Verified before/after"],
        risks: ["Only markup is covered"],
        fixes: [
          { nodeId: "mut-g1-1", verdict: "ship", reason: "Clean" },
          { nodeId: "mut-g2-26", verdict: "revise", reason: "Needs context" },
          { nodeId: "bogus", verdict: "maybe", reason: "dropped" },
        ],
      });
    const report = await critiqueRun({ chatWith } as never, input);
    expect(report).not.toBeNull();
    expect(report!.verdict).toBe("ship-with-caveats");
    expect(report!.model).toBe(CRITIC_MODEL);
    expect(report!.fixes).toHaveLength(2);
    expect(report!.fixes[1]).toEqual({ nodeId: "mut-g2-26", verdict: "revise", reason: "Needs context" });
  });

  it("sends a json_schema response format and reasoning off", async () => {
    let seen: { model?: string; opts?: Record<string, unknown> } = {};
    const chatWith = async (model: string, _messages: unknown, opts: Record<string, unknown>) => {
      seen = { model, opts };
      return JSON.stringify({ verdict: "ship", summary: "ok", strengths: [], risks: [], fixes: [] });
    };
    await critiqueRun({ chatWith } as never, input);
    expect(seen.model).toBe(CRITIC_MODEL);
    expect(seen.opts?.reasoningEffort).toBe("none");
    expect((seen.opts?.responseFormat as { type: string }).type).toBe("json_schema");
  });

  it("returns null when the model returns invalid JSON", async () => {
    const chatWith = async () => "not json";
    expect(await critiqueRun({ chatWith } as never, input)).toBeNull();
  });
});

describe("Content Studio dubbing", () => {
  function fakeClient(overrides: Record<string, unknown> = {}) {
    const calls: string[] = [];
    const base = {
      createDub: async () => {
        calls.push("create");
        return { ok: true, jobId: "dub_1", uploadUrl: "https://upload.example/x" };
      },
      uploadDub: async () => {
        calls.push("upload");
        return { ok: true };
      },
      startDub: async () => {
        calls.push("start");
        return { ok: true };
      },
      getDubStatus: async () => {
        calls.push("status");
        return { ok: true, status: "completed", progress: 100, step: "Done" };
      },
      getDubExports: async () => {
        calls.push("exports");
        return {
          ok: true,
          exports: [
            { targetLanguage: "hi-IN", exportType: "audio", status: "completed", downloadUrl: "https://dl/hi.wav" },
            { targetLanguage: "hi-IN", exportType: "srt", status: "completed", downloadUrl: "https://dl/hi.srt" },
          ],
        };
      },
      downloadDub: async (url: string) => (url.endsWith(".srt") ? Buffer.from("1\n00:00:00,000 --> 00:00:02,000\nनमस्ते\n") : wavSine()),
      ...overrides,
    };
    return { client: base as never, calls };
  }

  it("creates, uploads, starts, polls and saves audio + srt", async () => {
    const dir = tmp();
    const { client, calls } = fakeClient();
    const res = await runDubbing(client, {
      media: wavSine(),
      mediaPath: "assets/dubbing/source.wav",
      srcLang: "en-IN",
      targetLangs: ["hi-IN"],
      outDir: dir,
      pollMs: 1,
    });
    expect(res.ok).toBe(true);
    expect(calls).toEqual(["create", "upload", "start", "status", "exports"]);
    expect(res.languages[0].status).toBe("completed");
    expect(existsSync(join(dir, "hi-IN.wav"))).toBe(true);
    expect(readFileSync(join(dir, "hi-IN.srt"), "utf8")).toContain("नमस्ते");
  });

  it("returns an error when the job cannot be created", async () => {
    const { client } = fakeClient({ createDub: async () => ({ ok: false, error: "HTTP 402" }) });
    const res = await runDubbing(client, {
      media: wavSine(),
      mediaPath: "source.wav",
      srcLang: "en-IN",
      targetLangs: ["hi-IN"],
      outDir: tmp(),
      pollMs: 1,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/402/);
  });
});
