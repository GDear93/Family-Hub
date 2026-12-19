import { afterEach, describe, expect, it, vi } from 'vitest'
import { describeWeather, parseForecast, searchPlaces } from './weather'

describe('describeWeather', () => {
  it.each([
    [0, true, 'Clear', '☀️'],
    [0, false, 'Clear', '🌙'],
    [3, true, 'Cloudy', '☁️'],
    [61, true, 'Rain', '🌧️'],
    [65, true, 'Heavy rain', '🌧️'],
    [80, true, 'Rain', '🌧️'],
    [73, true, 'Snow', '🌨️'],
    [95, true, 'Thunderstorms', '⛈️'],
  ])('code %i', (code, day, label, icon) => {
    expect(describeWeather(code, day)).toEqual({ label, icon })
  })
})

describe('parseForecast', () => {
  it('rounds temperatures and lines up the days', () => {
    const w = parseForecast({
      current: { temperature_2m: 6.6, weather_code: 3, is_day: 1 },
      daily: { time: ['2026-12-19', '2026-12-20'], weather_code: [3, 61], temperature_2m_max: [8.4, 9.6], temperature_2m_min: [2.2, 4.5], precipitation_probability_max: [10, 80] },
    })
    expect(w).toEqual({ temperature: 7, code: 3, isDay: true, days: [{ date: '2026-12-19', code: 3, max: 8, min: 2, rainChance: 10 }, { date: '2026-12-20', code: 61, max: 10, min: 5, rainChance: 80 }] })
  })
})

describe('searchPlaces', () => {
  afterEach(() => vi.restoreAllMocks())
  it('labels places with region and country', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ results: [{ name: 'Leeds', admin1: 'England', country: 'United Kingdom', latitude: 53.8, longitude: -1.55 }] })))
    expect(await searchPlaces('Leeds')).toEqual([{ name: 'Leeds', label: 'Leeds, England, United Kingdom', latitude: 53.8, longitude: -1.55 }])
  })
})
