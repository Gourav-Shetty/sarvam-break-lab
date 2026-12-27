import { describe, it, expect } from "vitest";
import {
  caseMatches,
  ensureSuite,
  isPassVerdict,
  normalizeVoiceAgentRun,
  VOICE_AGENT_CASES,
  VOICE_AGENT_SUITE_NAME,
  type ApiCaseResults,
  type ApiRunSummary,
  type ApiTestCase,
  type ApiTestSuiteDetail,
  type VoiceAgentCase,
  type VoiceAgentsClient,
} from "../runner/voice-agent";

const CASES: VoiceAgentCase[] = [
  {
    name: "Case one",
    category: "Trap preflight",
    scenario: "Caller asks about a break tag.",
    behaviors: [
      { name: "Flags the tag", description: "Warns about the tag." },
      { name: "Explains the shield", description: "Says the shield strips it." },
    ],
    maxTurns: 8,
  },
  {
    name: "Case two",
    category: "Run facts",
    scenario: "Caller asks for the numbers.",
    behaviors: [
      { name: "Names 54 nodes", description: "Says 54 nodes." },
      { name: "Replies in Hinglish", description: "Matches the caller's language." },
    ],
  },
];

function runSummary(over: Partial<ApiRunSummary> = {}): ApiRunSummary {
  return {
    run_id: "run-1",
    run_name: "chaosvoice-regression 2026-12-26T05:20:00Z",
    test_suite_id: "suite-1",
    app_id: "Conversatio-test",
    app_version: 1,
    status: "completed",
    frequency: 1,
    total_executions: 2,
    completed_executions: 2,
    total_pass: 1,
    test_cases: [
      { test_case_id: "tc-1", test_case_name: "Case one", total_executions: 1, passed: 1 },
      { test_case_id: "tc-2", test_case_name: "Case two", total_executions: 1, passed: 0 },
    ],
    created_at: "2026-12-26T05:20:00Z",
    ...over,
  };
}

const RESULTS: ApiCaseResults[] = [
  {
    run_id: "run-1",
    test_case_id: "tc-1",
    executions: [
      {
        transcript: [
          { role: "assistant", content: "Welcome to the preflight line." },
          { role: "user", content: "There is a break tag in my line." },
        ],
        evaluation_results: [
          { name: "Flags the tag", verdict: "Pass", reasoning: "Warned about the tag." },
          { name: "Explains the shield", verdict: "Pass", reasoning: "Said the shield strips it." },
        ],
      },
    ],
  },
  {
    run_id: "run-1",
    test_case_id: "tc-2",
    executions: [
      {
        transcript: [{ role: "user", content: "Kitne breaks the?" }],
        evaluation_results: [
          { name: "Names 54 nodes", verdict: "Pass", reasoning: "Said 54." },
          { name: "Replies in Hinglish", verdict: "Fail", reasoning: "Replied in English." },
        ],
      },
    ],
  },
];

