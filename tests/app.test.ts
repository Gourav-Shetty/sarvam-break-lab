import { describe, it, expect } from "vitest";
import request from "supertest";
import { mkdtempSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app";
import type { CaseResult, RunResult } from "../runner/types";

const tmp = () => mkdtempSync(join(tmpdir(), "sbl-app-"));

const caseResult: CaseResult = {
  caseId: "c1", title: "hello", dimension: "limits", verdict: "PASS", findings: [], status: 200, latencyMs: 100, warnings: [], requestId: "req_1", humanVerdict: null,
};

const sampleRun: RunResult = {
  runId: "run-inner-1", startedAt: "2026-12-25T00:00:00.000Z", finishedAt: "2026-12-25T00:00:10.000Z", suiteVersion: "1.0.0",
  cases: [caseResult],
  summary: { total: 1, pass: 1, warn: 0, fail: 0, byDimension: {} as never, latency: { p50: 100, p95: 100, max: 100 }, worstOffenders: [] },
};

const fakeClient = {} as never;

function makeApp(overrides: Partial<Parameters<typeof createApp>[0]> = {}) {
  return createApp({
    client: fakeClient,
    outDir: tmp(),
    health: { keyConfigured: true, modelConfigured: true },
    runSuiteImpl: (async (_client: unknown, opts: { onProgress?: (d: number, t: number, r: CaseResult) => void }) => {
      opts.onProgress?.(1, 1, caseResult);
      return sampleRun;
    }) as never,
    ...overrides,
  });
}

describe("API", () => {
  it("health returns config booleans and never leaks secrets", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, keyConfigured: true, modelConfigured: true });
    expect(JSON.stringify(res.body)).not.toMatch(/bulbul|secret|key=/i);
  });

  it("POST /api/runs returns a runId and GET transitions to done", async () => {
    const app = makeApp();
    const start = await request(app).post("/api/runs").send({});
    expect(start.status).toBe(202);
    expect(start.body.runId).toBeTruthy();
    await new Promise((r) => setTimeout(r, 30));
    const poll = await request(app).get(`/api/runs/${start.body.runId}`);
    expect(poll.status).toBe(200);
    expect(poll.body.status).toBe("done");
    expect(poll.body.run.cases).toHaveLength(1);
  });

  it("unknown run returns 404", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/runs/nope");
    expect(res.status).toBe(404);
  });

  it("review updates humanVerdict", async () => {
    const app = makeApp();
    const start = await request(app).post("/api/runs").send({});
    await new Promise((r) => setTimeout(r, 30));
    const res = await request(app).post(`/api/runs/${start.body.runId}/review`).send({ caseId: "c1", verdict: "confirmed" });
    expect(res.status).toBe(200);
    expect(res.body.case.humanVerdict).toBe("confirmed");
    const poll = await request(app).get(`/api/runs/${start.body.runId}`);
    expect(poll.body.run.cases[0].humanVerdict).toBe("confirmed");
  });

  it("rejects path traversal in /api/audio", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/audio/..%2F..%2F.env/secret.wav");
    expect([400, 404]).toContain(res.status);
  });

  it("serves the built site under /sarvam-break-lab with correct content types", async () => {
    const dist = tmp();
    mkdirSync(join(dist, "assets"), { recursive: true });
    mkdirSync(join(dist, "data"), { recursive: true });
    writeFileSync(join(dist, "index.html"), "<!doctype html><div id=root></div>");
    writeFileSync(join(dist, "assets", "app.js"), "console.log('ok');");
    writeFileSync(join(dist, "data", "break-board.json"), JSON.stringify({ runId: "r1" }));
    const app = makeApp({ distDir: dist });
    const js = await request(app).get("/sarvam-break-lab/assets/app.js");
    expect(js.status).toBe(200);
    expect(js.headers["content-type"]).toMatch(/javascript/);
    const data = await request(app).get("/sarvam-break-lab/data/break-board.json");
    expect(data.status).toBe(200);
    expect(data.headers["content-type"]).toMatch(/json/);
    const root = await request(app).get("/");
    expect(root.status).toBe(302);
    expect(root.headers.location).toBe("/sarvam-break-lab/");
    const spa = await request(app).get("/sarvam-break-lab/lab");
    expect(spa.status).toBe(200);
    expect(spa.text).toContain("root");
  });

  it("POST /api/showcase returns 501 without an implementation and 200 with one", async () => {
    const without = makeApp();
    expect((await request(without).post("/api/showcase")).status).toBe(501);
    const withImpl = makeApp({ showcaseImpl: async () => ({ title: "The Last Train Home", audioFile: "showcase/last-train-home.mp3" }) });
    const res = await request(withImpl).post("/api/showcase");
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("The Last Train Home");
  });

  it("POST /api/shield returns shielded text, chunks and elapsedMs", async () => {
    const app = makeApp();
    const res = await request(app).post("/api/shield").send({ text: '<break time="1s"/>Wait for it.' });
    expect(res.status).toBe(200);
    expect(res.body.text).toBe("... Wait for it.");
    expect(Array.isArray(res.body.chunks)).toBe(true);
    expect(typeof res.body.elapsedMs).toBe("number");
  });

  it("POST /api/immunize returns 501 without impl, 200 with impl, 404 for unknown node", async () => {
    const without = makeApp();
    expect((await request(without).post("/api/immunize").send({ caseId: "x" })).status).toBe(501);
    const withImpl = makeApp({
      immunizeImpl: async (caseId: string) => {
        if (caseId === "missing") throw new Error("node not found: missing");
        return { nodeId: caseId, rule: { id: "auto-x-1", type: "verbalize_inr" }, shielded: "ok", chunks: ["ok"], applied: [], elapsedMs: 0.2, before: { score: 50, result: caseResult }, after: { score: 0, result: caseResult } };
      },
    });
    const ok = await request(withImpl).post("/api/immunize").send({ caseId: "node-1" });
    expect(ok.status).toBe(200);
    expect(ok.body.nodeId).toBe("node-1");
    const missing = await request(withImpl).post("/api/immunize").send({ caseId: "missing" });
    expect(missing.status).toBe(404);
  });

  it("serves immunized and chaos audio through the API with traversal protection", async () => {
    const dir = tmp();
    mkdirSync(join(dir, "chaos", "immunized"), { recursive: true });
    mkdirSync(join(dir, "chaos", "audio", "run1"), { recursive: true });
    writeFileSync(join(dir, "chaos", "immunized", "healed.wav"), "RIFF....");
    writeFileSync(join(dir, "chaos", "audio", "run1", "node1.wav"), "RIFF....");
    const app = makeApp({ outDir: dir });
    expect((await request(app).get("/api/audio/immunized/healed.wav")).status).toBe(200);
    expect((await request(app).get("/api/chaos-audio/run1/node1.wav")).status).toBe(200);
    expect([400, 404]).toContain((await request(app).get("/api/audio/immunized/..%2F..%2F.env")).status);
    expect((await request(app).get("/api/chaos-audio/run1/missing.wav")).status).toBe(404);
  });

  it("export report writes markdown and json after a run", async () => {
    const dir = tmp();
    const app = makeApp({ outDir: dir });
    const start = await request(app).post("/api/runs").send({});
    await new Promise((r) => setTimeout(r, 30));
    const res = await request(app).post("/api/export/report").send({});
    expect(res.status).toBe(200);
    expect(existsSync(join(dir, "feedback-report.md"))).toBe(true);
    expect(existsSync(join(dir, "feedback-report.json"))).toBe(true);
    expect(start.body.runId).toBeTruthy();
  });

  it("POST /api/dictate returns Saaras and Dictate side by side", async () => {
    const client = {
      stt: async () => ({ ok: true, transcript: "The total is 100000 rupees." }),
      dictate: async () => ({ ok: true, transcript: "The total is 100000 rupees.", text: "The total is 1 lakh rupees.", corrections: [], degraded: null, languageCode: "en-IN" }),
    } as never;
    const app = makeApp({ client });
    const res = await request(app).post("/api/dictate?language_code=en-IN").set("Content-Type", "audio/webm").send(Buffer.from("fake-webm"));
    expect(res.status).toBe(200);
    expect(res.body.saaras).toBe("The total is 100000 rupees.");
    expect(res.body.dictateText).toBe("The total is 1 lakh rupees.");
    expect(res.body.changed).toBe(true);
    expect(res.body.change).toBe("Indian numbering");
    expect((await request(app).post("/api/dictate").set("Content-Type", "audio/webm").send(Buffer.alloc(0))).status).toBe(400);
  });

  it("POST /v1/audio/speech shields input, proxies OpenAI-shaped requests, and emits safe headers", async () => {
    const seen: Record<string, unknown>[] = [];
    const client = {
      tts: async (req: Record<string, unknown>) => {
        seen.push(req);
        return { ok: true, status: 200, warnings: [], latencyMs: 50, audio: Buffer.from("ID3mp3") };
      },
    } as never;
    const app = makeApp({ client });
    const res = await request(app)
      .post("/v1/audio/speech")
      .send({ model: "sarvam-tts", input: '<break time="1s"/>**Listen** now.', voice: "alloy", response_format: "mp3" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/audio\/mpeg/);
    expect(res.headers["x-litellm-attempted-fallbacks"]).toBe("0");
    expect(res.headers["x-litellm-model-id"]).toBe("sarvam-tts");
    expect(Number(res.headers["x-chaosvoice-rules-applied"])).toBeGreaterThanOrEqual(2);
    expect(Number(res.headers["x-chaosvoice-shield-ms"])).toBeGreaterThanOrEqual(0);
    expect(res.headers["x-chaosvoice-chunks"]).toBe("1");
    expect(seen[0].text).toBe("... Listen now.");
    expect(seen[0].speaker).toBe("aparna_en_companion");
    expect(seen[0].output_audio_codec).toBe("mp3");
    expect((await request(app).post("/v1/audio/speech").send({ model: "sarvam-tts", input: "" })).status).toBe(400);
  });

  it("GET /api/metrics reports proxy telemetry without prompt text or model IDs", async () => {
    const client = {
      tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 50, audio: Buffer.from("ID3mp3") }),
    } as never;
    const app = makeApp({ client });
    const empty = await request(app).get("/api/metrics");
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ requests: 0, ok: 0, errors: 0, rulesApplied: 0, last: [] });
    await request(app)
      .post("/v1/audio/speech")
      .send({ model: "sarvam-tts", input: '<break time="1s"/>**Listen** now.', voice: "alloy", response_format: "mp3" });
    const after = await request(app).get("/api/metrics");
    expect(after.body.requests).toBe(1);
    expect(after.body.ok).toBe(1);
    expect(after.body.rulesApplied).toBeGreaterThanOrEqual(2);
    expect(after.body.shieldMsP50).toBeGreaterThanOrEqual(0);
    expect(after.body.last[0]).toMatchObject({ status: 200, chunks: 1, fallbacks: 0 });
    expect(JSON.stringify(after.body)).not.toMatch(/Listen|sarvam-tts|bulbul|secret/i);
  });

  it("POST /v1/audio/speech splits long input into <=500-char chunks and concatenates audio", async () => {
    const seen: string[] = [];
    const client = {
      tts: async (req: Record<string, unknown>) => {
        seen.push(String(req.text));
        return { ok: true, status: 200, warnings: [], latencyMs: 30, audio: Buffer.from([seen.length, seen.length]) };
      },
    } as never;
    const app = makeApp({ client });
    const longInput = "The last train leaves at midnight and the platform is quiet. ".repeat(11).trim();
    const res = await request(app)
      .post("/v1/audio/speech")
      .send({ model: "sarvam-tts", input: longInput, voice: "alloy", response_format: "pcm" });
    expect(res.status).toBe(200);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every((c) => c.length <= 500)).toBe(true);
    expect(res.headers["x-chaosvoice-chunks"]).toBe(String(seen.length));
    expect(res.headers["content-type"]).toMatch(/audio\/pcm/);
    expect(res.body.length).toBe(seen.length * 2);
  });

  it("POST /v1/audio/speech retries once with a fallback speaker when the primary call fails", async () => {
    const speakers: unknown[] = [];
    let call = 0;
    const client = {
      tts: async (req: Record<string, unknown>) => {
        speakers.push(req.speaker);
        call += 1;
        if (call === 1) return { ok: false, status: 503, warnings: [], latencyMs: 50, error: "busy" };
        return { ok: true, status: 200, warnings: [], latencyMs: 50, audio: Buffer.from("ID3fb") };
      },
    } as never;
    const app = makeApp({ client });
    const res = await request(app)
      .post("/v1/audio/speech")
      .send({ model: "sarvam-tts", input: "hello fallback", voice: "onyx", response_format: "opus" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/audio\/ogg/);
    expect(res.headers["x-litellm-attempted-fallbacks"]).toBe("1");
    expect(res.headers["x-litellm-model-id"]).toBe("sarvam-tts");
    expect(speakers).toHaveLength(2);
    expect(speakers[0]).toBe("mukul_hi_suspense");
    expect(speakers[1]).toBe("aparna_en_companion");
  });

  it("GET /api/read/config lists languages, modes and the character cap", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/read/config");
    expect(res.status).toBe(200);
    expect(res.body.languages).toHaveLength(11);
    expect(res.body.languages[0]).toMatchObject({ code: "en-IN", label: "English" });
    expect(res.body.modes).toEqual(["everyday", "story", "study", "dev"]);
    expect(res.body.maxChars).toBeGreaterThan(100);
  });

  it("POST /api/read cleans text, speaks it with the language voice, returns plain fixes and caches repeats", async () => {
    const seen: Record<string, unknown>[] = [];
    const client = {
      tts: async (req: Record<string, unknown>) => {
        seen.push(req);
        return { ok: true, status: 200, warnings: [], latencyMs: 50, audio: Buffer.from("ID3mp3") };
      },
    } as never;
    const app = makeApp({ client });
    const res = await request(app).post("/api/read").send({ text: "**Listen** to ₹1,50,000.", language: "en-IN", mode: "everyday" });
    expect(res.status).toBe(200);
    expect(res.body.audio).toMatch(/^data:audio\/mpeg;base64,/);
    expect(res.body.cleaned).toBe("Listen to one lakh fifty thousand rupees.");
    expect(res.body.fixes).toContain("Removed **bold** marks");
    expect(res.body.fixes).toContain("Read rupee amounts in Indian words");
    expect(res.body.applied).toEqual(expect.arrayContaining(["markdown-bold", "inr-amounts"]));
    expect(res.body.chunks).toBe(1);
    expect(res.body.cached).toBe(false);
    expect(seen[0]).toMatchObject({ language_code: "en-IN", speaker: "aparna_en_companion", output_audio_codec: "mp3" });
    expect(seen[0].text).toBe("Listen to one lakh fifty thousand rupees.");
    expect(JSON.stringify(res.body)).not.toMatch(/bulbul|deepseek|preview\./i);

    const again = await request(app).post("/api/read").send({ text: "**Listen** to ₹1,50,000.", language: "en-IN" });
    expect(again.status).toBe(200);
    expect(again.body.cached).toBe(true);
    expect(seen).toHaveLength(1);

    const hi = await request(app).post("/api/read").send({ text: "नमस्ते", language: "hi-IN" });
    expect(hi.status).toBe(200);
    expect(seen[1]).toMatchObject({ language_code: "hi-IN", speaker: "roopa_hi_companion" });
  });

  it("POST /api/read validates input and enforces the rate limit", async () => {
    const client = { tts: async () => ({ ok: true, status: 200, warnings: [], latencyMs: 10, audio: Buffer.from("ID3") }) } as never;
    const app = makeApp({ client, readLimits: { perIpPerHour: 1, globalPerDay: 100 }, readMaxChars: 50 });
    expect((await request(app).post("/api/read").send({ text: "   " })).status).toBe(400);
    expect((await request(app).post("/api/read").send({ text: "x".repeat(51) })).status).toBe(400);
    expect((await request(app).post("/api/read").send({ text: "hello" })).status).toBe(200);
    const limited = await request(app).post("/api/read").send({ text: "hello again" });
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe("rate_limited");
    expect(limited.headers["retry-after"]).toBeTruthy();
  });
});
