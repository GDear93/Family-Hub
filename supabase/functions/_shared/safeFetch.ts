// Fetching a user-supplied URL from the server without letting it reach private networks
// (server-side request forgery). Each redirect hop is checked before it's requested, and the
// host's addresses are checked where the runtime can resolve DNS.
import { isSafePublicUrl } from './recipeLd.ts'

/** Private, loopback, link-local, carrier-grade NAT, multicast and reserved addresses. */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  }
  const v6 = ip.toLowerCase()
  if (v6 === '::' || v6 === '::1') return true
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7))
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6)
}

export type Resolver = (host: string) => Promise<string[]>

/** Deno's DNS lookup, or null where the runtime doesn't offer it. */
export function denoResolver(): Resolver | null {
  const d = (globalThis as { Deno?: { resolveDns?: (h: string, t: 'A' | 'AAAA') => Promise<string[]> } }).Deno
  if (!d?.resolveDns) return null
  const resolve = d.resolveDns
  return async (host) => {
    const all = await Promise.allSettled([resolve(host, 'A'), resolve(host, 'AAAA')])
    return all.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  }
}

export class UnsafeUrl extends Error {}

/** True when the URL is public: shape checks, then (if possible) every address the host resolves to. */
export async function isPublicDestination(raw: string, resolve: Resolver | null): Promise<boolean> {
  if (!isSafePublicUrl(raw)) return false
  if (!resolve) return true
  let addrs: string[]
  try {
    addrs = await resolve(new URL(raw).hostname)
  } catch {
    return true // lookup unavailable here: the shape checks above still apply
  }
  return !addrs.some(isPrivateIp)
}

/** fetch() that follows at most `maxHops` redirects, refusing any hop to a private address. */
export async function safeFetch(raw: string, init: RequestInit, opts: { fetchImpl?: typeof fetch; resolve?: Resolver | null; maxHops?: number } = {}): Promise<Response> {
  const fetchImpl = opts.fetchImpl ?? fetch
  const resolve = opts.resolve === undefined ? denoResolver() : opts.resolve
  let url = raw
  for (let hop = 0; hop <= (opts.maxHops ?? 5); hop++) {
    if (!(await isPublicDestination(url, resolve))) throw new UnsafeUrl(url)
    const res = await fetchImpl(url, { ...init, redirect: 'manual' })
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) return res
    await res.body?.cancel()
    url = new URL(location, url).toString()
  }
  throw new UnsafeUrl('too many redirects')
}
