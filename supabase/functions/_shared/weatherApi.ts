// Open-Meteo request building and input checks, shared by the weather function and tests.
// With OPEN_METEO_API_KEY set (a paid, commercial plan) requests go to the customer API;
// without it, to the free non-commercial API. Switching plans needs no code change.

export function forecastUrl(lat: number, lon: number, timezone: string, apiKey = ''): string {
  const base = apiKey ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com'
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone,
    forecast_days: '3',
  })
  if (apiKey) q.set('apikey', apiKey)
  return `${base}/v1/forecast?${q}`
}

export function geocodeUrl(name: string, apiKey = ''): string {
  const base = apiKey ? 'https://customer-geocoding-api.open-meteo.com' : 'https://geocoding-api.open-meteo.com'
  const q = new URLSearchParams({ name, count: '8', language: 'en', format: 'json' })
  if (apiKey) q.set('apikey', apiKey)
  return `${base}/v1/search?${q}`
}

/** Households in the same town share one cached forecast: coordinates rounded to ~1 km. */
export function cacheKey(lat: number, lon: number, timezone: string): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)},${timezone}`
}

export function validForecastInput(lat: unknown, lon: unknown, timezone: unknown): timezone is string {
  return (
    typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
    typeof lon === 'number' && Number.isFinite(lon) && lon >= -180 && lon <= 180 &&
    typeof timezone === 'string' && timezone.length <= 64 && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(timezone)
  )
}

export function validQuery(q: unknown): q is string {
  return typeof q === 'string' && q.trim().length >= 2 && q.length <= 80
}
