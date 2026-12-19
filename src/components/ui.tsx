import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { SECTION_BG, SECTION_ICONS, type Section } from './icons'

type Variant = 'primary' | 'secondary' | 'danger'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none night:disabled:bg-slate-700',
  secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300 disabled:text-slate-400 night:bg-slate-800 night:text-slate-100 night:hover:bg-slate-700',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100 night:bg-red-950/50 night:text-red-300',
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  )
}

export function TextField({ label, hint, id, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; id: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 night:text-slate-300">
        {label}
      </label>
      <input
        id={id}
        className="mt-1 block min-h-11 w-full rounded-control border border-slate-200 bg-surface px-3 text-base text-slate-900 outline-none transition-shadow placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 night:border-slate-700 night:bg-slate-900 night:text-slate-100"
        {...props}
      />
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
    </div>
  )
}

export function Card({ title, children, className = '', section, action }: { title?: string; children: ReactNode; className?: string; section?: Section; action?: ReactNode }) {
  const Icon = section ? SECTION_ICONS[section] : null
  return (
    <section className={`rounded-card bg-surface p-5 shadow-card ring-1 ring-slate-200/70 night:bg-slate-900 night:ring-slate-800 ${className}`}>
      {title && (
        <div className="flex items-center gap-2.5">
          {Icon && section && (
            <span className={`flex h-8 w-8 items-center justify-center rounded-control ${SECTION_BG[section]} text-white`} aria-hidden="true">
              <Icon className="h-4.5 w-4.5" strokeWidth={2.4} />
            </span>
          )}
          <h2 className="mr-auto text-lg font-bold">{title}</h2>
          {action}
        </div>
      )}
      <div className={title ? 'mt-3' : ''}>{children}</div>
    </section>
  )
}

/** Page title with its section icon. Extra controls go on the right. */
export function PageHeader({ title, section, subtitle, children }: { title: string; section: Section; subtitle?: ReactNode; children?: ReactNode }) {
  const Icon = SECTION_ICONS[section]
  return (
    <header className="flex flex-wrap items-center gap-3">
      <span className={`flex h-11 w-11 items-center justify-center rounded-control ${SECTION_BG[section]} text-white shadow-sm`} aria-hidden="true">
        <Icon className="h-6 w-6" strokeWidth={2.2} />
      </span>
      <div className="mr-auto min-w-0">
        <h1 className="text-3xl font-bold leading-tight">{title}</h1>
        {subtitle && <p className="text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </header>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="text-sm text-red-700 night:text-red-400">
      {children}
    </p>
  )
}

export function FullScreenMessage({ children }: { children: ReactNode }) {
  return <div className="flex h-full items-center justify-center p-6 text-lg text-slate-500">{children}</div>
}

/** Large round tick button (at least 44px) for lists and chores. */
export function TickButton({ checked, onToggle, label, colour }: { checked: boolean; onToggle: () => void; label: string; colour?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors ${checked ? 'border-transparent text-white' : 'border-slate-300 night:border-slate-600'}`}
        style={checked ? { backgroundColor: colour ?? '#16a34a' } : undefined}
      >
        {checked && (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 4 4 10-10" />
          </svg>
        )}
      </span>
    </button>
  )
}

export function MemberDot({ colour, size = 'h-3 w-3' }: { colour: string; size?: string }) {
  return <span className={`inline-block shrink-0 rounded-full ${size}`} style={{ backgroundColor: colour }} aria-hidden="true" />
}

export function SignInNeeded({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-3xl p-6 md:p-10">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-500">Connect the app to Supabase and sign in to use this.</p>
    </div>
  )
}
