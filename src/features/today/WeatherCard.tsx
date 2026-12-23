import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { describeWeather, fetchWeather, type Weather } from '../../lib/weather'
import type { Household } from '../../lib/types'

const REFRESH_MS = 30 * 60 * 1000

function dayName(date: string, index: number): string {
  if (index === 0) return 'Today'
  if (index === 1) return 'Tomorrow'
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
}

/** Current weather and a 3-day outlook for the household's town. Refreshes every 30 minutes. */
export function WeatherCard({ household }: { household: Household }) {
  const { latitude, longitude, timezone, location_name } = household
  const [weather, setWeather] = useState<Weather | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (latitude == null || longitude == null) return
    let cancelled = false
    const load = () =>
      fetchWeather(latitude, longitude, timezone)
        .then((w) => {
          if (cancelled) return
          setWeather(w)
          setFailed(false)
        })
        .catch(() => {
          if (!cancelled) setFailed(true)
        })
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [latitude, longitude, timezone])

  if (latitude == null || longitude == null) {
    return (
      <p>
        Set your town on the <Link to="/family" className="text-brand-600 underline night:text-slate-300">Family</Link> tab to see the weather here.
      </p>
    )
  }
  if (!weather) return <p>{failed ? 'Weather is unavailable right now.' : 'Loading weather…'}</p>

  const now = describeWeather(weather.code, weather.isDay)
  return (
    <div>
      <div className="flex items-center gap-4">
        <span className="text-5xl" aria-hidden>{now.icon}</span>
        <div>
          <p className="text-4xl font-semibold tabular-nums">{weather.temperature}°C</p>
          <p className="text-slate-500">
            {now.label} · {location_name}
          </p>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-2 text-center">
        {weather.days.map((d, i) => {
          const desc = describeWeather(d.code)
          return (
            <li key={d.date} className="rounded-control bg-slate-50 p-2 night:bg-slate-800">
              <p className="text-sm font-medium">{dayName(d.date, i)}</p>
              <p className="text-2xl" aria-label={desc.label}>{desc.icon}</p>
              <p className="text-sm tabular-nums">
                {d.max}° <span className="text-slate-500">{d.min}°</span>
              </p>
              {d.rainChance != null && d.rainChance >= 20 && <p className="text-xs text-slate-500">{d.rainChance}% rain</p>}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-right text-xs text-slate-400">
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Weather data by Open-Meteo.com</a>
      </p>
    </div>
  )
}
