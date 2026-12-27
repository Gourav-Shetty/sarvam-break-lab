import { useId } from "react";

/** ChaosVoice mark: a soundwave "C" — voice + the ChaosVoice initial. */
export function LogoMark({ size = 36 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`cvlg-${id}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#2DD4BF" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="#0E1116" />
      <path d="M32.5 14.2A13 13 0 1 0 32.5 33.8" stroke={`url(#cvlg-${id})`} strokeWidth="5" strokeLinecap="round" />
      <rect x="19.5" y="19.5" width="3.4" height="9" rx="1.7" fill="#FFF8EE" />
      <rect x="25" y="16" width="3.4" height="16" rx="1.7" fill="#FFF8EE" />
      <rect x="30.5" y="20.5" width="3.4" height="7" rx="1.7" fill="#FFF8EE" />
    </svg>
  );
}

export function Logo({ light = false, size = 36 }: { light?: boolean; size?: number }) {
  return (
    <span className={`cv-logo ${light ? "is-light" : ""}`}>
      <LogoMark size={size} />
      <span className="cv-logo-word">ChaosVoice</span>
    </span>
  );
}
