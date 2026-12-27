/** ChaosVoice mark: a soundwave "C" — voice + the ChaosVoice initial. Solid colours only. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#111827" />
      <path d="M32.5 14.2A13 13 0 1 0 32.5 33.8" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
      <rect x="19.5" y="19.5" width="3.4" height="9" rx="1.7" fill="#FFFFFF" />
      <rect x="25" y="16" width="3.4" height="16" rx="1.7" fill="#FFFFFF" />
      <rect x="30.5" y="20.5" width="3.4" height="7" rx="1.7" fill="#FFFFFF" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="cv-logo">
      <LogoMark size={size} />
      <span className="cv-logo-word">ChaosVoice</span>
    </span>
  );
}
