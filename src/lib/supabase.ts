import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { APP_NAME } from './brand'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Publishable key (sb_publishable_…). The legacy anon key name still works as a fallback.
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

/**
 * Browser Supabase client, or null when the build has no Supabase settings
 * (local runs without .env.local, and CI). The app then shows an offline preview.
 * Only the public key belongs here: row-level security does the protecting.
 */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null

/** Turns a Supabase/Postgres error into a sentence for the UI. */
export function friendlyError(error: unknown): string {
  const message = typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error)
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.'
  if (/already registered|already exists/i.test(message)) return 'That email already has an account. Sign in instead.'
  if (/signups not allowed|signup.*disabled/i.test(message)) return `Sign-up is closed at the moment. Ask whoever runs your ${APP_NAME}.`
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Wait a few minutes and try again.'
  if (/expired|invalid.*(otp|token)/i.test(message)) return 'That link has expired. Request a new one.'
  if (/network|fetch/i.test(message)) return 'No connection. Check your internet and try again.'
  return message
}
