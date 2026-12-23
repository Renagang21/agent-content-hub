import saxModule from 'sax'
import { MAX_FEED_BYTES } from './fetch'
import { articleUrl } from './urls'

export type FeedArticle = {
  title: string
  sourceUrl: string
  description?: string
  sourcePublishedAt?: string
  sourceAuthor?: string
  sourceCategory?: string
}
const MAX_ITEMS = 200
const limits = { title:300, link:2048, description:280, pubDate:100, author:150, 'dc:creator':150, category:150 }
type Field = keyof typeof limits
const clean = (raw: string) => raw.replace(/\s+/g,' ').trim()
function plain(raw: string | undefined, max: number): string | undefined {
  if (!raw || /[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw)) return undefined
  const value = clean(raw)
  return value.length && value.length <= max ? value : undefined
}

// RSS 2.0 only. No RDF, Atom, DTD, HTML/body, content:encoded, or entity expansion.
// A description is optional, plain and ≤280 characters; never truncate or copy long body text.
export function parseRss(xml: string, origin: string, allowShortDescription = false): {items:FeedArticle[]; skipped:number} {
  if (Buffer.byteLength(xml,'utf8') > MAX_FEED_BYTES || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Unsafe or oversized RSS XML')
  const encoding = xml.match(/^\uFEFF?\s*<\?xml[^?]*encoding\s*=\s*['"]([^'"]+)['"]/i)?.[1]
  if (encoding && !/^utf-?8$/i.test(encoding)) throw new Error('RSS feed must use UTF-8')
  const sax = saxModule.parser(true,{strictEntities:true})
  const path: string[] = []
  let inItem = false, itemCount = 0, channelCount = 0, skipped = 0
  let values: Partial<Record<Field,string>> = {}
  let field: Field | undefined
  let invalid = false, raw = ''
  const items: FeedArticle[] = []
  sax.ondoctype = () => { throw new Error('DTD is forbidden') }
  sax.onerror = () => { throw new Error('Malformed RSS XML') }
  sax.onopentag = tag => {
    path.push(tag.name)
    if (path.length > 32) throw new Error('RSS XML nesting limit exceeded')
    if (path.length === 1 && (tag.name !== 'rss' || tag.attributes.version !== '2.0')) throw new Error('RSS 2.0 required')
    if (path.join('/') === 'rss/channel') channelCount++
    if (path.join('/') === 'rss/channel/item') {
      if (++itemCount > MAX_ITEMS) throw new Error('RSS item limit exceeded')
      inItem = true; values = {}
    } else if (inItem && path.length === 4 && Object.hasOwn(limits,tag.name)) {
      field = tag.name as Field; raw = ''; invalid = false
    } else if (field) invalid = true
  }
  const collect = (value: string) => {
    if (!field || invalid) return
    if (raw.length + value.length > limits[field] + 32) { invalid = true; raw = ''; return }
    raw += value
  }
  sax.ontext = collect
  sax.oncdata = collect
  sax.onclosetag = () => {
    if (field && path.length === 4) {
      // First plain field only; duplicate fields are not concatenated.
      if (!invalid && values[field] === undefined) values[field] = raw
      field = undefined; raw = ''; invalid = false
    }
    if (inItem && path.length === 3) {
      const title = plain(values.title,limits.title)
      const url = articleUrl(values.link?.trim() || '',origin)
      if (title && url) {
        const date = values.pubDate ? Date.parse(values.pubDate) : NaN
        items.push({title,sourceUrl:url,
          description: allowShortDescription ? plain(values.description,limits.description) : undefined,
          sourcePublishedAt: Number.isFinite(date) ? new Date(date).toISOString() : undefined,
          sourceAuthor: plain(values.author,limits.author) || plain(values['dc:creator'],limits.author),
          sourceCategory: plain(values.category,limits.category)})
      } else skipped++
      inItem = false
    }
    path.pop()
  }
  sax.write(xml).close()
  if (channelCount !== 1 || path.length) throw new Error('RSS channel is missing or invalid')
  return {items,skipped}
}
