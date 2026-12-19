import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WeatherCard } from './WeatherCard'

const base = { id: 'h1', name: 'Home', timezone: 'Europe/London' }

describe('WeatherCard', () => {
  afterEach(() => vi.restoreAllMocks())

  it('asks for a town when none is set', () => {
    render(<MemoryRouter><WeatherCard household={base} /></MemoryRouter>)
    expect(screen.getByText(/Set your town/)).toBeInTheDocument()
  })

  it('shows current weather and the outlook', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      current: { temperature_2m: 6.6, weather_code: 61, is_day: 1 },
      daily: { time: ['2026-12-19', '2026-12-20', '2026-12-21'], weather_code: [61, 3, 0], temperature_2m_max: [8, 9, 7], temperature_2m_min: [2, 3, 1], precipitation_probability_max: [80, 10, 0] },
    })))
    render(<MemoryRouter><WeatherCard household={{ ...base, location_name: 'Leeds', latitude: 53.8, longitude: -1.55 }} /></MemoryRouter>)
    expect(await screen.findByText('7°C')).toBeInTheDocument()
    expect(screen.getByText('Rain · Leeds')).toBeInTheDocument()
    expect(screen.getByText('80% rain')).toBeInTheDocument()
    expect(screen.getByText('Tomorrow')).toBeInTheDocument()
  })
})
