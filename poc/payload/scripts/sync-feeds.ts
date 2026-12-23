import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { syncFeed } from '../src/lib/feeds/sync'

const dbUrl = new URL(process.env.DATABASE_URL || '')
if (!['127.0.0.1','localhost','[::1]'].includes(dbUrl.hostname)) throw new Error('POC worker requires a local database')
if (process.env.SOURCEZIO_ENABLE_RSS_FETCH !== 'true') throw new Error('RSS network fetching is not enabled')
const args = process.argv.slice(2)
const id = args.length===2 && args[0]==='--id' ? Number(args[1]) : null
if (id !== null ? !Number.isInteger(id)||id<=0||id>2147483647 : args.length!==1||args[0]!=='--all') {
  throw new Error('Use --id <approved feed ID> or --all')
}
const p = await getPayload({config})
try {
  const ids = id!==null ? [id] : (await p.find({collection:'feed-sources',where:{and:[
    {status:{equals:'approved'}},{consent:{equals:true}},{'provider.status':{equals:'approved'}},
  ]},sort:'id',depth:0,limit:101,overrideAccess:true})).docs.map(f=>f.id)
  if(ids.length>100) throw new Error('POC worker limit exceeded; use --id for individual feeds')
  for(const feed of ids) {
    try {console.log(JSON.stringify({id:feed,...await syncFeed(p,feed)}))}
    catch {console.error(JSON.stringify({id:feed,error:'Synchronization failed'}));process.exitCode=1}
  }
} finally {await p.destroy();await p.db.pool.end()}
