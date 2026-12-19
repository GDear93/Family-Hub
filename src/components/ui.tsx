import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-800 text-white hover:bg-brand-600 disabled:bg-slate-400',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 night:border-slate-700 night:bg-slate-900 night:text-slate-100',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 night:bg-slate-900',
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-base font-medium transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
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
        className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30 night:border-slate-700 night:bg-slate-900 night:text-slate-100"
        {...props}
      />
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
    </div>
  )
}

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 night:bg-slate-900 night:ring-slate-800 ${className}`}>
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      <div className={title ? 'mt-3' : ''}>{children}</div>
    </section>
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
