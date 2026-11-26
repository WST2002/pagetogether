// Pagey, the tour helper: a friendly notebook page with a bookmark and a pencil. Decorative; the tour text carries the meaning.
export function Helper({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 230 230" className={`helper-bob ${className}`} aria-hidden fill="none">
      <ellipse cx="115" cy="214" rx="62" ry="8" fill="#1e2a5a" opacity=".12" />
      <path
        d="M58 30 h92 l30 30 v130 a14 14 0 0 1 -14 14 h-108 a14 14 0 0 1 -14 -14 v-146 a14 14 0 0 1 14 -14z"
        fill="#ffffff"
        stroke="#1e2a5a"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M150 30 v22 a8 8 0 0 0 8 8 h22" fill="#e9eef9" stroke="#1e2a5a" strokeWidth="5" strokeLinejoin="round" />
      <path d="M76 30 v44 l10 -8 l10 8 v-44" fill="#e8892b" />
      <line x1="62" x2="168" y1="150" y2="150" stroke="#c9d6f0" strokeWidth="4" />
      <line x1="62" x2="168" y1="172" y2="172" stroke="#c9d6f0" strokeWidth="4" />
      <g className="helper-blink">
        <circle cx="96" cy="112" r="11" fill="#1e2a5a" />
        <circle cx="140" cy="112" r="11" fill="#1e2a5a" />
      </g>
      <circle cx="99" cy="108" r="3.5" fill="#fff" />
      <circle cx="143" cy="108" r="3.5" fill="#fff" />
      <ellipse cx="82" cy="130" rx="9" ry="6" fill="#f4a7a7" opacity=".7" />
      <ellipse cx="154" cy="130" rx="9" ry="6" fill="#f4a7a7" opacity=".7" />
      <path d="M106 130 q12 12 24 0" stroke="#1e2a5a" strokeWidth="5" strokeLinecap="round" />
      <path d="M44 120 q-16 6 -14 24" stroke="#1e2a5a" strokeWidth="5" strokeLinecap="round" />
      <g transform="rotate(-35 196 128)">
        <rect x="186" y="96" width="14" height="58" rx="3" fill="#f4c542" stroke="#1e2a5a" strokeWidth="4" />
        <path d="M186 154 l7 14 l7 -14z" fill="#f7d9a8" stroke="#1e2a5a" strokeWidth="4" strokeLinejoin="round" />
        <rect x="186" y="90" width="14" height="8" rx="2" fill="#f08a8a" stroke="#1e2a5a" strokeWidth="4" />
      </g>
      <path d="M180 128 q14 -2 18 -14" stroke="#1e2a5a" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
