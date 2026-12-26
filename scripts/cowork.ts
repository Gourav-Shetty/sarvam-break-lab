import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildCoworkRun,
  buildEvidencePack,
  loadCoworkSourceData,
  type CoworkRunMeta,
} from "../runner/cowork";

/**
 * npm run cowork — Indus Cowork release-readiness analyst.
 *
 *   npm run cowork -- bundle       write the evidence pack to out/cowork/evidence.md (attach it in Cowork)
 *   npm run cowork                 verify the latest saved run in cowork/runs/ → out/cowork/latest.json
 *   npm run cowork -- --run <dir>  verify a specific run directory instead
 *
 * Cowork is invite-only and dashboard-run (no public API): the human runs the
 * `chaosvoice-release-readiness` skill with cowork/task.md and saves the reply
 * verbatim under cowork/runs/<date>/. This script never edits the reply — it
 * reads the facts Cowork was given, refuses a run whose evidence.md no longer
 * hashes to meta.json, and re-checks each claim's citations against the pack.
 */

const RUNS_DIR = join("cowork", "runs");
const OUT_FILE = join("out", "cowork", "latest.json");

function bundle(): void {
  const pack = buildEvidencePack(loadCoworkSourceData());
  mkdirSync("out/cowork", { recursive: true });
  writeFileSync(join("out", "cowork", "evidence.md"), pack.markdown);
  console.log(`evidence pack: ${pack.facts.length} facts · ${pack.markdown.length} bytes · sha256 ${pack.sha256}`);
  console.log("attach out/cowork/evidence.md to a new Cowork task and paste cowork/task.md");
}

function pickRunDir(args: string[]): string {
  const flagIndex = args.indexOf("--run");
  if (flagIndex >= 0) {
    const value = (args[flagIndex + 1] ?? "").trim();
    if (!value) throw new Error("--run needs a run directory (for example cowork/runs/2026-12-26)");
    return value;
  }
  if (!existsSync(RUNS_DIR)) throw new Error(`no run directories under ${RUNS_DIR}/ — run the Cowork task and save cowork/runs/<date>/ first`);
  const dirs = readdirSync(RUNS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  if (dirs.length === 0) throw new Error(`no run directories under ${RUNS_DIR}/ — run the Cowork task and save cowork/runs/<date>/ first`);
  // Lexicographically greatest directory name (YYYY-MM-DD sorts by date) — never mtime.
  return join(RUNS_DIR, dirs[dirs.length - 1]);
}

function verify(args: string[]): void {
  const dir = pickRunDir(args);
  for (const name of ["meta.json", "evidence.md", "brief.md"]) {
    if (!existsSync(join(dir, name))) throw new Error(`missing ${name} in ${dir}/`);
  }
  const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) as CoworkRunMeta;
  const evidenceMarkdown = readFileSync(join(dir, "evidence.md"), "utf8");
  const briefMarkdown = readFileSync(join(dir, "brief.md"), "utf8");
  const pack = buildEvidencePack(loadCoworkSourceData());
  const run = buildCoworkRun({ meta, evidenceMarkdown, briefMarkdown, currentEvidenceSha256: pack.sha256 });

  mkdirSync("out/cowork", { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(run, null, 2));

  console.log(`\nCowork brief · verdict ${run.verdict} · ${run.headline}`);
  for (const c of run.claims) {
    let suffix = "";
    if (c.status === "uncited") suffix = " — no facts cited";
    else if (c.status === "mismatch") {
      const parts: string[] = [];
      if (c.unknownFacts.length > 0) parts.push(`unknown key ${c.unknownFacts.join(", ")}`);
      if (c.unbackedFigures.length > 0) parts.push(`unbacked figure ${c.unbackedFigures.join(", ")}`);
      suffix = ` — ${parts.join("; ")}`;
    }
    console.log(`  ${c.status.padEnd(8)} ${c.claim}${suffix}`);
  }
  const { checks } = run;
  console.log(
    `\n${checks.backed}/${checks.claims} claims backed · ${checks.figuresBacked}/${checks.figures} figures backed · ${checks.mismatch} mismatch · ${checks.uncited} uncited${run.stale ? " · STALE: evidence pack changed since this run" : ""}`,
  );
  console.log(`wrote ${OUT_FILE} — next: npm run export:site`);
}

try {
  const args = process.argv.slice(2);
  if (args[0] === "bundle") bundle();
  else verify(args);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
