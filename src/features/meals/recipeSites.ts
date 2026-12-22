export interface Site {
  name: string
  url: (q: string) => string
}

// Two choices, kept simple: BBC Good Food's own search, or a Google search for recipes anywhere
// (Google shows recipe cards with photos and ratings; any recipe page's link can be imported).
export const SITES: Site[] = [
  { name: 'BBC Good Food', url: (q) => `https://www.bbcgoodfood.com/search?q=${encodeURIComponent(q)}` },
  { name: 'Google', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(`${q} recipe`)}` },
]
