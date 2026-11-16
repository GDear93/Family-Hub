import type { ReactNode } from 'react'

export function Placeholder({ title, phase, children }: { title: string; phase: number; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl p-6 md:p-10">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-500">Coming in phase {phase}.</p>
      {children}
    </div>
  )
}
