import { describe, expect, it, vi } from 'vitest'
import { isPrivateIp, isPublicDestination, safeFetch, UnsafeUrl } from '../../supabase/functions/_shared/safeFetch.ts'

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } })

describe('isPrivateIp', () => {
  it.each([
    ['127.0.0.1', true], ['10.1.2.3', true], ['169.254.169.254', true], ['192.168.0.5', true], ['172.20.0.1', true],
    ['100.64.0.1', true], ['::1', true], ['fd00::1', true], ['fe80::1', true], ['::ffff:10.0.0.1', true],
    ['8.8.8.8', false], ['151.101.0.1', false], ['2a04:4e42::1', false],
  ])('%s → %s', (ip, expected) => expect(isPrivateIp(ip)).toBe(expected))
})

describe('isPublicDestination', () => {
  it('refuses hostnames that resolve to private addresses', async () => {
    expect(await isPublicDestination('https://127.0.0.1.nip.io/x', async () => ['127.0.0.1'])).toBe(false)
    expect(await isPublicDestination('https://www.bbcgoodfood.com/recipes/x', async () => ['151.101.0.1'])).toBe(true)
  })
  it('still applies the shape checks when DNS is unavailable', async () => {
    expect(await isPublicDestination('http://localhost/x', null)).toBe(false)
    expect(await isPublicDestination('https://example.com/x', async () => { throw new Error('no dns') })).toBe(true)
  })
})

describe('safeFetch', () => {
  const resolve = async (host: string) => (host === 'evil.example' ? ['10.0.0.1'] : ['93.184.216.34'])

  it('follows public redirects one hop at a time', async () => {
    const fetchImpl = vi.fn(async (u: string | URL | Request, _init?: RequestInit) => (void _init, String(u).endsWith('/a') ? redirect('/b') : new Response('ok')))
    const res = await safeFetch('https://example.com/a', {}, { fetchImpl: fetchImpl as typeof fetch, resolve })
    expect(await res.text()).toBe('ok')
    expect(fetchImpl.mock.calls.map((c) => String(c[0]))).toEqual(['https://example.com/a', 'https://example.com/b'])
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })
  })

  it('never requests a redirect target on a private network', async () => {
    const fetchImpl = vi.fn(async () => redirect('http://169.254.169.254/latest/meta-data'))
    await expect(safeFetch('https://example.com/a', {}, { fetchImpl: fetchImpl as typeof fetch, resolve })).rejects.toBeInstanceOf(UnsafeUrl)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refuses hosts that resolve privately, and redirect loops', async () => {
    const fetchImpl = vi.fn(async () => redirect('https://example.com/loop'))
    await expect(safeFetch('https://evil.example/x', {}, { fetchImpl: fetchImpl as typeof fetch, resolve })).rejects.toBeInstanceOf(UnsafeUrl)
    expect(fetchImpl).not.toHaveBeenCalled()
    await expect(safeFetch('https://example.com/a', {}, { fetchImpl: fetchImpl as typeof fetch, resolve, maxHops: 3 })).rejects.toThrow('too many redirects')
  })
})
