import { NavLink, Outlet } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useNightMode } from '../hooks/useNightMode'
import { useAuth } from '../auth/context'

type Tab = { to: string; label: string; icon: string }

// Simple stroke icons (24x24 paths) to avoid an icon dependency for now.
const TABS: Tab[] = [
  { to: '/', label: 'Today', icon: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/calendar', label: 'Calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { to: '/lists', label: 'Lists', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { to: '/chores', label: 'Chores', icon: 'm5 12 4 4 10-10' },
  { to: '/meals', label: 'Meals', icon: 'M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10' },
  { to: '/family', label: 'Family', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a5 5 0 0 0-5-5' },
]

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const linkBase = 'flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium transition-colors'
const linkClass = ({ isActive }: { isActive: boolean }) =>
  `${linkBase} ${isActive ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-slate-200 night:text-slate-300 night:hover:bg-slate-800'}`

export function AppShell() {
  const now = useNow(60_000)
  useNightMode(now)
  const { configured } = useAuth()

  return (
    <div className="flex h-full flex-col md:flex-row">
      {/* iPad / desktop: side rail */}
      <nav aria-label="Main" className="safe-top hidden w-56 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-3 md:flex night:border-slate-800 night:bg-slate-900">
        <div className="mb-4 px-3 pt-2 text-lg font-semibold text-brand-800 night:text-slate-100">Family Hub</div>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={linkClass}>
            <Icon d={t.icon} />
            {t.label}
          </NavLink>
        ))}
      </nav>

      <main className="safe-top min-h-0 flex-1 overflow-y-auto">
        {!configured && (
          <p className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900" role="status">
            Preview mode: not connected to Supabase, so nothing is saved.
          </p>
        )}
        <Outlet />
      </main>

      {/* iPhone: bottom tab bar */}
      <nav aria-label="Tabs" className="safe-bottom grid grid-cols-6 border-t border-slate-200 bg-white md:hidden night:border-slate-800 night:bg-slate-900">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === '/'}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? 'text-brand-800 night:text-white' : 'text-slate-500'}`
            }
          >
            <Icon d={t.icon} />
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
