/**
 * What the home page offers beyond Sagas (plan 119): **tools**, which need no Saga (an account in no Saga may still
 * have some). Each is a card with a square icon, and says who gets it (`available`: System administration is the
 * system admins'). A new tool is one entry in `TOOLS` (and its route in `App.tsx`).
 */
import type { ReactNode } from 'react'
import type { Me } from '../../api/types'
import { SpellbookIcon, SystemAdminIcon } from './icons'

export interface HomeTool {
  key: string
  name: string
  /** One line under the name: what it's for. */
  description: string
  /** A square picture (an SVG filling its box). */
  icon: ReactNode
  to: string
  /** Who gets it (none: every account). */
  available?: (me: Me) => boolean
  /** A small tag on the card (the admin's rank). */
  badge?: (me: Me) => string | null
}

export const TOOLS: HomeTool[] = [
  {
    key: 'spellbook', name: 'Spellbook', to: '/tools/spellbook', icon: <SpellbookIcon />,
    description: "Your characters' spellbooks: the spells they know and prepare, their slots, and each spell's sigil.",
  },
  {
    key: 'system', name: 'System administration', to: '/system', icon: <SystemAdminIcon />,
    description: 'Sagas, accounts, upload limits and storage of this server.',
    available: (me) => Boolean(me.system_admin),
    badge: (me) => (me.system_admin?.is_root ? 'Root' : 'Admin'),
  },
]

/** Pure: the tools this account gets. */
export const toolsFor = (me: Me, tools: HomeTool[] = TOOLS) => tools.filter((t) => !t.available || t.available(me))
