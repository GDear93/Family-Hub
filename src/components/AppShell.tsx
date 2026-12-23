import { NavLink, Outlet } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useNightMode } from '../hooks/useNightMode'
import { useAuth } from '../auth/context'
import { SECTION_BG, SECTION_ICONS, type Section } from './icons'
import { APP_NAME } from '../lib/brand'

type Tab = { to: string; label: string; section: Section }

const TABS: Tab[] = [
  { to: '/', label: 'Today', section: 'today' },
  { to: '/calendar', label: 'Calendar', section: 'calendar' },
  { to: '/lists', label: 'Lists', section: 'lists' },
  { to: '/chores', label: 'Chores', section: 'chores' },
  { to: '/meals', label: 'Meals', section: 'meals' },
  { to: '/family', label: 'Family', section: 'family' },
]

function RailLink({ tab }: { tab: Tab }) {
  const Icon = SECTION_ICONS[tab.section]
  return (
    <NavLink
      to={tab.to}
      end={tab.to === '/'}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-control px-3 py-2.5 text-base font-semibold transition-colors ${isActive ? 'bg-slate-100 text-slate-900 night:bg-slate-800 night:text-slate-50' : 'text-slate-600 hover:bg-slate-100/70 night:text-slate-400 night:hover:bg-slate-800/60'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors ${isActive ? `${SECTION_BG[tab.section]} text-white` : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 night:bg-slate-800 night:text-slate-400'}`}>
            <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </span>
          {tab.label}
        </>
      )}
    </NavLink>
  )
}

function BarLink({ tab }: { tab: Tab }) {
  const Icon = SECTION_ICONS[tab.section]
  return (
    <NavLink to={tab.to} end={tab.to === '/'} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold">
      {({ isActive }) => (
        <>
          <span className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${isActive ? `${SECTION_BG[tab.section]} text-white` : 'text-slate-500 night:text-slate-400'}`}>
            <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span className={isActive ? 'text-slate-900 night:text-slate-50' : 'text-slate-500 night:text-slate-400'}>{tab.label}</span>
        </>
      )}
    </NavLink>
  )
}

export function AppShell() {
  const now = useNow(60_000)
  useNightMode(now)
  const { configured } = useAuth()

  return (
    <div className="flex h-full flex-col md:flex-row">
      {/* iPad / desktop: side rail */}
      <nav aria-label="Main" className="safe-top hidden w-60 shrink-0 flex-col gap-1 border-r border-slate-200/80 bg-surface p-4 md:flex night:border-slate-800 night:bg-slate-900">
        <div className="mb-5 flex items-center gap-2.5 px-2 pt-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-control bg-brand-600 text-lg font-bold text-white" aria-hidden="true">
            F
          </span>
          <span className="font-display text-xl font-bold text-slate-900 night:text-slate-50">{APP_NAME}</span>
        </div>
        {TABS.map((t) => (
          <RailLink key={t.to} tab={t} />
        ))}
      </nav>

      <main className="safe-top min-h-0 flex-1 overflow-y-auto">
        {!configured && (
          <p className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 shadow md:bottom-4" role="status">
            Preview mode: not connected to Supabase, so nothing is saved.
          </p>
        )}
        <Outlet />
      </main>

      {/* iPhone: bottom tab bar */}
      <nav aria-label="Tabs" className="safe-bottom grid grid-cols-6 border-t border-slate-200/80 bg-surface/95 backdrop-blur md:hidden night:border-slate-800 night:bg-slate-900/95">
        {TABS.map((t) => (
          <BarLink key={t.to} tab={t} />
        ))}
      </nav>
    </div>
  )
}
