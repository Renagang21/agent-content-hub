import assert from 'node:assert/strict'
import type { Payload } from 'payload'
import type { User } from '../src/payload-types'
import { feedUrl,articleUrl } from '../src/lib/feeds/urls'
import { isPublicAddress,resolvePublicAddress,MAX_FEED_BYTES } from '../src/lib/feeds/fetch'
import { parseRss } from '../src/lib/feeds/parse'
import { syncFeed } from '../src/lib/feeds/sync'
import { getPublicResource, searchResources } from '../src/lib/discovery'

const origin='https://example.com'
const rss=(items:string)=>`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>SourceZio isolated fixture</title>${items}</channel></rss>`
const item=(title:string,link:string,extra='')=>`<item><title>${title}</title><link>${link}</link>${extra}</item>`
const article1=item('RSS 제목만','https://example.com/news/alpha','<content:encoded><![CDATA[원문 본문 저장 금지]]></content:encoded>')
const article2=item('RSS 요약 기사','https://example.com/news/beta','<description>허가된 간단한 설명</description><pubDate>Wed, 23 Dec 2026 00:00:00 GMT</pubDate><author>테스트 기자</author><category>약업계</category>')
const article3=item('RSS 긴 본문 기사','https://example.com/news/gamma','<description>'+('본문 '.repeat(300))+'</description>')
const external=item('다른 출처','https://outside.example/path')
const duplicate=item('중복 제목','https://example.com/news/alpha#duplicate')
const manualArticle=item('수동 유지','https://example.com/news/manual')

