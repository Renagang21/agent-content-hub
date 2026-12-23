import { isIP } from 'node:net'

export function feedUrl(value: string): URL {
  const url = new URL(value)
  if (value.length > 2048 || url.protocol !== 'https:' || url.port || url.username || url.password ||
      url.hash || isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.') ||
      url.hostname.endsWith('.') || /\.(?:localhost|local|internal|invalid|test|onion)$/i.test(url.hostname)) {
    throw new Error('Use a public HTTPS RSS URL on the standard port without credentials or a fragment')
  }
  return url
}
export function articleOrigin(website: string): string {
  const url = new URL(website)
  if (url.protocol !== 'https:' || url.port || url.username || url.password) throw new Error('Use an HTTPS publisher website')
  return url.origin
}
export function articleUrl(value: string, origin: string): string | null {
  try {
    const url = new URL(value)
    // Same exact publisher origin; no external syndication links or tracking redirects.
    if (url.origin !== origin || url.username || url.password || value.length > 2048) return null
    url.hash = ''
    return url.href.length <= 2048 ? url.href : null
  } catch { return null }
}
