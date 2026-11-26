// Pagey, the guide's helper: a friendly notebook page with arms, legs and shoes, waving with one hand and holding a
// pencil in the other. Decorative; the guide text carries the meaning.
const INK = "#1e2a5a";

export function Helper({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 260" className={`helper-bob ${className}`} aria-hidden fill="none">
      <ellipse cx="120" cy="248" rx="64" ry="8" fill={INK} opacity=".12" />
      {/* Legs and shoes */}
      <path d="M98 200 v30 M142 200 v30" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M80 238 a18 10 0 0 1 22 -10 h2 v12 h-20 a4 4 0 0 1 -4 -2z" fill={INK} />
      <path d="M160 238 a18 10 0 0 0 -22 -10 h-2 v12 h20 a4 4 0 0 0 4 -2z" fill={INK} />
      {/* Waving arm and hand */}
      <path d="M60 116 q-20 -6 -26 -30" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <circle cx="33" cy="80" r="12" fill="#ffffff" stroke={INK} strokeWidth="5" />
      {/* Page with a dog-ear and a bookmark */}
      <path
        d="M62 30 h92 l30 30 v130 a14 14 0 0 1 -14 14 h-108 a14 14 0 0 1 -14 -14 v-146 a14 14 0 0 1 14 -14z"
        fill="#ffffff"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M154 30 v22 a8 8 0 0 0 8 8 h22" fill="#e9eef9" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M80 30 v44 l10 -8 l10 8 v-44" fill="#e8892b" />
      <line x1="66" x2="172" y1="152" y2="152" stroke="#c9d6f0" strokeWidth="4" />
      <line x1="66" x2="172" y1="174" y2="174" stroke="#c9d6f0" strokeWidth="4" />
      {/* Face */}
      <g className="helper-blink">
        <circle cx="100" cy="112" r="11" fill={INK} />
        <circle cx="144" cy="112" r="11" fill={INK} />
      </g>
      <circle cx="103" cy="108" r="3.5" fill="#fff" />
      <circle cx="147" cy="108" r="3.5" fill="#fff" />
      <ellipse cx="86" cy="130" rx="9" ry="6" fill="#f4a7a7" opacity=".7" />
      <ellipse cx="158" cy="130" rx="9" ry="6" fill="#f4a7a7" opacity=".7" />
      <path d="M110 130 q12 12 24 0" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      {/* Arm holding a pencil: the pencil is drawn first, then the hand closes over it */}
      <path d="M184 132 q14 4 20 12" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <g transform="rotate(30 208 146)">
        <rect x="201" y="104" width="14" height="58" rx="3" fill="#f4c542" stroke={INK} strokeWidth="4" />
        <rect x="201" y="98" width="14" height="8" rx="2" fill="#f08a8a" stroke={INK} strokeWidth="4" />
        <path d="M201 162 l7 14 l7 -14z" fill="#f7d9a8" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <path d="M205.5 171 l2.5 5 l2.5 -5z" fill={INK} />
      </g>
      <circle cx="208" cy="146" r="12" fill="#ffffff" stroke={INK} strokeWidth="5" />
    </svg>
  );
}
