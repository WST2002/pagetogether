// The hero picture: a phone reading a notebook page (ticks and one mistake) and an explanation bubble in several scripts.
const ROWS: { y: number; width: number; mark: "check" | "alert" }[] = [
  { y: 66, width: 62, mark: "check" },
  { y: 98, width: 48, mark: "check" },
  { y: 130, width: 70, mark: "alert" },
  { y: 162, width: 54, mark: "check" },
];

export function HeroArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 300" className={className} aria-hidden fill="none" overflow="visible">
      <defs>
        <filter id="hero-shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="12" stdDeviation="12" floodColor="#0b1233" floodOpacity="0.35" />
        </filter>
      </defs>
      <circle cx="292" cy="80" r="60" fill="#e8892b" opacity="0.28" />
      <circle cx="66" cy="232" r="52" fill="#ffffff" opacity="0.07" />
      <g filter="url(#hero-shadow)">
        <rect x="102" y="18" width="156" height="268" rx="28" fill="#0f1740" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2" />
        <rect x="112" y="30" width="136" height="244" rx="20" fill="#fbf8f1" />
      </g>
      <rect x="160" y="38" width="40" height="6" rx="3" fill="#1e2a5a" opacity="0.15" />
      {[78, 110, 142, 174, 206, 238].map((y) => (
        <line key={y} x1="122" x2="238" y1={y} y2={y} stroke="#c9d6f0" strokeWidth="1.5" />
      ))}
      {ROWS.map(({ y, width, mark }) => (
        <g key={y}>
          <rect x="126" y={y} width={width} height="7" rx="3.5" fill="#1e2a5a" opacity="0.6" />
          <circle cx="224" cy={y + 3.5} r="10" fill={mark === "check" ? "#1f7a46" : "#b45309"} />
          {mark === "check" ? (
            <path d={`M219 ${y + 3.5} l3.5 3.5 6-7`} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d={`M224 ${y - 1.5} v5.5 m0 4 v.5`} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          )}
        </g>
      ))}
      <g filter="url(#hero-shadow)">
        <rect x="186" y="186" width="160" height="86" rx="20" fill="#ffffff" />
      </g>
      <circle cx="214" cy="214" r="15" fill="#e8892b" />
      <path
        d="M207 210h3l4-3.5v15l-4-3.5h-3zm11 0a5 5 0 0 1 0 8"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="238" y="206" width="88" height="7" rx="3.5" fill="#1e2a5a" opacity="0.75" />
      <rect x="238" y="219" width="62" height="7" rx="3.5" fill="#1e2a5a" opacity="0.35" />
      {["अ", "A", "ع", "த"].map((letter, i) => (
        <g key={letter}>
          <rect x={200 + i * 34} y="240" width="28" height="22" rx="11" fill={i === 0 ? "#1e2a5a" : "#eef1f8"} />
          <text x={214 + i * 34} y="255.5" textAnchor="middle" fontSize="12" fontWeight="700" fill={i === 0 ? "#fff" : "#1e2a5a"}>
            {letter}
          </text>
        </g>
      ))}
      <circle cx="104" cy="82" r="26" fill="#e8892b" />
      <path d="M93 77h5l3-4h6l3 4h5v14H93zm11 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 120l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM318 150l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffffff" opacity="0.75" />
    </svg>
  );
}
