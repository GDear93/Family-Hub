import { supabase } from './supabase'

let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Asks the server to sync with Google Calendar soon after an edit (debounced), so changes reach
 * iPhones without waiting for the 2-minute schedule. Does nothing if Google isn't connected.
 */
export function nudgeGoogleSync(householdId: string) {
  if (!supabase) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void supabase?.functions.invoke('google-calendar', { body: { action: 'sync', householdId } }).catch(() => undefined)
  }, 1500)
}

export interface GoogleStatus {
  status: 'choose_calendar' | 'connected' | 'needs_reconnect' | 'error'
  calendar_name: string | null
  google_email: string | null
  last_synced_at: string | null
  last_error: string | null
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Not connected.')
  const { data, error } = await supabase.functions.invoke('google-calendar', { body })
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(detail?.error ?? 'Couldn’t reach the calendar service. Try again in a minute.')
  }
  return data as T
}

export async function googleStatus(householdId: string): Promise<GoogleStatus | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('google_calendar_status', { p_household: householdId })
  if (error) throw new Error(error.message)
  return ((data as GoogleStatus[]) ?? [])[0] ?? null
}

export const startGoogleConnect = (householdId: string) => call<{ url: string }>({ action: 'start', householdId })
export const listGoogleCalendars = (householdId: string) => call<{ calendars: { id: string; name: string; primary: boolean }[] }>({ action: 'calendars', householdId })
export const chooseGoogleCalendar = (householdId: string, calendarId: string) => call<{ ok: boolean; message?: string }>({ action: 'choose', householdId, calendarId })
export const syncGoogleNow = (householdId: string) => call<{ ok: boolean; message?: string }>({ action: 'sync', householdId })

export async function disconnectGoogle(householdId: string) {
  if (!supabase) return
  const { error } = await supabase.rpc('disconnect_google_calendar', { p_household: householdId })
  if (error) throw new Error(error.message)
}
