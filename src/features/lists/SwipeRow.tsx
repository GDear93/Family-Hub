import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

const THRESHOLD = 96

/**
 * A list row you can swipe left to delete (touch or mouse). Vertical drags scroll as normal;
 * a short swipe springs back. The red strip underneath shows what will happen.
 */
export function SwipeRow({ children, onDelete, label }: { children: ReactNode; onDelete: () => void; label: string }) {
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null)

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, horizontal: null }
  }
  function move(e: PointerEvent) {
    const s = start.current
    if (!s) return
    const x = e.clientX - s.x
    const y = e.clientY - s.y
    if (s.horizontal === null && (Math.abs(x) > 8 || Math.abs(y) > 8)) {
      s.horizontal = Math.abs(x) > Math.abs(y)
      if (s.horizontal) {
        setDragging(true)
        ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      }
    }
    if (s.horizontal) setDx(Math.min(0, x))
  }
  function up() {
    const s = start.current
    start.current = null
    setDragging(false)
    if (!s?.horizontal) return
    if (dx <= -THRESHOLD) {
      setLeaving(true)
      setTimeout(onDelete, 150)
    } else setDx(0)
  }

  return (
    <li className="relative overflow-hidden" data-testid={`row-${label}`}>
      <div aria-hidden className={`absolute inset-0 flex items-center justify-end bg-red-600 pr-5 font-medium text-white ${dx < 0 || leaving ? '' : 'invisible'}`}>
        Delete
      </div>
      <div
        className="relative flex touch-pan-y items-center gap-1 bg-surface px-2 py-1 night:bg-slate-900"
        style={{ transform: `translateX(${leaving ? '-100%' : `${dx}px`})`, transition: dragging ? 'none' : 'transform 150ms ease-out' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null
          setDragging(false)
          setDx(0)
        }}
      >
        {children}
      </div>
    </li>
  )
}

/** "Deleted Milk · Undo", shown for a few seconds after a delete. */
export function UndoBar({ text, onUndo, onDismiss }: { text: string; onUndo: () => void; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss)
  useEffect(() => {
    dismiss.current = onDismiss
  })
  useEffect(() => {
    const t = setTimeout(() => dismiss.current(), 6000)
    return () => clearTimeout(t)
  }, [])
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-card bg-slate-900 px-5 py-3 text-white shadow-lg md:bottom-8">
      <span className="truncate">Deleted “{text}”</span>
      <button type="button" onClick={onUndo} className="min-h-11 shrink-0 px-2 font-semibold text-sky-300">
        Undo
      </button>
    </div>
  )
}
