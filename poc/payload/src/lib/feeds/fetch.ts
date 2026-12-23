import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import ipaddr from 'ipaddr.js'
import { feedUrl } from './urls'

export const MAX_FEED_BYTES = 2 * 1024 * 1024
const TIMEOUT_MS = 10_000
type Address = { address: string; family: number }

export function isPublicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.process(address)
    if (parsed.range() !== 'unicast') return false
    // Only global-unicast IPv6; ipaddr also excludes mapped/private/transition ranges.
    if (parsed.kind() === 'ipv6') return parsed.match(ipaddr.parse('2000::'), 3)
    return true
  } catch { return false }
}
export async function resolvePublicAddress(host: string, resolver: (hostname: string) => Promise<Address[]> =
  hostname => lookup(hostname, {all:true,verbatim:true})): Promise<Address> {
  const answers = await resolver(host)
  if (!answers.length || answers.some(a => ![4,6].includes(a.family) || !isPublicAddress(a.address))) {
    throw new Error('RSS host did not resolve exclusively to public addresses')
  }
  return answers[0]
}

export async function fetchRssXml(value: string): Promise<string> {
  const url = feedUrl(value)
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const address = await Promise.race([
    resolvePublicAddress(url.hostname),
    new Promise<never>((_,reject) => signal.addEventListener('abort', () => reject(new Error('RSS DNS timeout')), {once:true})),
  ])
  if (signal.aborted) throw new Error('RSS timeout')
  // Pin the vetted address to the HTTPS socket; TLS still validates the original hostname.
  // No redirects, authentication, cookies, proxy, non-HTTPS endpoints or decompression.
  return new Promise<string>((resolve, reject) => {
    const req = request(url, {
      agent: false, family: address.family, signal,
      lookup: (_host, _options, callback) => callback(null, address.address, address.family),
      headers: {'Accept':'application/rss+xml, application/xml, text/xml', 'Accept-Encoding':'identity',
        'User-Agent':'SourceZio-RSS/0.4 (publisher-authorized metadata)'},
    }, res => {
      if (res.statusCode !== 200 || (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')) {
        res.destroy(); reject(new Error('RSS endpoint must return a direct uncompressed HTTP 200 response')); return
      }
      const length = res.headers['content-length']
      if (length && (!/^\d+$/.test(length) || Number(length) > MAX_FEED_BYTES)) {
        res.destroy(); reject(new Error('RSS response exceeds limit')); return
      }
      const chunks: Buffer[] = []
      let bytes = 0
      res.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        if (bytes > MAX_FEED_BYTES) { res.destroy(); reject(new Error('RSS response exceeds limit')); return }
        chunks.push(chunk)
      })
      res.on('error', reject)
      res.on('aborted', () => reject(new Error('RSS response aborted')))
      res.on('end', () => {
        try { resolve(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks))) }
        catch { reject(new Error('RSS feed must use UTF-8')) }
      })
    })
    req.on('error', reject)
    req.end()
  })
}
