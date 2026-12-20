export type MemberRole = 'adult' | 'child'

export interface Household {
  id: string
  name: string
  timezone: string
  location_name?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface Member {
  id: string
  household_id: string
  user_id: string | null
  display_name: string
  colour: string
  role: MemberRole
}

/** Colours offered when adding a family member (readable on light and dark backgrounds). */
export const MEMBER_COLOURS = ['#2563eb', '#db2777', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626'] as const

/** Shows a 10-character invite code as two groups of five for reading aloud. */
export function formatInviteCode(code: string): string {
  return code.length === 10 ? `${code.slice(0, 5)} ${code.slice(5)}` : code
}

export interface List {
  id: string
  name: string
  kind: 'shopping' | 'todo'
  sort: number
}

export interface ListItem {
  id: string
  list_id: string
  text: string
  done: boolean
  done_at: string | null
  assignee_id: string | null
  created_at: string
}

export interface Chore {
  id: string
  title: string
  rrule: string
  start_date: string
  assignee_ids: string[]
}

export interface ChoreCompletion {
  id: string
  chore_id: string
  due_date: string
  completed_by: string | null
}

export interface CalendarEvent {
  id: string
  title: string
  notes: string | null
  location: string | null
  all_day: boolean
  starts_at: string
  ends_at: string
  rrule: string | null
  exdates: string[]
  member_ids: string[]
  countdown?: boolean
  reminder_minutes?: number | null
  /** Repeats in a way only Google Calendar can edit. */
  read_only?: boolean
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner'

export interface RecipeIngredient {
  id: string
  sort: number
  quantity: number | null
  unit: string | null
  name: string
}

export interface Recipe {
  id: string
  title: string
  servings: number
  method: string | null
  notes: string | null
  source_url: string | null
  tags: string[]
  ingredients: RecipeIngredient[]
}

export interface PlannedMeal {
  id: string
  date: string
  slot: MealSlot
  recipe_id: string | null
  note: string | null
}
