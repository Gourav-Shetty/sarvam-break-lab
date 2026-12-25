import { useMemo } from "react";
import type { ChaosNodePublic } from "../lib/data";

const CATEGORY_LABEL: Record<string, string> = {
  markup: "Markup",
  tag_abuse: "Tag abuse",
  code_switch: "Code-switch",
  homograph: "Homograph",
  phonetic: "Phonetic",
  sound_alike: "Sound-alike",
  length: "Length",
  other: "Other",
};

interface FlowNode {
  id: string;
  col: 0 | 1 | 2;
  label: string;
  count: number;
  passRatio: number;
  color: string;
  y: number;
  h: number;
  x: number;
}

interface FlowLink {
  source: string;
  target: string;
  value: number;
  color: string;
  sy: number;
  sh: number;
  ty: number;
  th: number;
  sx: number;
  tx: number;
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/** Interpolates red (#d32f2f) -> yellow (#ffeb3b) -> green (#2e7d32) by pass ratio [0..1]. */
function interpolatePassColor(ratio: number): string {
  const r = Math.max(0, Math.min(1, ratio));
  if (r < 0.5) {
    const t = r / 0.5;
    return `rgb(${lerp(211, 255, t)}, ${lerp(47, 235, t)}, ${lerp(47, 59, t)})`;
  }
  const t = (r - 0.5) / 0.5;
  return `rgb(${lerp(255, 46, t)}, ${lerp(235, 125, t)}, ${lerp(59, 50, t)})`;
}

function categoryKey(n: ChaosNodePublic): string {
  const raw = n.triage?.category ?? "other";
  return raw in CATEGORY_LABEL ? raw : "other";
}

function genLabel(g: number): string {
  return g === 0 ? "Seeds" : `Gen ${g}`;
}

export function AttackFlow({ nodes }: { nodes: ChaosNodePublic[] }) {
  const layout = useMemo(() => {
    const W = 920;
    const H = 320;
    const padTop = 36;
    const padBottom = 18;
    const nodeW = 14;
    const colX: [number, number, number] = [148, 453, 748];
    const gap = 12;

    const catStats = new Map<string, { total: number; pass: number }>();
    const genStats = new Map<number, { total: number; pass: number }>();
    const catToGen = new Map<string, number>();
    const genToOut = new Map<string, number>();
    let passCount = 0;
    let failCount = 0;

    for (const n of nodes) {
      const cat = categoryKey(n);
      const isPass = n.score < 35;
      if (isPass) passCount += 1;
      else failCount += 1;

      const cs = catStats.get(cat) ?? { total: 0, pass: 0 };
      cs.total += 1;
      if (isPass) cs.pass += 1;
      catStats.set(cat, cs);

      const gs = genStats.get(n.generation) ?? { total: 0, pass: 0 };
      gs.total += 1;
      if (isPass) gs.pass += 1;
      genStats.set(n.generation, gs);

      const cgKey = `${cat}__g${n.generation}`;
      catToGen.set(cgKey, (catToGen.get(cgKey) ?? 0) + 1);

      const goKey = `g${n.generation}__${isPass ? "pass" : "fail"}`;
      genToOut.set(goKey, (genToOut.get(goKey) ?? 0) + 1);
    }

    const totalNodes = Math.max(1, nodes.length);
    const col0Keys = [...catStats.entries()].sort((a, b) => b[1].total - a[1].total).map(([k]) => k);
    const col1Keys = [...genStats.keys()].sort((a, b) => a - b);

    const usableH = H - padTop - padBottom;
    const placeColumn = (
      items: { id: string; label: string; count: number; passRatio: number; color: string }[],
      col: 0 | 1 | 2,
    ): FlowNode[] => {
      const totalGap = Math.max(0, items.length - 1) * gap;
      const scale = Math.max(1, usableH - totalGap) / totalNodes;
      let y = padTop;
      const minH = 12;
      const rawHeights = items.map((it) => Math.max(minH, it.count * scale));
      const sumH = rawHeights.reduce((a, b) => a + b, 0) + totalGap;
      const factor = sumH > usableH ? (usableH - totalGap) / Math.max(1, sumH - totalGap) : 1;
      if (sumH < usableH) {
        y = padTop + (usableH - sumH) / 2;
      }
      return items.map((it, i) => {
        const h = rawHeights[i] * factor;
        const node: FlowNode = { ...it, col, x: colX[col], y, h };
        y += h + gap;
        return node;
      });
    };

    const flowNodes: FlowNode[] = [
      ...placeColumn(
        col0Keys.map((k) => {
          const st = catStats.get(k)!;
          return {
            id: `cat:${k}`,
            label: `${CATEGORY_LABEL[k]} (${st.total})`,
            count: st.total,
            passRatio: st.total ? st.pass / st.total : 0,
            color: "var(--flow-mid, #8884d8)",
          };
        }),
        0,
      ),
      ...placeColumn(
        col1Keys.map((g) => {
          const st = genStats.get(g)!;
          return {
            id: `gen:${g}`,
            label: `${genLabel(g)} (${st.total})`,
            count: st.total,
            passRatio: st.total ? st.pass / st.total : 0,
            color: "var(--flow-mid, #8884d8)",
          };
        }),
        1,
      ),
      ...placeColumn(
        [
          ...(failCount > 0
            ? [{ id: "out:fail", label: `Vulnerable (${failCount})`, count: failCount, passRatio: 0, color: "var(--flow-fail, #d32f2f)" }]
            : []),
          ...(passCount > 0
            ? [{ id: "out:pass", label: `Defended (${passCount})`, count: passCount, passRatio: 1, color: "var(--flow-pass, #2e7d32)" }]
            : []),
        ],
        2,
      ),
    ];

    const byId = new Map(flowNodes.map((n) => [n.id, n]));
    const outOffsets = new Map<string, number>();
    const inOffsets = new Map<string, number>();

    const links: FlowLink[] = [];
    const addLink = (sourceId: string, targetId: string, value: number) => {
      const s = byId.get(sourceId);
      const t = byId.get(targetId);
      if (!s || !t || value <= 0) return;
      const sh = (value / Math.max(1, s.count)) * s.h;
      const th = (value / Math.max(1, t.count)) * t.h;
      const sy = s.y + (outOffsets.get(sourceId) ?? 0);
      const ty = t.y + (inOffsets.get(targetId) ?? 0);
      outOffsets.set(sourceId, (outOffsets.get(sourceId) ?? 0) + sh);
      inOffsets.set(targetId, (inOffsets.get(targetId) ?? 0) + th);
      links.push({
        source: sourceId,
        target: targetId,
        value,
        color: targetId === "out:fail" ? "#d32f2f" : targetId === "out:pass" ? "#2e7d32" : interpolatePassColor(s.passRatio),
        sy,
        sh,
        ty,
        th,
        sx: s.x + nodeW,
        tx: t.x,
      });
    };

    for (const cat of col0Keys) {
      for (const g of col1Keys) {
        const val = catToGen.get(`${cat}__g${g}`) ?? 0;
        addLink(`cat:${cat}`, `gen:${g}`, val);
      }
    }
    for (const g of col1Keys) {
      addLink(`gen:${g}`, "out:fail", genToOut.get(`g${g}__fail`) ?? 0);
      addLink(`gen:${g}`, "out:pass", genToOut.get(`g${g}__pass`) ?? 0);
    }

    return { W, H, nodeW, colX, flowNodes, links, byId };
  }, [nodes]);

  if (nodes.length === 0) return null;

  return (
    <div className="flow-card">
      <div className="flow-head">
        <h3>Attack-path flow</h3>
        <div className="flow-legend">
          <span><i style={{ background: "#d32f2f" }} />Vulnerable</span>
          <span><i style={{ background: "#ffeb3b" }} />Mixed</span>
          <span><i style={{ background: "#2e7d32" }} />Defended</span>
        </div>
      </div>
      <div className="flow-wrap">
        <svg
          className="flow-svg"
          viewBox={`0 0 ${layout.W} ${layout.H}`}
          role="img"
          aria-label="Sankey flow from trap category to generation to vulnerable or defended outcome"
        >
          <text x={layout.colX[0] + layout.nodeW / 2} y={18} textAnchor="middle" className="flow-col-label">
            TRAP CATEGORY
          </text>
          <text x={layout.colX[1] + layout.nodeW / 2} y={18} textAnchor="middle" className="flow-col-label">
            GENERATION
          </text>
          <text x={layout.colX[2] + layout.nodeW / 2} y={18} textAnchor="middle" className="flow-col-label">
            OUTCOME
          </text>

          {layout.links.map((lk, i) => {
            const cx = (lk.sx + lk.tx) / 2;
            const d = [
              `M ${lk.sx} ${lk.sy}`,
              `C ${cx} ${lk.sy}, ${cx} ${lk.ty}, ${lk.tx} ${lk.ty}`,
              `L ${lk.tx} ${lk.ty + lk.th}`,
              `C ${cx} ${lk.ty + lk.th}, ${cx} ${lk.sy + lk.sh}, ${lk.sx} ${lk.sy + lk.sh}`,
              "Z",
            ].join(" ");
            const sLabel = layout.byId.get(lk.source)?.label ?? lk.source;
            const tLabel = layout.byId.get(lk.target)?.label ?? lk.target;
            return (
              <path key={i} d={d} fill={lk.color} fillOpacity={0.34} className="flow-link">
                <title>{`${sLabel} → ${tLabel}: ${lk.value} node(s)`}</title>
              </path>
            );
          })}

          {layout.flowNodes.map((n) => {
            const labelRight = n.col === 2;
            const labelCenter = n.col === 1;
            const tx = labelRight ? n.x + layout.nodeW + 10 : labelCenter ? n.x + layout.nodeW / 2 : n.x - 10;
            const anchor = labelRight ? "start" : labelCenter ? "middle" : "end";
            const ty = n.y + n.h / 2 + 4;
            const pillW = Math.max(66, n.label.length * 7.4 + 14);
            const pillH = 20;
            return (
              <g key={n.id}>
                <rect
                  x={n.x}
                  y={n.y}
                  width={layout.nodeW}
                  height={Math.max(4, n.h)}
                  rx={3}
                  fill={n.color}
                  fillOpacity={0.9}
                >
                  <title>{`${n.label} · ${Math.round(n.passRatio * 100)}% defended`}</title>
                </rect>
                {labelCenter && (
                  <rect
                    x={tx - pillW / 2}
                    y={n.y + n.h / 2 - pillH / 2}
                    width={pillW}
                    height={pillH}
                    rx={10}
                    fill="#14171d"
                    fillOpacity={0.92}
                    stroke="#2a303c"
                    strokeWidth={1}
                    pointerEvents="none"
                  />
                )}
                <text
                  x={tx}
                  y={ty}
                  textAnchor={anchor}
                  className={labelCenter ? "flow-node-label center" : "flow-node-label"}
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
