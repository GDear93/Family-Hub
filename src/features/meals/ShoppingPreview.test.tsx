import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ShoppingPreview } from './ShoppingPreview'

const calls = vi.hoisted(() => [] as { method: string; args: unknown[] }[])
vi.mock('../../lib/supabase', () => {
  const from = () => {
    const b: Record<string, unknown> = {}
    for (const m of ['insert', 'update', 'eq']) b[m] = (...args: unknown[]) => (calls.push({ method: m, args }), b)
    b.then = (resolve: (v: unknown) => void) => resolve({ error: null })
    return b
  }
  return { supabase: { from }, friendlyError: String }
})

describe('ShoppingPreview', () => {
  it('adds new items and updates the amount of ones already listed', async () => {
    const onDone = vi.fn()
    render(
      <ShoppingPreview
        householdId="h1"
        shoppingListId="l1"
        suggestions={[
          { text: '400g chicken breast', alreadyListed: false, mergeInto: { id: 'i9', text: '200g chicken breast' } },
          { text: '1 lemon', alreadyListed: false },
        ]}
        onDone={onDone}
      />,
    )
    expect(screen.getByText('(adds to the 200g chicken breast on the list)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 items to Shopping' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(2))
    expect(calls).toContainEqual({ method: 'insert', args: [[{ household_id: 'h1', list_id: 'l1', text: '1 lemon' }]] })
    expect(calls).toContainEqual({ method: 'update', args: [{ text: '400g chicken breast' }] })
    expect(calls).toContainEqual({ method: 'eq', args: ['id', 'i9'] })
  })
})