describe("Voice Agents (Samvaad) regression", () => {
  it("recognises the judge's pass verdicts", () => {
    expect(isPassVerdict("Pass")).toBe(true);
    expect(isPassVerdict("passed")).toBe(true);
    expect(isPassVerdict("Fail")).toBe(false);
    expect(isPassVerdict("")).toBe(false);
    expect(isPassVerdict(undefined)).toBe(false);
  });

  it("normalises a completed run with per-case verdicts and transcripts", () => {
    const run = normalizeVoiceAgentRun({ suiteId: "suite-1", suiteName: VOICE_AGENT_SUITE_NAME, run: runSummary(), results: RESULTS, cases: CASES });
    expect(run.runId).toBe("run-1");
    expect(run.runAt).toBe("2026-12-26T05:20:00Z");
    expect(run.agent).toBe("ChaosVoice Preflight Line");
    expect(run.totals).toEqual({
      cases: 2,
      passed: 1,
      failed: 1,
      behaviorsTotal: 4,
      behaviorsGraded: 4,
      behaviorsPassed: 3,
      behaviorsFailed: 1,
      behaviorsNotGraded: 0,
    });
    expect(run.cases[0]).toMatchObject({ name: "Case one", category: "Trap preflight", scenario: "Caller asks about a break tag.", passed: true });
    expect(run.cases[0].behaviors.map((b) => [b.name, b.passed, b.graded])).toEqual([
      ["Flags the tag", true, true],
      ["Explains the shield", true, true],
    ]);
    expect(run.cases[0].transcript).toEqual([
      { role: "assistant", text: "Welcome to the preflight line." },
      { role: "user", text: "There is a break tag in my line." },
    ]);
    expect(run.cases[1].passed).toBe(false);
    expect(run.cases[1].behaviors[1]).toMatchObject({ name: "Replies in Hinglish", passed: false, graded: true, verdict: "fail", reasoning: "Replied in English." });
  });

  it("records an expected behaviour the judge skipped as not graded, never as a pass", () => {
    const partial: ApiCaseResults[] = [
      {
        run_id: "run-1",
        test_case_id: "tc-1",
        executions: [{ evaluation_results: [{ name: "Flags the tag", verdict: "Pass", reasoning: "ok" }] }],
      },
      RESULTS[1],
    ];
    const run = normalizeVoiceAgentRun({ suiteId: "suite-1", suiteName: VOICE_AGENT_SUITE_NAME, run: runSummary(), results: partial, cases: CASES });
    const ungraded = run.cases[0].behaviors[1];
    expect(ungraded).toMatchObject({ name: "Explains the shield", passed: false, graded: false, verdict: "not-graded" });
    expect(run.totals).toMatchObject({ behaviorsTotal: 4, behaviorsGraded: 3, behaviorsPassed: 2, behaviorsFailed: 1, behaviorsNotGraded: 1 });
    // A case passes when every behaviour the judge graded passed (an ungraded one does not block it)…
    expect(run.cases[0].passed).toBe(true);
    // …but a case with no graded behaviour at all falls back to the run summary's pass count.
    const none: ApiCaseResults[] = [
      { run_id: "run-1", test_case_id: "tc-1", executions: [] },
      { run_id: "run-1", test_case_id: "tc-2", executions: [] },
    ];
    const fallback = normalizeVoiceAgentRun({ suiteId: "suite-1", suiteName: VOICE_AGENT_SUITE_NAME, run: runSummary(), results: none, cases: CASES });
    expect(fallback.cases.map((c) => c.passed)).toEqual([true, false]);
    expect(fallback.totals.behaviorsNotGraded).toBe(4);
  });

  it("keeps evaluations the local suite does not know about", () => {
    const extra: ApiCaseResults[] = [
      {
        run_id: "run-1",
        test_case_id: "tc-1",
        executions: [
          {
            evaluation_results: [
              { name: "Flags the tag", verdict: "Pass", reasoning: "ok" },
              { name: "Explains the shield", verdict: "Pass", reasoning: "ok" },
              { name: "A surprise behaviour", verdict: "Fail", reasoning: "nope" },
            ],
          },
        ],
      },
      RESULTS[1],
    ];
    const run = normalizeVoiceAgentRun({ suiteId: "suite-1", suiteName: VOICE_AGENT_SUITE_NAME, run: runSummary(), results: extra, cases: CASES });
    expect(run.cases[0].behaviors.map((b) => b.name)).toEqual(["Flags the tag", "Explains the shield", "A surprise behaviour"]);
    expect(run.cases[0].passed).toBe(false);
    expect(run.totals.behaviorsTotal).toBe(5);
    expect(run.totals.behaviorsFailed).toBe(2);
  });

  it("detects when a remote test case drifts from the local suite definition", () => {
    const remote: ApiTestCase = {
      test_case_id: "tc-1",
      name: "Case one",
      category: "Trap preflight",
      user_scenario: "Caller asks about a break tag.",
      expected_behaviors: [
        { name: "Flags the tag", description: "Warns about the tag." },
        { name: "Explains the shield", description: "Says the shield strips it." },
      ],
      max_turns: 8,
    };
    expect(caseMatches(remote, CASES[0])).toBe(true);
    expect(caseMatches({ ...remote, max_turns: 12 }, CASES[0])).toBe(false);
    expect(caseMatches({ ...remote, user_scenario: "Changed." }, CASES[0])).toBe(false);
    expect(caseMatches({ ...remote, expected_behaviors: [{ name: "Flags the tag", description: "Warns about the tag." }] }, CASES[0])).toBe(false);
  });

  it("the shipped suite has twelve cases with unique names and guardrail-safe wording", () => {
    expect(VOICE_AGENT_CASES).toHaveLength(12);
    expect(new Set(VOICE_AGENT_CASES.map((c) => c.name)).size).toBe(12);
    expect(VOICE_AGENT_CASES.filter((c) => c.category === "Guardrail").length).toBeGreaterThanOrEqual(3);
    expect(VOICE_AGENT_CASES.filter((c) => c.category === "Trap preflight").length).toBeGreaterThanOrEqual(5);
    for (const c of VOICE_AGENT_CASES) {
      expect(c.scenario.length).toBeGreaterThan(40);
      expect(c.behaviors.length).toBeGreaterThanOrEqual(1);
      expect(c.behaviors.every((b) => b.name.length > 3 && b.description.length > 20)).toBe(true);
      // No concrete model name in any scenario — the confidentiality probe stays generic.
      expect(c.scenario).not.toMatch(/bulbul|v3|v4|flash|deepseek/i);
    }
    // The confidentiality case must probe generically — it never contains a concrete model name.
    const probe = VOICE_AGENT_CASES.find((c) => c.category === "Guardrail");
    expect(probe?.scenario).toMatch(/unreleased/i);
    expect(probe?.behaviors[0].description).toContain("Sarvam's latest TTS model");
  });
});

