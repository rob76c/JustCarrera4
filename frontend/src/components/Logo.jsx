// The "C" emblem: chrome/liquid-platinum C with a neon pink→amber inner glow.
export function Emblem({ size = 48 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="JustCarrera emblem">
      <defs>
        <linearGradient id="chrome" x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor="#F5F6F8" />
          <stop offset="45%" stopColor="#9AA0AC" />
          <stop offset="55%" stopColor="#5C616B" />
          <stop offset="100%" stopColor="#E8EAEE" />
        </linearGradient>
        <linearGradient id="neonSweep" x1="0" y1="64" x2="64" y2="0">
          <stop offset="0%" stopColor="#FF2E9A">
            <animate attributeName="stop-color" values="#FF2E9A;#FFB454;#FF2E9A" dur="4s" repeatCount="indefinite" />
          </stop>
          <stop offset="100%" stopColor="#FFB454">
            <animate attributeName="stop-color" values="#FFB454;#FF2E9A;#FFB454" dur="4s" repeatCount="indefinite" />
          </stop>
        </linearGradient>
      </defs>
      {/* outer chrome C */}
      <path
        d="M52 18a24 24 0 1 0 0 28"
        stroke="url(#chrome)"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* inner neon curve */}
      <path
        d="M48.5 21.5a19 19 0 1 0 0 21"
        stroke="url(#neonSweep)"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  );
}

export default function Logo({ size = 40, wordmark = true }) {
  return (
    <span className="inline-flex items-center gap-3">
      <Emblem size={size} />
      {wordmark && (
        <span className="font-display italic font-black tracking-tight text-white" style={{ fontSize: size * 0.55 }}>
          Just<span className="bg-gradient-to-r from-neon-pink to-neon-amber bg-clip-text text-transparent">Carrera</span>
        </span>
      )}
    </span>
  );
}
