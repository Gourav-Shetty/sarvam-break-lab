import { describe, it, expect } from "vitest";
import { buildEvidencePack, evidenceHash, loadCoworkSourceData, parseEvidenceFacts, type EvidenceFact } from "../runner/cowork";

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
    expect(fact(pack.facts, "voiceAgent.totals.behaviorsNotGraded")?.value).toBe("3");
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
