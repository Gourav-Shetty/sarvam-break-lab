import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildCoworkRun,
  buildEvidencePack,
  COWORK_SKILL_NAME,
  evidenceHash,
  loadCoworkSourceData,
  parseCoworkBrief,
  parseEvidenceFacts,
  verifyCoworkBrief,
  type CoworkBriefClaim,
  type CoworkRunMeta,
  type EvidenceFact,
} from "../runner/cowork";

const fact = (facts: EvidenceFact[], key: string) => facts.find((f) => f.key === key);

describe("evidence pack", () => {
  const pack = buildEvidencePack(loadCoworkSourceData(), { generatedAt: "2026-12-26T12:00:00Z" });

  it("carries the decision-driver facts with their kinds", () => {
    expect(fact(pack.facts, "critic.verdict")).toEqual({ key: "critic.verdict", value: "ship-with-caveats", kind: "stored" });
    expect(fact(pack.facts, "critic.run.breaks")?.value).toBe("25");
    expect(fact(pack.facts, "critic.fixes.ship")).toEqual({ key: "critic.fixes.ship", value: "3", kind: "derived" });
    expect(fact(pack.facts, "fixes.count")?.value).toBe("5");
    expect(fact(pack.facts, "fixes.target")).toEqual({ key: "fixes.target", value: "30", kind: "policy" });
    expect(fact(pack.facts, "fixes.reachedTarget")?.value).toBe("3");
    expect(fact(pack.facts, "fixes.missedTarget")?.value).toBe("2");
    expect(fact(pack.facts, "fixes[mut-g2-27].after")?.value).toBe("62");
    expect(fact(pack.facts, "fixes[mut-g2-27].delta")).toEqual({ key: "fixes[mut-g2-27].delta", value: "8", kind: "derived" });
    expect(fact(pack.facts, "voiceAgent.totals.behaviorsNotGraded")?.value).toBe("5");
    expect(fact(pack.facts, "voiceAgent.cases[1].passed")?.value).toBe("true");
    expect(fact(pack.facts, "multilingual.ok")?.value).toBe("10");
    expect(fact(pack.facts, "shield.rules.count")?.value).toBe("15");
    expect(fact(pack.facts, "shield.autoRules.count")?.value).toBe("0");
    expect(fact(pack.facts, "breakBoard.pass")?.value).toBe("54");
    expect(fact(pack.facts, "baseline.summary.fail")?.value).toBe("26");
  });

  it("keeps keys unique and round-trips through the markdown", () => {
    const keys = pack.facts.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(parseEvidenceFacts(pack.markdown)).toEqual(pack.facts);
    for (const f of pack.facts) expect(pack.markdown.split("`" + f.key + "`").length - 1).toBe(1);
  });

  it("hashes facts stably regardless of timestamp", () => {
    const again = buildEvidencePack(loadCoworkSourceData(), { generatedAt: "2027-01-01T00:00:00Z" });
    expect(again.sha256).toBe(pack.sha256);
    expect(pack.sha256).toBe(evidenceHash(pack.facts));
    expect(pack.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(pack.markdown).toContain("[stored]");
    expect(pack.markdown).toContain("[derived]");
    expect(pack.markdown).toContain("[policy]");
  });

  it("throws on a duplicate key", () => {
    const data = loadCoworkSourceData();
    data.critic.report.fixes.push({ ...data.critic.report.fixes[0] });
    expect(() => buildEvidencePack(data)).toThrow(/Duplicate evidence key/);
  });
});

const EVIDENCE = [
  "- `critic.run.breaks` = 25  [stored]",
  "- `critic.run.total` = 54  [stored]",
  '- `critic.model` = "deepseekv4.1-flash-1214"  [stored]',
  '- `critic.summary` = "Fixes cut leakage 70→30; two still miss."  [stored]',
  "- `chaos.summary.breaks` = 25  [stored]",
  "- `fixes[mut-g2-27].after` = 62  [stored]",
  "- `fixes.target` = 30  [policy]",
  "- `dubbing.amount` = 150000  [derived]",
  "- `fixes.reachedTarget` = 3  [derived]",
].join("\n");

const brief = (block: unknown, before = "## Verdict\n\nShip with caveats.\n\n") =>
  `${before}\`\`\`json\n${JSON.stringify(block, null, 2)}\n\`\`\`\n`;

const validBlock = {
  verdict: "ship-with-caveats",
  headline: "Most fixes land; two still miss.",
  claims: [
    { claim: "The fuzzer found 25 breaks in 54 nodes.", facts: ["critic.run.breaks", "critic.run.total", "chaos.summary.breaks"] },
    { claim: "Two fixes still miss the target score of 30; one lands at 62.", facts: ["fixes.target", "fixes[mut-g2-27].after"] },
  ],
  risks: ["Residual leakage above target."],
  nextActions: ["Revise the two weak rules."],
  gaps: [],
};

describe("parseCoworkBrief", () => {
  it("parses the fenced contract block and keeps the raw reply", () => {
    const md = brief(validBlock);
    const parsed = parseCoworkBrief(md);
    expect(parsed.verdict).toBe("ship-with-caveats");
    expect(parsed.headline).toBe("Most fixes land; two still miss.");
    expect(parsed.claims).toHaveLength(2);
    expect(parsed.risks).toEqual(["Residual leakage above target."]);
    expect(parsed.rawBrief).toBe(md.trimEnd());
    expect(parsed.prose).toBe("## Verdict\n\nShip with caveats.");
    expect(parsed.prose).not.toContain("```json");
  });

  it("uses the last valid block when the reply has several json fences", () => {
    const first = { verdict: "ship", headline: "draft", claims: [] };
    const md =
      "Example (not the answer):\n```json\n" + JSON.stringify(first) + "\n```\n\n" +
      "Not json at all:\n```json\n{oops}\n```\n\n" + brief(validBlock);
    expect(parseCoworkBrief(md).verdict).toBe("ship-with-caveats");
  });

  it("tolerates CRLF and trailing spaces from Windows copy-paste", () => {
    const md = brief(validBlock).replace(/\n/g, "  \r\n");
    expect(parseCoworkBrief(md).claims).toHaveLength(2);
    expect(parseEvidenceFacts(EVIDENCE.split("\n").join("  \r\n"))).toHaveLength(9);
  });

  it("defaults missing optional lists to []", () => {
    const parsed = parseCoworkBrief(brief({ verdict: "hold", headline: "Stop.", claims: [{ claim: "No 25 breaks.", facts: ["critic.run.breaks"] }] }));
    expect(parsed.risks).toEqual([]);
    expect(parsed.nextActions).toEqual([]);
    expect(parsed.gaps).toEqual([]);
  });

  it("rejects replies that break the contract", () => {
    expect(() => parseCoworkBrief("no code block here")).toThrow(/fenced/i);
    expect(() => parseCoworkBrief(brief({ ...validBlock, verdict: "ship-ish" }))).toThrow(/verdict/i);
    expect(() => parseCoworkBrief(brief({ ...validBlock, claims: [] }))).toThrow(/claims/i);
    expect(() => parseCoworkBrief(brief({ ...validBlock, headline: "  " }))).toThrow(/headline/i);
    expect(() => parseCoworkBrief(brief({ ...validBlock, claims: [{ claim: "x", facts: "critic.run.breaks" }] }))).toThrow(/facts/i);
    expect(() => parseCoworkBrief(brief({ ...validBlock, claims: [{ claim: "x", facts: [""] }] }))).toThrow(/facts/i);
  });

  it("keeps an empty facts array parseable so the verifier can mark it uncited", () => {
    const parsed = parseCoworkBrief(brief({ ...validBlock, claims: [{ claim: "One fix sits at 62.", facts: [] }] }));
    expect(parsed.claims[0].facts).toEqual([]);
    const { claims } = verifyCoworkBrief(parsed, EVIDENCE);
    expect(claims[0].status).toBe("uncited");
  });
});

describe("verifyCoworkBrief", () => {
  const check = (claims: CoworkBriefClaim[]) => verifyCoworkBrief({ claims }, EVIDENCE);

  it("marks fully cited claims backed and counts figures", () => {
    const { claims, checks } = check(validBlock.claims);
    expect(claims[0].status).toBe("backed");
    expect(claims[0].figures).toEqual(["25", "54"]);
    expect(claims[0].unbackedFigures).toEqual([]);
    expect(claims[1].status).toBe("backed");
    expect(checks).toEqual({ claims: 2, backed: 2, mismatch: 0, uncited: 0, figures: 4, figuresBacked: 4 });
  });

  it("marks a right figure under the wrong key as mismatch", () => {
    const { claims } = check([{ claim: "The fuzzer found 54 breaks.", facts: ["critic.run.breaks"] }]);
    expect(claims[0].status).toBe("mismatch");
    expect(claims[0].unbackedFigures).toEqual(["54"]);
  });

  it("marks unknown keys as mismatch", () => {
    const { claims } = check([{ claim: "Two fixes miss.", facts: ["fixes.missedTarget"] }]);
    expect(claims[0].status).toBe("mismatch");
    expect(claims[0].unknownFacts).toEqual(["fixes.missedTarget"]);
  });

  it("canonicalizes grouped and decimal figures", () => {
    const { claims } = check([
      { claim: "The quote is 1,50,000 rupees.", facts: ["dubbing.amount"] },
      { claim: "The target is 30.0 and three reach it.", facts: ["fixes.target", "fixes.reachedTarget"] },
    ]);
    expect(claims[0].figures).toEqual(["150000"]);
    expect(claims[0].status).toBe("backed");
    expect(claims[1].status).toBe("backed");
  });

  it("never treats an uncited claim as backed, even when its digits are real", () => {
    const { claims, checks } = check([{ claim: "One fix still sits at 62.", facts: [] }]);
    expect(claims[0].status).toBe("uncited");
    expect(claims[0].unbackedFigures).toEqual(["62"]);
    expect(checks.uncited).toBe(1);
    expect(checks.backed).toBe(0);
  });

  it("does not let a text fact back a figure", () => {
    const { claims } = check([{ claim: "Model 1214 fixed it.", facts: ["critic.model", "critic.summary"] }]);
    expect(claims[0].status).toBe("mismatch");
    expect(claims[0].unbackedFigures).toEqual(["1214"]);
  });

  it("accepts a digit-free claim whose keys exist", () => {
    const ok = verifyCoworkBrief({ claims: [{ claim: "The critic recommends shipping with caveats.", facts: ["critic.summary"] }] }, EVIDENCE);
    expect(ok.claims[0].status).toBe("backed");
    expect(ok.claims[0].figures).toEqual([]);
  });

  it("does not scan digits that are part of an identifier name", () => {
    const { claims } = check([
      {
        claim: "mut-g2-27 still sits at 62, above the 30-target (fixes[mut-g2-27].after).",
        facts: ["fixes[mut-g2-27].after", "fixes.target"],
      },
    ]);
    expect(claims[0].figures).toEqual(["62", "30"]);
    expect(claims[0].status).toBe("backed");
  });

  it("still scans plain multi-digit figures alongside identifier names", () => {
    const { claims } = check([
      { claim: "mut-g2-27 lands at 62 while the run has 54 nodes.", facts: ["fixes[mut-g2-27].after", "critic.run.breaks"] },
    ]);
    expect(claims[0].figures).toEqual(["62", "54"]);
    expect(claims[0].status).toBe("mismatch");
    expect(claims[0].unbackedFigures).toEqual(["54"]);
  });

  it("does not scan digits inside letter-digit names such as v4 or MP3", () => {
    const evidence = [
      '- `baseline.model` = "Bulbul v4 Flash (public)"  [stored]',
      "- `baseline.summary.pass` = 38  [stored]",
      "- `baseline.summary.warn` = 3  [stored]",
      "- `baseline.summary.fail` = 26  [stored]",
      "- `baseline.summary.total` = 67  [stored]",
    ].join("\n");
    const { claims } = verifyCoworkBrief(
      {
        claims: [
          {
            claim: "The baseline profile is unchanged at 38 pass, 3 warn and 26 fail of 67 on Bulbul v4 Flash.",
            facts: ["baseline.model", "baseline.summary.pass", "baseline.summary.warn", "baseline.summary.fail", "baseline.summary.total"],
          },
        ],
      },
      evidence,
    );
    expect(claims[0].figures).toEqual(["38", "3", "26", "67"]);
    expect(claims[0].status).toBe("backed");
  });
});

describe("buildCoworkRun", () => {
  const evidence = EVIDENCE + "\n";
  const sha = evidenceHash(parseEvidenceFacts(evidence));
  const meta: CoworkRunMeta = {
    skill: COWORK_SKILL_NAME,
    agent: "ChaosVoice Release Analyst",
    task: "Produce the release-readiness brief.",
    runAt: "2026-12-26T21:30:00+05:30",
    evidenceSha256: sha,
  };
  const input = { meta, evidenceMarkdown: evidence, briefMarkdown: brief(validBlock), currentEvidenceSha256: sha };

  it("builds a publishable run with provenance", () => {
    const run = buildCoworkRun(input);
    expect(run.skill).toBe("chaosvoice-release-readiness");
    expect(run.verdict).toBe("ship-with-caveats");
    expect(run.checks.backed).toBe(2);
    expect(run.stale).toBe(false);
    expect(run.evidenceSha256).toBe(sha);
    expect(run.rawBrief).toContain("```json");
    expect(run.note).toContain("judgement");
  });

  it("flags stale data when the current pack hash differs", () => {
    expect(buildCoworkRun({ ...input, currentEvidenceSha256: "0".repeat(64) }).stale).toBe(true);
  });

  it("refuses a run whose evidence.md does not hash to meta.evidenceSha256", () => {
    expect(() => buildCoworkRun({ ...input, meta: { ...meta, evidenceSha256: "f".repeat(64) } })).toThrow(/evidence/i);
    expect(() => buildCoworkRun({ ...input, evidenceMarkdown: evidence + "\n- `sneaky.key` = 1  [stored]\n" })).toThrow(/evidence/i);
  });

  it("refuses an empty evidence pack", () => {
    expect(() =>
      buildCoworkRun({ ...input, evidenceMarkdown: "# nothing here", meta: { ...meta, evidenceSha256: evidenceHash([]) } }),
    ).toThrow(/no facts/i);
  });
});

describe("cowork skill and task files", () => {
  it("commits the skill contract and the confidentiality rule", () => {
    const skill = readFileSync("cowork/skill/SKILL.md", "utf8");
    expect(skill).toContain(COWORK_SKILL_NAME);
    for (const needle of ['"verdict"', '"claims"', '"headline"', '"facts"', "ship-with-caveats", "Sarvam's latest TTS model", "fact keys"]) {
      expect(skill).toContain(needle);
    }
    expect(readFileSync("cowork/task.md", "utf8").trim().length).toBeGreaterThan(40);
  });
});

describe("committed Cowork run", () => {
  it("parses with valid meta/evidence and at least one backed claim", () => {
    const dirs = readdirSync("cowork/runs", { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
    const dir = join("cowork", "runs", dirs[dirs.length - 1]);
    expect(existsSync(join(dir, "brief.md"))).toBe(true);
    expect(existsSync(join(dir, "meta.json"))).toBe(true);
    const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) as CoworkRunMeta;
    const pack = buildEvidencePack(loadCoworkSourceData());
    const run = buildCoworkRun({
      meta,
      evidenceMarkdown: readFileSync(join(dir, "evidence.md"), "utf8"),
      briefMarkdown: readFileSync(join(dir, "brief.md"), "utf8"),
      currentEvidenceSha256: pack.sha256,
    });
    expect(run.claims.length).toBeGreaterThanOrEqual(4);
    expect(run.checks.backed).toBeGreaterThanOrEqual(1);
    expect(run.rawBrief).toContain("```json");
  });
});