export async function verifyFeedIngestion(p:Payload, operator:User, publisher:User, other:User, pass:(label:string)=>void) {
  const provider = typeof publisher.provider === 'object' ? publisher.provider!.id : publisher.provider!
  for (const value of ['http://example.com/rss','https://127.0.0.1/rss','https://[::1]/rss','https://example.com:444/rss','https://u:p@example.com/rss','https://example.local/rss']) assert.throws(()=>feedUrl(value))
  assert.equal(feedUrl('https://feeds.example.com/rss').hostname,'feeds.example.com')
  for (const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','100.64.0.1','::1','::ffff:127.0.0.1','fe80::1','fc00::123','2001:db8::1']) assert.equal(isPublicAddress(ip),false,ip)
  assert.ok(isPublicAddress('8.8.8.8'))
  assert.ok(isPublicAddress('2606:4700:4700::1111'))
  await assert.rejects(()=>resolvePublicAddress('example.com',async()=>[{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]))
  assert.equal((await resolvePublicAddress('example.com',async()=>[{address:'8.8.8.8',family:4}])).address,'8.8.8.8')
  assert.equal(articleUrl('https://u:p@example.com/news',origin),null)
  assert.equal(articleUrl('https://example.com/news#link',origin),'https://example.com/news')
  pass('RSS URL and DNS validation rejects private/mixed destinations, credentials and nonstandard ports')

  const parsed=parseRss(rss(article1+article2+article3+external),origin,true)
  assert.equal(parsed.items.length,3)
  assert.equal(parsed.skipped,1)
  assert.equal(parsed.items[0].description,undefined)
  assert.equal(parsed.items[1].description,'허가된 간단한 설명')
  assert.equal(parsed.items[1].sourcePublishedAt,'2026-12-23T00:00:00.000Z')
  assert.equal(parsed.items[1].sourceAuthor,'테스트 기자')
  assert.equal(parsed.items[2].description,undefined)
  assert.ok(!JSON.stringify(parsed).includes('원문 본문 저장 금지'))
  assert.equal(parseRss(rss(article2),origin,false).items[0].description,undefined)
  assert.equal(parseRss(rss(item('HTML','https://example.com/html','<description><![CDATA[<p>본문</p>]]></description>')),origin,true).items[0].description,undefined)
  pass('RSS metadata only: missing summary, authorized short summary, full body/HTML and off-site links excluded')
  for(const xml of ['<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+rss(article1),'<rss version="2.0"><channel><item></channel></rss>',rss(item('bad &unknown;','https://example.com/a')),rss(article1.repeat(201)),rss('<nested>'.repeat(40)+'</nested>'.repeat(40)),rss('x'.repeat(MAX_FEED_BYTES+1))]) assert.throws(()=>parseRss(xml,origin,true))
  pass('RSS parser rejects DTD, unknown entities, malformed XML, excessive size, depth and items')

  const makeFeed=(user:User,changes:Record<string,unknown>={})=>p.create({collection:'feed-sources',data:{
    provider,feedUrl:'https://feeds.example.com/fixture-rss',articleOrigin:origin,consent:true,
    publishAutomatically:true,allowShortDescription:true,defaultAccessCondition:'unknown',language:'ko',status:'pending',...changes,
  },user,overrideAccess:false,depth:0})
  await assert.rejects(()=>makeFeed(publisher,{consent:false}))
  await assert.rejects(()=>makeFeed(publisher,{feedUrl:'https://169.254.169.254/rss'}))
  await assert.rejects(()=>makeFeed(other))
  const feed=await makeFeed(publisher,{status:'approved',articleOrigin:'https://outside.example'})
  assert.equal(feed.status,'pending')
  assert.equal(feed.articleOrigin,origin)
  await assert.rejects(()=>p.update({collection:'feed-sources',id:feed.id,data:{consent:false},user:other,overrideAccess:false}))
  await assert.rejects(()=>p.findByID({collection:'feed-sources',id:feed.id,user:other,overrideAccess:false}))
  await assert.rejects(()=>p.find({collection:'feed-sources',overrideAccess:false}))
  pass('feed onboarding requires consent, isolates providers, derives origin and keeps approval operator-only')
  let fetches=0
  const fixture=async()=>{fetches++;return rss(article1+article2+article3+external+duplicate+manualArticle)}
  await assert.rejects(()=>syncFeed(p,feed.id,fixture))
  assert.equal(fetches,0)
  await p.update({collection:'feed-sources',id:feed.id,data:{status:'approved',feedUrl:'https://outside.example/rss'},user:publisher,overrideAccess:false})
  const cannotApprove=await p.findByID({collection:'feed-sources',id:feed.id,overrideAccess:true})
  assert.equal(cannotApprove.status,'pending')
  assert.equal(cannotApprove.feedUrl,feed.feedUrl)
  pass('pending feed cannot fetch; its owner cannot approve or change the reviewed URL')
  await p.update({collection:'feed-sources',id:feed.id,data:{status:'approved'},user:operator,overrideAccess:false})
  const manuallyCreated=await p.create({collection:'resources',data:{provider,title:'수동 원본 제목',type:'article',language:'ko',sourceUrl:'https://example.com/news/manual',accessCondition:'free',status:'draft'},user:publisher,overrideAccess:false})
  assert.ok(manuallyCreated.id)
  pass('manual title and original URL work without a mandatory description')
  const first=await syncFeed(p,feed.id,fixture)
  assert.deepEqual(first,{created:3,updated:0,unchanged:0,skipped:3})
  const imported=(await p.find({collection:'resources',depth:0,where:{sourceFeed:{equals:feed.id}},overrideAccess:true})).docs
  assert.equal(imported.length,3)
  const alpha=imported.find(r=>r.sourceUrl.endsWith('/alpha'))!
  const beta=imported.find(r=>r.sourceUrl.endsWith('/beta'))!
  const gamma=imported.find(r=>r.sourceUrl.endsWith('/gamma'))!
  assert.equal(alpha.description??null,null)
  assert.equal(beta.description,'허가된 간단한 설명')
  assert.equal(gamma.description??null,null)
  assert.equal(alpha.status,'published')
  assert.equal(alpha.accessCondition,'unknown')
  assert.ok((await p.findByID({collection:'feed-sources',id:feed.id,overrideAccess:true})).lastSyncedAt)
  assert.equal((await p.findByID({collection:'resources',id:manuallyCreated.id,overrideAccess:true})).title,'수동 원본 제목')
  pass('approved auto-publish feed creates three metadata records, skips cross-origin/duplicate/manual URLs')
  const publicItem=await getPublicResource(p,{id:alpha.id})
  assert.ok(publicItem)
  assert.equal(publicItem.description,null)
  assert.ok(!('sourceFeed' in publicItem))
  assert.equal((await searchResources(p,{q:'RSS 제목만'})).items[0].id,alpha.id)
  const anonymous=await p.findByID({collection:'resources',id:alpha.id,depth:0,overrideAccess:false})
  assert.equal(anonymous.sourceFeed,undefined)
  assert.equal(anonymous.feedIdentity,undefined)
  pass('imported metadata is discoverable without description and hides private feed identifiers')
  assert.deepEqual(await syncFeed(p,feed.id,fixture),{created:0,updated:0,unchanged:3,skipped:3})
  pass('repeat synchronization is idempotent')
  await p.update({collection:'resources',id:beta.id,data:{accessCondition:'paid',status:'draft'},user:publisher,overrideAccess:false})
  const second=await syncFeed(p,feed.id,async()=>rss(item('RSS 수정 제목','https://example.com/news/beta','<description>수정된 설명</description>')))
  assert.deepEqual(second,{created:0,updated:1,unchanged:0,skipped:0})
  const revised=await p.findByID({collection:'resources',id:beta.id,overrideAccess:true})
  assert.equal(revised.title,'RSS 수정 제목')
  assert.equal(revised.status,'draft')
  assert.equal(revised.accessCondition,'paid')
  assert.ok(await getPublicResource(p,{id:alpha.id})) // missing from latest feed != withdrawn
  pass('RSS updates metadata only, preserves per-article access/publication and retention when feed window changes')
  await assert.rejects(()=>p.update({collection:'resources',id:alpha.id,data:{sourceUrl:'https://example.com/changed'},user:publisher,overrideAccess:false}))
  await assert.rejects(()=>p.delete({collection:'resources',id:alpha.id,user:publisher,overrideAccess:false}))
  await p.update({collection:'resources',id:alpha.id,data:{status:'withdrawn'},user:publisher,overrideAccess:false})
  assert.deepEqual(await syncFeed(p,feed.id,async()=>rss(article1)),{created:0,updated:0,unchanged:0,skipped:1})
  assert.equal(await getPublicResource(p,{id:alpha.id}),null)
  pass('withdrawn imported record is retained and never automatically resurrected')
  const draftFeed=await makeFeed(publisher,{feedUrl:'https://feeds.example.com/draft-rss',publishAutomatically:false,allowShortDescription:false})
  await p.update({collection:'feed-sources',id:draftFeed.id,data:{status:'approved'},user:operator,overrideAccess:false})
  assert.equal((await syncFeed(p,draftFeed.id,async()=>rss(item('RSS 초안 기사','https://example.com/news/draft','<description>요약 제공 미허락</description>')))).created,1)
  const draft=(await p.find({collection:'resources',where:{sourceFeed:{equals:draftFeed.id}},overrideAccess:true})).docs[0]
  assert.equal(draft.status,'draft')
  assert.equal(draft.description??null,null)
  assert.equal(await getPublicResource(p,{id:draft.id}),null)
  pass('non-auto-publish feed creates drafts and omits unapproved descriptions')
  const orderFeed=await makeFeed(publisher,{feedUrl:'https://feeds.example.com/order-rss'})
  await p.update({collection:'feed-sources',id:orderFeed.id,data:{status:'approved'},user:operator,overrideAccess:false})
  const dated=(n:number,day:number)=>item(`정렬 ${n}`,`https://example.com/order/${n}`,`<pubDate>${new Date(Date.UTC(2026,11,day)).toUTCString()}</pubDate>`)
  const undated=(n:number)=>item(`정렬 ${n}`,`https://example.com/order/${n}`)
  const orderedTitles=async(input:Record<string,unknown>={})=>(await searchResources(p,{q:'정렬',...input})).items.map(r=>r.title)
  await syncFeed(p,orderFeed.id,async()=>rss(dated(2,2)+dated(3,3)+dated(1,1))) // dated, not in feed order
  assert.deepEqual(await orderedTitles(),['정렬 3','정렬 2','정렬 1'])
  await syncFeed(p,orderFeed.id,async()=>rss(undated(5)+undated(4)+dated(3,3))) // later run, partly undated
  assert.deepEqual(await orderedTitles(),['정렬 5','정렬 4','정렬 3','정렬 2','정렬 1'])
  assert.deepEqual(await orderedTitles({limit:2,page:2}),['정렬 3','정렬 2'])
  assert.equal((await searchResources(p,{limit:1})).items[0].title,'정렬 5')
  await p.update({collection:'feed-sources',id:orderFeed.id,data:{status:'disabled'},user:operator,overrideAccess:false})
  pass('public resource search lists newest articles first within and across RSS runs, including pagination')
  await p.update({collection:'feed-sources',id:feed.id,data:{consent:false},user:publisher,overrideAccess:false})
  assert.equal(await getPublicResource(p,{id:gamma.id}),null)
  await assert.rejects(()=>p.findByID({collection:'resources',id:gamma.id,overrideAccess:false}))
  const before=fetches
  await assert.rejects(()=>syncFeed(p,feed.id,fixture))
  assert.equal(fetches,before)
  pass('revoking feed consent immediately hides already-published resources and stops network ingestion')
  await p.update({collection:'feed-sources',id:feed.id,data:{consent:true},user:publisher,overrideAccess:false})
  assert.ok(await getPublicResource(p,{id:gamma.id}))
  await p.update({collection:'feed-sources',id:feed.id,data:{status:'disabled'},user:operator,overrideAccess:false})
  assert.equal(await getPublicResource(p,{id:gamma.id}),null)
  await assert.rejects(()=>syncFeed(p,feed.id,fixture))
  pass('operator suspension independently hides imported content and prevents sync')
  // Leave the related feed disabled for Stage 3 HTTP regression assertions.
  return {feedId:feed.id, publishedId:gamma.id, draftId:draft.id, withdrawnId:alpha.id}
}
