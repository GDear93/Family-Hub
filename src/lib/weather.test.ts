import { afterEach, describe, expect, it, vi } from 'vitest'
import { describeWeather, parseForecast, searchPlaces, spellings } from './weather'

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

describe('spellings', () => {
  it('tries Saint for St', () => {
    expect(spellings('St Neots')).toEqual(['St Neots', 'Saint Neots'])
    expect(spellings('st. ives')).toEqual(['st. ives', 'Saint ives', 'st ives'])
    expect(spellings('Leeds')).toEqual(['Leeds'])
  })
})

describe('searchPlaces retries', () => {
  afterEach(() => vi.restoreAllMocks())
  it('falls back to Saint and puts UK places first', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({})))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [
        { name: 'Saint Neots', admin1: 'Minnesota', country: 'United States', country_code: 'US', latitude: 1, longitude: 2 },
        { name: 'Saint Neots', admin1: 'England', country: 'United Kingdom', country_code: 'GB', latitude: 52.23, longitude: -0.27 },
      ] })))
    const r = await searchPlaces('St Neots')
    expect(String(spy.mock.calls[1][0])).toContain('name=Saint+Neots')
    expect(r[0].label).toBe('Saint Neots, England, United Kingdom')
  })
})

describe('weather API helpers', async () => {
  const { forecastUrl, geocodeUrl, cacheKey, validForecastInput, validQuery } = await import('../../supabase/functions/_shared/weatherApi.ts')

  it('uses the free API without a key and the customer API with one', () => {
    expect(forecastUrl(52.23, -0.27, 'Europe/London')).toMatch(/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=52\.2300&longitude=-0\.2700&.*timezone=Europe%2FLondon&forecast_days=3$/)
    expect(forecastUrl(52.23, -0.27, 'Europe/London', 'k1')).toMatch(/^https:\/\/customer-api\.open-meteo\.com\/.*&apikey=k1$/)
    expect(geocodeUrl('Saint Neots')).toBe('https://geocoding-api.open-meteo.com/v1/search?name=Saint+Neots&count=8&language=en&format=json')
  })

  it('shares one cache entry per town', () => {
    expect(cacheKey(52.2281, -0.2701, 'Europe/London')).toBe(cacheKey(52.2319, -0.2749, 'Europe/London'))
    expect(cacheKey(52.23, -0.27, 'Europe/London')).not.toBe(cacheKey(51.5, -0.12, 'Europe/London'))
  })

  it('rejects bad input', () => {
    expect(validForecastInput(52.2, -0.27, 'Europe/London')).toBe(true)
    expect(validForecastInput(91, 0, 'Europe/London')).toBe(false)
    expect(validForecastInput('52', 0, 'Europe/London')).toBe(false)
    expect(validForecastInput(52, 0, 'Europe/London&apikey=x')).toBe(false)
    expect(validQuery('St Neots')).toBe(true)
    expect(validQuery('x')).toBe(false)
    expect(validQuery('a'.repeat(81))).toBe(false)
  })
})
