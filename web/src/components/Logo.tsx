/** ChaosVoice mark: the CHAOS wordmark in warm yellow, orange and cream. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <img
      className="cv-logo-mark"
      src={`${import.meta.env.BASE_URL}logo-chaos.png`}
      height={size}
      width={Math.round(size * (1024 / 736))}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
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
