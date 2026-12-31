/** The home page's tool icons (plan 119): square SVGs that fill their box, drawn in the app's gold on its dark panel. */

const TEETH = [0, 45, 90, 135, 180, 225, 270, 315]

/** Spellbook: an open book under a sigil (a ring and its star). */
export function SpellbookIcon() {
  return (
    <svg viewBox="0 0 96 96" role="img" aria-label="Spellbook">
      <defs>
        <radialGradient id="spell-icon-bg" cx="50%" cy="34%" r="78%">
          <stop offset="0" stopColor="#2c3a63" />
          <stop offset="1" stopColor="#12131f" />
        </radialGradient>
        <linearGradient id="spell-icon-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0cd84" />
          <stop offset="1" stopColor="#b78632" />
        </linearGradient>
        <radialGradient id="spell-icon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#8fd0ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#8fd0ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="96" height="96" rx="14" fill="url(#spell-icon-bg)" />
      <circle cx="48" cy="34" r="30" fill="url(#spell-icon-glow)" />
      <g fill="none" stroke="#bfe4ff" strokeWidth="2" strokeLinejoin="round">
        <circle cx="48" cy="34" r="19" />
        <circle cx="48" cy="34" r="14.5" strokeWidth="1" opacity="0.7" />
        <path d="M48 17 52.6 29.4 65 34 52.6 38.6 48 51 43.4 38.6 31 34 43.4 29.4z" fill="#bfe4ff" fillOpacity="0.28" />
      </g>
      <circle cx="48" cy="34" r="3" fill="#ffffff" />
      <g fill="url(#spell-icon-gold)">
        <path d="M14 62c11-5 23-5 32 1v20c-9-6-21-6-32-1z" />
        <path d="M82 62c-11-5-23-5-32 1v20c9-6 21-6 32-1z" />
      </g>
      <g stroke="#6b4a17" strokeWidth="1.4" strokeLinecap="round" opacity="0.75">
        <path d="M20 67c7-2 14-2 20 1M20 73c7-2 14-2 20 1M56 68c6-3 13-3 20-1M56 74c6-3 13-3 20-1" fill="none" />
      </g>
    </svg>
  )
}

/** System administration: a keep inside a cog (the server's machinery around the Sagas' home). */
export function SystemAdminIcon() {
  return (
    <svg viewBox="0 0 96 96" role="img" aria-label="System administration">
      <defs>
        <radialGradient id="sys-icon-bg" cx="50%" cy="38%" r="75%">
          <stop offset="0" stopColor="#3a2c45" />
          <stop offset="1" stopColor="#17131d" />
        </radialGradient>
        <linearGradient id="sys-icon-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0cd84" />
          <stop offset="1" stopColor="#b78632" />
        </linearGradient>
      </defs>
      <rect width="96" height="96" rx="14" fill="url(#sys-icon-bg)" />
      <g fill="url(#sys-icon-gold)">
        {TEETH.map((turn) => <rect key={turn} x="42" y="9" width="12" height="15" rx="2.5" transform={`rotate(${turn} 48 48)`} />)}
      </g>
      <circle cx="48" cy="48" r="29" fill="url(#sys-icon-gold)" />
      <circle cx="48" cy="48" r="22.5" fill="#1b1622" />
      {/* The keep: three merlons, a wall, a gate */}
      <path fill="url(#sys-icon-gold)" d="M35 36h6v5h4v-5h6v5h4v-5h6v11h-2v15H37V47h-2z" />
      <path fill="#1b1622" d="M44.5 62v-7a3.5 3.5 0 0 1 7 0v7z" />
    </svg>
  )
}
