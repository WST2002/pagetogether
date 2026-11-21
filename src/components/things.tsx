// Small drawn objects for the maths stories: they look the same on every phone, unlike emoji.
export type ThingKind = "roti" | "mango" | "laddoo" | "note100" | "note10" | "coin";

export function Thing({ kind, faded = false, className = "size-9" }: { kind: ThingKind; faded?: boolean; className?: string }) {
  const style = faded ? "opacity-25 grayscale" : "";
  if (kind === "note100" || kind === "note10") {
    const label = kind === "note100" ? "100" : "10";
    return (
      <svg viewBox="0 0 48 28" className={`h-7 w-12 ${style}`} aria-hidden>
        <rect
          x="1"
          y="1"
          width="46"
          height="26"
          rx="4"
          fill={kind === "note100" ? "#c7b8e6" : "#e8c9a0"}
          stroke="#5b4a8a"
          strokeOpacity="0.35"
        />
        <circle cx="12" cy="14" r="6" fill="none" stroke="#5b4a8a" strokeOpacity="0.4" />
        <text x="32" y="18.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#2c2350">
          {label}
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className={`${className} ${style}`} aria-hidden>
      {kind === "roti" && (
        <>
          <circle cx="20" cy="20" r="17" fill="#ecd0a0" stroke="#c99a58" strokeWidth="2" />
          <circle cx="13" cy="15" r="2.2" fill="#b98447" />
          <circle cx="24" cy="12" r="1.6" fill="#b98447" />
          <circle cx="27" cy="24" r="2.4" fill="#b98447" />
          <circle cx="15" cy="27" r="1.7" fill="#b98447" />
        </>
      )}
      {kind === "mango" && (
        <>
          <path d="M20 8c9 0 14 8 13 16-1 8-8 11-14 10-7-1-12-6-12-13C7 13 12 8 20 8Z" fill="#f6b23c" stroke="#d98a1b" strokeWidth="1.5" />
          <path d="M20 8c1-3 4-5 8-5-1 4-4 6-8 5Z" fill="#4c9a4a" />
        </>
      )}
      {kind === "laddoo" && (
        <>
          <circle cx="20" cy="21" r="15" fill="#f0a23a" stroke="#cf7f1d" strokeWidth="1.5" />
          {[
            [14, 16],
            [22, 13],
            [27, 20],
            [18, 24],
            [24, 28],
            [12, 25],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="#fbe2a8" />
          ))}
        </>
      )}
      {kind === "coin" && (
        <>
          <circle cx="20" cy="20" r="16" fill="#f2cf5b" stroke="#c9a227" strokeWidth="2" />
          <text x="20" y="25" textAnchor="middle" fontSize="14" fontWeight="700" fill="#7a5c00">
            1
          </text>
        </>
      )}
    </svg>
  );
}
