// Section icons and colours, shared by the navigation, page headers and Today cards.
import { CalendarDays, ChefHat, House, ListChecks, Sparkles, Users, type LucideIcon } from 'lucide-react'

export type Section = 'today' | 'calendar' | 'lists' | 'chores' | 'meals' | 'family'

export const SECTION_ICONS: Record<Section, LucideIcon> = {
  today: House,
  calendar: CalendarDays,
  lists: ListChecks,
  chores: Sparkles,
  meals: ChefHat,
  family: Users,
}

/** Tailwind text/background classes for each section's colour (written out so Tailwind sees them). */
export const SECTION_TEXT: Record<Section, string> = {
  today: 'text-sec-today',
  calendar: 'text-sec-calendar',
  lists: 'text-sec-lists',
  chores: 'text-sec-chores',
  meals: 'text-sec-meals',
  family: 'text-sec-family',
}

export const SECTION_BG: Record<Section, string> = {
  today: 'bg-sec-today',
  calendar: 'bg-sec-calendar',
  lists: 'bg-sec-lists',
  chores: 'bg-sec-chores',
  meals: 'bg-sec-meals',
  family: 'bg-sec-family',
}
