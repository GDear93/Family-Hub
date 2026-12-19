import type { CalendarEvent } from '../../lib/types'
import type { Occurrence as SharedOccurrence } from '../../../supabase/functions/_shared/expand.ts'

export { expandEvents, onDay, timeLabel } from '../../../supabase/functions/_shared/expand.ts'
export type Occurrence = SharedOccurrence<CalendarEvent>
