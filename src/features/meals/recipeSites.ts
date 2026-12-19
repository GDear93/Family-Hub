export interface Site {
  name: string
  url: (q: string) => string
}

// BBC Good Food has its own search page; the others go through a web search limited to their
// recipe pages, which keeps working when a site changes its search address.
const webSearch = (site: string) => (q: string) => `https://www.google.com/search?q=${encodeURIComponent(`${q} recipe site:${site}`)}`

export const SITES: Site[] = [
  { name: 'BBC Good Food', url: (q) => `https://www.bbcgoodfood.com/search?q=${encodeURIComponent(q)}` },
  { name: 'Waitrose', url: webSearch('waitrose.com/ecom/recipe') },
  { name: 'Jamie Oliver', url: webSearch('jamieoliver.com/recipes') },
  { name: 'M&S', url: webSearch('marksandspencer.com/c/food-and-wine/cooking/recipes') },
  { name: 'Co-op', url: webSearch('coop.co.uk/recipes') },
  { name: 'Tesco Real Food', url: webSearch('realfood.tesco.com/recipes') },
]

