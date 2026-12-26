import { createHash } from 'node:crypto'
import type { Endpoint, Payload, PayloadRequest } from 'payload'
import { z } from 'zod'
import { isOperator } from '../../collections/access'
import { readBoundedJson, RequestInputError } from '../http-input'
import { fetchRssXml } from './fetch'
import { parseRss, type FeedArticle } from './parse'
import { articleOrigin } from './urls'

class InactiveFeedError extends Error {}
const syncSchema = z.object({id:z.number().int().positive().max(2147483647)}).strict()
type TxReq = Pick<PayloadRequest,'transactionID'>
const relationID = (value: number | {id:number}) => typeof value === 'object' ? value.id : value

async function approvedFeed(payload:Payload,id:number,req?:TxReq) {
  // Explicit predicates even though this worker must be able to see private feeds.
  const result = await payload.find({collection:'feed-sources',where:{and:[
    {id:{equals:id}},{status:{equals:'approved'}},{consent:{equals:true}},{'provider.status':{equals:'approved'}},
  ]},depth:1,limit:1,overrideAccess:true,req})
  const feed = result.docs[0]
  if (!feed || typeof feed.provider !== 'object' || feed.provider.status !== 'approved' ||
      typeof feed.articleOrigin !== 'string' || articleOrigin(feed.provider.officialUrl) !== feed.articleOrigin) {
    throw new InactiveFeedError('RSS feed requires approved provider, verified origin and active consent')
  }
  return {feed,provider:feed.provider,origin:feed.articleOrigin}
}

// Discovery lists the highest ID first, so insert the oldest article first. Feeds are
// conventionally newest-first; dates are used only when every item supplies one.
function oldestFirst(items:FeedArticle[]): FeedArticle[] {
  const ordered = [...items].reverse()
  if (!ordered.every(item => item.sourcePublishedAt)) return ordered
  return ordered.sort((a,b) => Date.parse(a.sourcePublishedAt!) - Date.parse(b.sourcePublishedAt!))
}

export type FeedSyncResult = {created:number;updated:number;unchanged:number;skipped:number}

/**
 * Called only by the authenticated operator endpoint / local maintenance worker.
 * The fetch dependency is injectable for tests, never a client input.
 */
export async function syncFeed(payload:Payload,id:number,readXml:(url:string)=>Promise<string> = fetchRssXml): Promise<FeedSyncResult> {
  const initial = await approvedFeed(payload,id)
  const xml = await readXml(initial.feed.feedUrl)
  const parsed = parseRss(xml,initial.origin,Boolean(initial.feed.allowShortDescription))
  const transactionID = await payload.db.beginTransaction()
  if (transactionID == null) throw new Error('Database transaction unavailable')
  const req = {transactionID}
  try {
    // Recheck authorization after the network call and before any writes. Public
    // reads independently check current feed status/consent, including if revoked mid-run.
    const {feed,provider} = await approvedFeed(payload,id,req)
    if (feed.feedUrl !== initial.feed.feedUrl || feed.articleOrigin !== initial.feed.articleOrigin) throw new InactiveFeedError('RSS configuration changed')
    const result:FeedSyncResult = {created:0,updated:0,unchanged:0,skipped:parsed.skipped}
    // Deduplicate in feed order (first entry wins) before reordering for insertion.
    const unique = new Map<string,FeedArticle>()
    for (const item of parsed.items) {
      if (unique.has(item.sourceUrl)) result.skipped++
      else unique.set(item.sourceUrl,item)
    }
    for (const item of oldestFirst([...unique.values()])) {
      const identity = createHash('sha256').update(String(provider.id)+'\0'+item.sourceUrl).digest('hex')
      // Match existing manual content without modifying it. The unique imported
      // identity also prevents duplicate imports in concurrent worker processes.
      const existing = await payload.find({collection:'resources',where:{and:[
        {provider:{equals:provider.id}},{or:[{feedIdentity:{equals:identity}},{sourceUrl:{equals:item.sourceUrl}}]},
      ]},depth:0,limit:2,overrideAccess:true,req})
      if (existing.totalDocs > 1) { result.skipped++; continue }
      const current = existing.docs[0]
      const metadata = {title:item.title,description:item.description ?? null,
        sourcePublishedAt:item.sourcePublishedAt ?? null,sourceAuthor:item.sourceAuthor ?? null,sourceCategory:item.sourceCategory ?? null}
      if (current) {
        // Do not hijack manually registered articles or articles owned by another feed.
        // Withdrawn records remain as tombstones; never republish them from a feed.
        if (!current.sourceFeed || relationID(current.sourceFeed) !== feed.id || current.status === 'withdrawn') {
          result.skipped++; continue
        }
        if (current.title===metadata.title && (current.description??null)===metadata.description &&
            (current.sourcePublishedAt??null)===metadata.sourcePublishedAt &&
            (current.sourceAuthor??null)===metadata.sourceAuthor && (current.sourceCategory??null)===metadata.sourceCategory) {
          result.unchanged++; continue
        }
        // Preserve publisher-set status and access condition. Only supplied metadata updates.
        await payload.update({collection:'resources',id:current.id,data:metadata,depth:0,overrideAccess:true,req})
        result.updated++
      } else {
        await payload.create({collection:'resources',data:{
          ...metadata,provider:provider.id,sourceUrl:item.sourceUrl,sourceFeed:feed.id,feedIdentity:identity,
          type:'article',language:feed.language,accessCondition:feed.defaultAccessCondition,
          status:feed.publishAutomatically?'published':'draft',
        },depth:0,overrideAccess:true,req})
        result.created++
      }
    }
    // Recheck just before committing; a revoked feed cannot become public even if
    // revocation races with commit because discovery gates on sourceFeed.consent/status.
    await approvedFeed(payload,id,req)
    await payload.update({collection:'feed-sources',id:feed.id,data:{lastSyncedAt:new Date().toISOString()},
      depth:0,overrideAccess:true,req})
    await payload.db.commitTransaction(transactionID)
    return result
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID)
    throw error
  }
}
export const feedSyncEndpoint:Endpoint = {
  path:'/feed-sync',method:'post',handler:async req=>{
    if (!isOperator(req.user)) return Response.json({error:'Operator authorization required'},{status:403})
    if (process.env.SOURCEZIO_ENABLE_RSS_FETCH !== 'true') return Response.json({error:'RSS network fetching is not enabled'},{status:503})
    let input:unknown
    try {input=await readBoundedJson(req,1024)} catch(error) {
      return error instanceof RequestInputError ? Response.json({error:error.message},{status:error.status}) : Response.json({error:'Invalid JSON'},{status:400})
    }
    const parsed=syncSchema.safeParse(input)
    if(!parsed.success) return Response.json({error:'A valid feed ID is required'},{status:400})
    try {
      return Response.json(await syncFeed(req.payload,parsed.data.id),{headers:{'Cache-Control':'no-store'}})
    } catch(error) {
      // No raw error details, URL, XML, headers or database data in HTTP responses.
      return Response.json({error:error instanceof InactiveFeedError?'Feed authorization required':'RSS synchronization failed'},
        {status:error instanceof InactiveFeedError?409:422})
    }
  },
}
