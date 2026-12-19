/** Appearance settings, stored per device (the kitchen iPad can look different from phones). */
export const THEMES = [
  { id: 'warm', name: 'Warm & homely', blurb: 'Cream and terracotta, soft and rounded', swatches: ['#faf5ee', '#c4573b', '#4f8a8b', '#c9952b'], font: 'Nunito Variable' },
  { id: 'modern', name: 'Clean & modern', blurb: 'Crisp greys and a bright blue', swatches: ['#f5f5f7', '#0a7aff', '#ff3b30', '#34c759'], font: 'Inter Variable' },
  { id: 'bold', name: 'Bold & colourful', blurb: 'Bright colours for each section', swatches: ['#fff8f1', '#7c3aed', '#ff4d6d', '#00a6ed'], font: 'Fredoka Variable' },
  { id: 'calm', name: 'Calm & minimal', blurb: 'Soft sage greys, quiet and simple', swatches: ['#f4f5f2', '#55806f', '#6f8fa0', '#a0947a'], font: 'Manrope Variable' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']
export type NightSetting = 'auto' | 'light' | 'dark'

const THEME_KEY = 'fh-theme'
const NIGHT_KEY = 'fh-night'
export const THEME_EVENT = 'fh-appearance'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function getTheme(): ThemeId {
  const t = read(THEME_KEY)
  return THEMES.some((x) => x.id === t) ? (t as ThemeId) : 'warm'
}

export function getNightSetting(): NightSetting {
  const n = read(NIGHT_KEY)
  return n === 'light' || n === 'dark' ? n : 'auto'
}

/** Applies the theme to <html> and the browser chrome colour. */
export function applyTheme(theme: ThemeId = getTheme()) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  const bg = THEMES.find((t) => t.id === theme)?.swatches[0]
  if (meta && bg) meta.setAttribute('content', bg)
}

export function setTheme(theme: ThemeId) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* private mode: still applies for this visit */
  }
  applyTheme(theme)
  window.dispatchEvent(new Event(THEME_EVENT))
}

export function setNightSetting(n: NightSetting) {
  try {
    localStorage.setItem(NIGHT_KEY, n)
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(THEME_EVENT))
}
