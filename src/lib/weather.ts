/**
 * Weather from Open-Meteo (https://open-meteo.com): free for non-commercial use, no account
 * or key, and callable from the browser.
 */

export interface Place {
  name: string
  label: string
  latitude: number
  longitude: number
}

export interface DayForecast {
  date: string
  code: number
  max: number
  min: number
  rainChance: number | null
}

export interface Weather {
  temperature: number
  code: number
  isDay: boolean
  days: DayForecast[]
}

/** WMO weather codes → plain English and an emoji. */
export function describeWeather(code: number, isDay = true): { label: string; icon: string } {
  if (code === 0) return { label: 'Clear', icon: isDay ? '☀️' : '🌙' }
  if (code === 1) return { label: 'Mostly clear', icon: isDay ? '🌤️' : '🌙' }
  if (code === 2) return { label: 'Partly cloudy', icon: '⛅' }
  if (code === 3) return { label: 'Cloudy', icon: '☁️' }
  if (code === 45 || code === 48) return { label: 'Fog', icon: '🌫️' }
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: '🌦️' }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: code >= 65 && code !== 80 ? 'Heavy rain' : 'Rain', icon: '🌧️' }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', icon: '🌨️' }
  if (code >= 95) return { label: 'Thunderstorms', icon: '⛈️' }
  return { label: 'Unknown', icon: '🌡️' }
}

async function geocode(name: string): Promise<Place[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=8&language=en&format=json`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Place search is unavailable right now.')
  const body = (await res.json()) as { results?: { name: string; admin1?: string; country?: string; country_code?: string; latitude: number; longitude: number }[] }
  return (body.results ?? [])
    .sort((a, b) => Number(b.country_code === 'GB') - Number(a.country_code === 'GB'))
    .map((r) => ({
      name: r.name,
      label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      latitude: r.latitude,
      longitude: r.longitude,
    }))
}

/** Other spellings worth trying: the place database spells "St Neots" as "Saint Neots". */
export function spellings(query: string): string[] {
  const q = query.trim().replace(/\s+/g, ' ')
  const out = [q]
  const saint = q.replace(/^st\.?\s+/i, 'Saint ').replace(/\bst\.?\s+(?=[A-Z])/g, 'Saint ')
  if (saint !== q) out.push(saint)
  const noPunct = q.replace(/[.'’]/g, '')
  if (!out.includes(noPunct)) out.push(noPunct)
  return out
}

export async function searchPlaces(query: string): Promise<Place[]> {
  for (const name of spellings(query)) {
    const found = await geocode(name)
    if (found.length) return found
  }
  return []
}

export function parseForecast(body: {
  current: { temperature_2m: number; weather_code: number; is_day: number }
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[] }
}): Weather {
  return {
    temperature: Math.round(body.current.temperature_2m),
    code: body.current.weather_code,
    isDay: body.current.is_day === 1,
    days: body.daily.time.map((date, i) => ({
      date,
      code: body.daily.weather_code[i],
      max: Math.round(body.daily.temperature_2m_max[i]),
      min: Math.round(body.daily.temperature_2m_min[i]),
      rainChance: body.daily.precipitation_probability_max?.[i] ?? null,
    })),
  }
}

export async function fetchWeather(latitude: number, longitude: number, timezone: string): Promise<Weather> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(timezone)}&forecast_days=3`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Weather is unavailable right now.')
  return parseForecast(await res.json())
}
