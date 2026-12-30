/** The home page's tool icons (plan 119): square SVGs that fill their box, drawn in the app's gold on its dark panel. */

const TEETH = [0, 45, 90, 135, 180, 225, 270, 315]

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
