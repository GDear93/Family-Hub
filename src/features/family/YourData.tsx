import { useState } from 'react'
import { Button, ErrorText, TextField } from '../../components/ui'
import { exportHousehold, saveExport } from '../../lib/exportData'
import { friendlyError, supabase } from '../../lib/supabase'
import type { Household } from '../../lib/types'

/** Download everything, delete the household, or delete your own account (UK GDPR rights). */
export function YourData({ household, isAdult, onHouseholdDeleted, onAccountDeleted }: { household: Household; isAdult: boolean; onHouseholdDeleted: () => Promise<void>; onAccountDeleted: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<'household' | 'account' | null>(null)
  const [confirmText, setConfirmText] = useState('')

  async function download() {
    setError(null)
    setBusy('export')
    try {
      const data = await exportHousehold(household.id)
      const day = data.exported_at.slice(0, 10)
      await saveExport(data, `family-hub-${day}.json`)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(null)
    }
  }

  async function deleteHousehold() {
    if (!supabase) return
    setError(null)
    setBusy('household')
    const { error } = await supabase.rpc('delete_household', { p_household: household.id, p_confirm_name: confirmText })
    setBusy(null)
    if (error) setError(friendlyError(error))
    else await onHouseholdDeleted()
  }

  async function deleteAccount() {
    if (!supabase) return
    setError(null)
    setBusy('account')
    const { error } = await supabase.rpc('delete_my_account')
    setBusy(null)
    if (error) setError(friendlyError(error))
    else await onAccountDeleted()
  }

  const start = (what: 'household' | 'account') => {
    setDeleting(what)
    setConfirmText('')
    setError(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-slate-600 night:text-slate-400">A copy of everything your household has added: members, calendar, lists, chores and meals.</p>
        <Button variant="secondary" className="mt-2" onClick={() => void download()} disabled={busy !== null}>
          {busy === 'export' ? 'Preparing…' : 'Download our data'}
        </Button>
      </div>

      {deleting === null && (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 night:border-slate-800">
          {isAdult && (
            <Button variant="danger" onClick={() => start('household')}>
              Delete household…
            </Button>
          )}
          <Button variant="danger" onClick={() => start('account')}>
            Delete my account…
          </Button>
        </div>
      )}

      {deleting === 'household' && (
        <div className="space-y-3 rounded-control border border-red-200 p-4 night:border-red-900" role="group" aria-label="Delete household">
          <p className="font-semibold text-red-800 night:text-red-300">This permanently deletes {household.name} for everyone in it: members, calendar, lists, chores, recipes and meal plans. It can't be undone.</p>
          <p className="text-sm text-slate-600 night:text-slate-400">Events in your Google Calendar stay there. Logins stay too, so people can start a new household or delete their accounts afterwards.</p>
          <TextField id="confirm-household" label={`Type “${household.name}” to confirm`} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void deleteHousehold()} disabled={busy !== null || confirmText.trim() !== household.name}>
              {busy === 'household' ? 'Deleting…' : 'Delete household for good'}
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {deleting === 'account' && (
        <div className="space-y-3 rounded-control border border-red-200 p-4 night:border-red-900" role="group" aria-label="Delete my account">
          <p className="font-semibold text-red-800 night:text-red-300">This deletes your login and removes you from {household.name}. It can't be undone.</p>
          <p className="text-sm text-slate-600 night:text-slate-400">If you're the only adult with an account, delete the household first or invite another adult. To also remove Google Calendar access, visit your Google Account's third-party connections.</p>
          <TextField id="confirm-account" label="Type DELETE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void deleteAccount()} disabled={busy !== null || confirmText.trim() !== 'DELETE'}>
              {busy === 'account' ? 'Deleting…' : 'Delete my account for good'}
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <ErrorText>{error}</ErrorText>
    </div>
  )
}