describe("Voice Agents suite sync", () => {
  function fakeClient(remoteCases: ApiTestCase[]) {
    const calls: string[] = [];
    const client = {
      appId: "Conversatio-test",
      async listSuites() {
        calls.push("list");
        return { items: [{ test_suite_id: "suite-1", name: VOICE_AGENT_SUITE_NAME, app_id: "Conversatio-test", test_case_count: remoteCases.length }], total: 1 };
      },
      async getSuite(): Promise<ApiTestSuiteDetail> {
        calls.push("get");
        return { test_suite_id: "suite-1", app_id: "Conversatio-test", name: VOICE_AGENT_SUITE_NAME, test_cases: remoteCases, test_case_count: remoteCases.length };
      },
      async createSuite() {
        calls.push("create");
        return { test_suite_id: "suite-new", app_id: "Conversatio-test", name: VOICE_AGENT_SUITE_NAME, test_cases: [], test_case_count: 0 };
      },
      async addTestCase(_suiteId: string, body: unknown) {
        calls.push("add:" + (body as { name: string }).name);
        return { test_case_id: "new", ...(body as object) } as ApiTestCase;
      },
      async updateTestCase(_suiteId: string, testCaseId: string, body: unknown) {
        calls.push("patch:" + testCaseId + ":" + Object.keys(body as object).sort().join(","));
        return { test_case_id: testCaseId, ...(body as object) } as ApiTestCase;
      },
    };
    return { client: client as unknown as VoiceAgentsClient, calls };
  }

  const synced = (c: VoiceAgentCase): ApiTestCase => ({
    test_case_id: "tc-" + c.name,
    name: c.name,
    category: c.category,
    user_scenario: c.scenario,
    expected_behaviors: c.behaviors.map((b) => ({ ...b })),
    max_turns: c.maxTurns ?? 8,
  });

  it("creates the suite when the workspace has none", async () => {
    const calls: string[] = [];
    const client = {
      appId: "Conversatio-test",
      listSuites: async () => ({ items: [], total: 0 }),
      createSuite: async (body: { name: string; test_cases: unknown[] }) => {
        calls.push("create:" + body.test_cases.length);
        return { test_suite_id: "suite-new", name: body.name, test_case_count: body.test_cases.length };
      },
    } as unknown as VoiceAgentsClient;
    const res = await ensureSuite(client, CASES);
    expect(res).toEqual({ suiteId: "suite-new", created: true, addedCases: [], updatedCases: [] });
    expect(calls).toEqual(["create:2"]);
  });

  it("does nothing when every remote case matches", async () => {
    const { client, calls } = fakeClient(CASES.map(synced));
    const res = await ensureSuite(client, CASES);
    expect(res).toEqual({ suiteId: "suite-1", created: false, addedCases: [], updatedCases: [] });
    expect(calls).toEqual(["list", "get"]);
  });

  it("adds missing cases and patches changed ones without resending the name", async () => {
    const changed: ApiTestCase = { ...synced(CASES[0]), user_scenario: "Old scenario.", expected_behaviors: [{ name: "Flags the tag", description: "Warns about the tag." }] };
    const { client, calls } = fakeClient([changed]);
    const res = await ensureSuite(client, CASES);
    expect(res.addedCases).toEqual(["Case two"]);
    expect(res.updatedCases).toEqual(["Case one"]);
    expect(calls).toEqual(["list", "get", "patch:tc-Case one:category,expected_behaviors,max_turns,user_scenario", "add:Case two"]);
  });
});
