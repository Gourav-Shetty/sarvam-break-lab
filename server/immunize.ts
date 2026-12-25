import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { computePeaks, parseWav } from "../runner/audio";
import { healFailure, type ChaosRun, type ImmunizedItem } from "../runner/chaos";
import { AUTO_RULES_PATH } from "../runner/shield";
import type { SarvamClient } from "../runner/sarvam";
import type { CaseResult } from "../runner/types";

export interface ImmunizedPublicItem {
  nodeId: string;
  rule: ImmunizedItem["rule"];
  coveredBy?: string[];
  shielded: string;
  chunks: string[];
  applied: ImmunizedItem["applied"];
  elapsedMs: number;
  before: { score: number; result: CaseResult; peaks: number[] };
  after: { score: number; result: CaseResult; peaks: number[] };
}

export interface ImmunizeDeps {
  client: Pick<SarvamClient, "chat" | "tts" | "stt">;
  outDir?: string;
  publicDataDir?: string;
  autoRulesPath?: string;
  baselinePath?: string;
}

interface PublicChaosNode {
  id: string;
  text: string;
  language_code: string;
  speaker: string;
  score: number;
  peaks?: number[];
  result: CaseResult;
}

interface PublicChaos {
  nodes: PublicChaosNode[];
}

function peaksFromWav(path: string): number[] {
  try {
    return computePeaks(parseWav(readFileSync(path)), 60);
  } catch {
    return [];
  }
}

/**
 * Live Immunize: looks up the node in out/chaos/latest.json (or the committed
 * web/public/data/chaos.json on a fresh clone), heals it, and returns peaks +
 * playable audio paths for both the before and after clips.
 */
export function createImmunizeImpl(deps: ImmunizeDeps): (caseId: string) => Promise<ImmunizedPublicItem> {
  const outDir = deps.outDir ?? "out";
  const publicDataDir = deps.publicDataDir ?? join("web", "public", "data");
  const autoRulesPath = deps.autoRulesPath ?? AUTO_RULES_PATH;
  const baselinePath = deps.baselinePath ?? "data/shield-rules.json";

  return async (caseId: string): Promise<ImmunizedPublicItem> => {
    const latestPath = join(outDir, "chaos", "latest.json");
    const publicPath = join(publicDataDir, "chaos.json");
    let node: { id: string; text: string; language_code: string; speaker: string; score: number; result: CaseResult } | null = null;
    let beforePeaks: number[] = [];
    let beforeAudioFile: string | undefined;

    if (existsSync(latestPath)) {
      const run = JSON.parse(readFileSync(latestPath, "utf8")) as ChaosRun;
      const n = run.nodes.find((x) => x.id === caseId);
      if (n) {
        node = { id: n.id, text: n.text, language_code: n.language_code, speaker: n.speaker, score: n.score, result: n.result };
        const src = join(outDir, "chaos", n.result.audioFile ?? "");
        if (n.result.audioFile && existsSync(src)) {
          beforePeaks = peaksFromWav(src);
          const parts = n.result.audioFile.split("/");
          beforeAudioFile = parts.length === 3 ? `/api/chaos-audio/${parts[1]}/${parts[2]}` : undefined;
        }
      }
    }
    if (!node && existsSync(publicPath)) {
      const pub = JSON.parse(readFileSync(publicPath, "utf8")) as PublicChaos;
      const pn = pub.nodes.find((x) => x.id === caseId);
      if (pn) {
        node = { id: pn.id, text: pn.text, language_code: pn.language_code, speaker: pn.speaker, score: pn.score, result: pn.result };
        beforePeaks = pn.peaks ?? [];
        beforeAudioFile = pn.result.audioFile;
      }
    }
    if (!node) throw new Error(`node not found: ${caseId}`);

    const res = await healFailure(
      deps.client,
      {
        caseId: node.id,
        text: node.text,
        transcript: node.result.transcript,
        findings: node.result.findings,
        language_code: node.language_code,
        speaker: node.speaker,
        before: { score: node.score, result: node.result },
      },
      autoRulesPath,
      { outDir, baselinePath },
    );
    if (!res.after || !res.shielded || !res.chunks || !res.applied || res.elapsedMs === undefined) {
      throw new Error(res.reason ?? "healer could not find a safe rule");
    }

    const beforeResult: CaseResult = { ...node.result, audioFile: beforeAudioFile };
    const afterFile = res.after.audioFile ?? "";
    const afterBase = afterFile.split("/").pop() ?? "";
    const afterSrc = join(outDir, afterFile);
    const afterPeaks = existsSync(afterSrc) ? peaksFromWav(afterSrc) : [];
    const afterResult: CaseResult = { ...res.after.result, audioFile: afterBase ? `/api/audio/immunized/${afterBase}` : undefined };

    return {
      nodeId: node.id,
      rule: res.rule,
      coveredBy: res.coveredBy,
      shielded: res.shielded,
      chunks: res.chunks,
      applied: res.applied,
      elapsedMs: res.elapsedMs,
      before: { score: res.before.score, result: beforeResult, peaks: beforePeaks },
      after: { score: res.after.score, result: afterResult, peaks: afterPeaks },
    };
  };
}
