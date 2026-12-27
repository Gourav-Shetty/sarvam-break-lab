import { lazy, Suspense, useEffect, useState } from "react";

const Mitthu3D = lazy(() => import("./Mitthu3D"));

/** Friendly 2D Mitthu — used as the fallback and in small sizes. */
export function MitthuSvg({ speaking = false }: { speaking?: boolean }) {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label="Mitthu the parrot" className={`mitthu-svg-art ${speaking ? "is-speaking" : ""}`}>
      <ellipse cx="100" cy="186" rx="46" ry="8" fill="#E7D8C3" opacity="0.7" />
      <g className="mitthu-bob">
        {/* tail */}
        <path d="M84 150 Q78 186 92 190 Q100 170 100 152 Z" fill="#15803D" />
        <path d="M116 150 Q122 186 108 190 Q100 170 100 152 Z" fill="#15803D" />
        {/* feet */}
        <rect x="82" y="166" width="10" height="16" rx="5" fill="#F59E0B" />
        <rect x="108" y="166" width="10" height="16" rx="5" fill="#F59E0B" />
        {/* body */}
        <ellipse cx="100" cy="118" rx="50" ry="56" fill="#22C55E" />
        <ellipse cx="100" cy="128" rx="32" ry="38" fill="#FDE68A" />
        {/* wings */}
        <ellipse className="mitthu-wing mitthu-wing-l" cx="52" cy="118" rx="16" ry="34" fill="#15803D" />
        <ellipse className="mitthu-wing mitthu-wing-r" cx="148" cy="118" rx="16" ry="34" fill="#15803D" />
        {/* head */}
        <circle cx="100" cy="66" r="38" fill="#16A34A" />
        {/* crest */}
        <ellipse cx="92" cy="26" rx="7" ry="14" fill="#F59E0B" transform="rotate(-18 92 26)" />
        <ellipse cx="104" cy="22" rx="7" ry="15" fill="#F59E0B" transform="rotate(4 104 22)" />
        <ellipse cx="116" cy="27" rx="7" ry="13" fill="#F59E0B" transform="rotate(22 116 27)" />
        {/* eyes */}
        <g className="mitthu-eyes">
          <circle cx="86" cy="62" r="10" fill="#FFFFFF" />
          <circle cx="114" cy="62" r="10" fill="#FFFFFF" />
          <circle cx="88" cy="63" r="4.6" fill="#1F1A17" />
          <circle cx="112" cy="63" r="4.6" fill="#1F1A17" />
          <circle cx="89.5" cy="61" r="1.6" fill="#FFFFFF" />
          <circle cx="113.5" cy="61" r="1.6" fill="#FFFFFF" />
        </g>
        {/* cheeks */}
        <circle cx="74" cy="76" r="6" fill="#FB923C" opacity="0.55" />
        <circle cx="126" cy="76" r="6" fill="#FB923C" opacity="0.55" />
        {/* beak */}
        <path className="mitthu-beak-top" d="M100 68 Q116 70 112 84 Q106 92 100 92 Q94 92 88 84 Q84 70 100 68 Z" fill="#F59E0B" />
        <path className="mitthu-beak-bottom" d="M92 86 Q100 98 108 86 Q100 92 92 86 Z" fill="#D97706" />
      </g>
    </svg>
  );
}

function canUse3D(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Mitthu in 3D (three.js) when WebGL + motion are available, otherwise the SVG. */
export function Mitthu({ speaking = false, size = 240, className = "" }: { speaking?: boolean; size?: number; className?: string }) {
  const [use3d, setUse3d] = useState(false);
  useEffect(() => {
    setUse3d(canUse3D());
  }, []);
  return (
    <div className={`mitthu ${className}`} style={{ width: size, maxWidth: "100%", aspectRatio: "1 / 1" }} aria-hidden="true">
      {use3d ? (
        <Suspense fallback={<MitthuSvg speaking={speaking} />}>
          <Mitthu3D speaking={speaking} />
        </Suspense>
      ) : (
        <MitthuSvg speaking={speaking} />
      )}
    </div>
  );
}
