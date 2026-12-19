import { useEffect, useState } from 'react'
import { isNight } from '../lib/time'
import { getNightSetting, THEME_EVENT, type NightSetting } from '../lib/theme'

/** Adds `.night` to <html>: automatically 21:00–07:00, or always/never per the device's setting. */
export function useNightMode(now: Date): boolean {
  const [setting, setSetting] = useState<NightSetting>(getNightSetting)
  useEffect(() => {
    const update = () => setSetting(getNightSetting())
    window.addEventListener(THEME_EVENT, update)
    return () => window.removeEventListener(THEME_EVENT, update)
  }, [])
  const night = setting === 'dark' || (setting === 'auto' && isNight(now))
  useEffect(() => {
    document.documentElement.classList.toggle('night', night)
  }, [night])
  return night
}
