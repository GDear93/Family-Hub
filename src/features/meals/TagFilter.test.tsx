import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { TagFilter } from './TagFilter'

const MANY = ['Gousto', 'Spicy', 'Rice', 'Under 30 min', 'Chicken', 'Curry', 'Basa', 'Fish', 'Under 15 min', 'Burger']

function Harness({ tags }: { tags: string[] }) {
  const [selected, setSelected] = useState<string[]>([])
  return (
    <>
      <TagFilter tags={tags} selected={selected} onChange={setSelected} />
      <output data-testid="selected">{selected.join(',')}</output>
    </>
  )
}

describe('TagFilter', () => {
  it('shows key tags as buttons in a fixed order and the rest in a drop-down', () => {
    render(<Harness tags={MANY} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Under 15 min', 'Under 30 min', 'Chicken', 'Fish', 'Rice'])
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['More tags…', 'Basa', 'Burger', 'Curry', 'Gousto', 'Spicy'])
  })

  it('adds a tag from the drop-down as a removable chip, combined with key tags', () => {
    render(<Harness tags={MANY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Chicken' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'More tags' }), { target: { value: 'Curry' } })
    expect(screen.getByTestId('selected')).toHaveTextContent('Chicken,Curry')
    expect(screen.queryByRole('option', { name: 'Curry' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Curry filter' }))
    expect(screen.getByTestId('selected')).toHaveTextContent(/^Chicken$/)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByTestId('selected')).toBeEmptyDOMElement()
  })

  it('shows every tag as a button when there are only a few', () => {
    render(<Harness tags={['Batch cook', 'Veggie']} />)
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
