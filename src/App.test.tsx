import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App shell', () => {
  it('renders the Today screen in preview mode with all nav tabs', () => {
    render(<App />)
    expect(screen.getByTestId('clock')).toBeInTheDocument()
    for (const label of ['Today', 'Calendar', 'Lists', 'Chores', 'Meals', 'Family']) {
      expect(screen.getAllByRole('link', { name: label }).length).toBeGreaterThan(0)
    }
  })
})
