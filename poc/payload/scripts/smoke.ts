import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { createHmac, randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'

const production = process.argv.includes('--production')
if (production) Object.assign(process.env, {NODE_ENV:'production'})
const dir = await mkdtemp(join(tmpdir(), 'ach-poc-pg-'))
const password = randomBytes(24).toString('hex')
const port = Number(process.env.ACH_POC_PORT || 55433)
const db = new EmbeddedPostgres({
  databaseDir: join(dir, 'data'), user: 'ach', password, port,
  persistent: false, autoRehydrateSymlinks: true,
  postgresFlags: ['-h', '127.0.0.1', '-c', 'unix_socket_directories='],
  onLog: () => undefined,
})
let payload: Awaited<ReturnType<typeof import('payload')['getPayload']>> | undefined
let started = false
let web: ChildProcess | undefined
let proxy: Server | undefined
let checks = 0
function pass(label: string) { checks++; console.log('PASS', label) }
async function runChild(args: string[], extraEnv: Record<string,string> = {}) {
  const child = spawn(process.execPath, args, { stdio:['ignore','inherit','inherit'], env:{...process.env,...extraEnv} })
  const [code] = await once(child, 'exit')
  assert.equal(code, 0, `Child process failed: ${args.join(' ')}`)
}
async function rejects(label: string, fn: () => Promise<unknown>) {
  await assert.rejects(fn)
  pass(label)
}
const accountPassword = randomBytes(20).toString('hex')
try {
  await db.initialise()
  await db.start()
  started = true
  await db.createDatabase('ach_poc')
  const client = db.getPgClient()
  await client.connect()
  console.log('PostgreSQL:', (await client.query('SELECT version() AS version')).rows[0].version)
  await client.end()
  pass('native PostgreSQL boot, connection')
  process.env.DATABASE_URL = `postgres://ach:${password}@127.0.0.1:${port}/ach_poc`
  process.env.PAYLOAD_SECRET = randomBytes(32).toString('hex')
  process.env.NEXT_TELEMETRY_DISABLED = '1'
  process.env.SOURCEZIO_ENABLE_RSS_FETCH = 'false'
  if (production) {
    // All child processes inherit the freshly-created loopback test database only.
    // Use an exact simulated HTTPS origin; no request leaves loopback.
    process.env.ACH_PUBLIC_ORIGIN = 'https://sourcezio.test'
    await runChild(['node_modules/payload/bin.js','migrate'])
    pass('initial production database migration succeeds')
    await runChild(['node_modules/payload/bin.js','migrate'])
    pass('production migration rerun is idempotent')
    await runChild(['--import','tsx','scripts/bootstrap.ts'], {ACH_OPERATOR_EMAIL:'operator@example.test',ACH_OPERATOR_PASSWORD:accountPassword})
    pass('production operator bootstrap succeeds before web startup')
  }
  // Development uses schema sync; production uses the checked-in migration.
  const { getPayload } = await import('payload')
  const { default: config } = await import('../src/payload.config')
  payload = await getPayload({ config })
  const p = payload
  pass('Payload initialization and schema creation')
  // Only fixture setup is privileged. Business-path checks below explicitly enable access control.
  const operator = production ? (await p.find({collection:'users',where:{email:{equals:'operator@example.test'}},overrideAccess:true})).docs[0] : await p.create({ collection:'users', data:{ email:'operator@example.test', password:accountPassword, role:'operator' }, overrideAccess:true })
  const providerA = await p.create({ collection:'providers', data:{ name:'Example News A', description:'Example publisher', officialUrl:'https://example.com/a', category:'news', status:'approved' }, user:operator, overrideAccess:false })
  const providerB = await p.create({ collection:'providers', data:{ name:'Example Education B', description:'Example provider', officialUrl:'https://example.com/b', category:'education', status:'approved' }, user:operator, overrideAccess:false })
  const a = await p.create({ collection:'users', data:{ email:'a@example.test', password:accountPassword, role:'provider', provider:providerA.id }, user:operator, overrideAccess:false })
  const b = await p.create({ collection:'users', data:{ email:'b@example.test', password:accountPassword, role:'provider', provider:providerB.id }, user:operator, overrideAccess:false })
  const auth = await p.login({ collection:'users', data:{ email:a.email, password:accountPassword } })
  assert.equal(auth.user?.id, a.id)
  assert.ok(auth.token)
  pass('operator provisioning and provider password login')
  await rejects('anonymous account creation blocked', () => p.create({ collection:'users', data:{ email:'anonymous@example.test', password:accountPassword, role:'provider' }, overrideAccess:false }))
  const create = (user: typeof a, title: string, status: 'draft'|'published') => p.create({
    collection:'resources', data:{ title, description:'Test metadata only', type:'article', language:'ko', sourceUrl:'https://example.com/source', accessCondition:'free', status, provider:(user.provider as number) }, user, overrideAccess:false,
  })
  const publicA = await create(a, 'Published A', 'published')
  const privateA = await create(a, 'Draft A', 'draft')
  const privateB = await create(b, 'Draft B', 'draft')
  pass('provider resources created')
  const publicResults = await p.find({ collection:'resources', depth:0, overrideAccess:false })
  assert.deepEqual(publicResults.docs.map(d => d.id), [publicA.id])
  pass('anonymous resource listing only published, approved')
  const publicProviders = await p.find({ collection:'providers', depth:0, overrideAccess:false })
  assert.equal(publicProviders.totalDocs, 2)
  pass('anonymous provider listing')
  const aResults = await p.find({ collection:'resources', depth:0, overrideAccess:false, user:a })
  assert.ok(aResults.docs.some(d => d.id === privateA.id))
  assert.ok(!aResults.docs.some(d => d.id === privateB.id))
  pass('provider A cannot see provider B draft')
  await rejects('provider A cannot read provider B draft by ID', () => p.findByID({ collection:'resources', id:privateB.id, overrideAccess:false, user:a }))
  await rejects('provider A cannot update provider B draft', () => p.update({ collection:'resources', id:privateB.id, data:{ title:'unauthorized' }, overrideAccess:false, user:a }))
  await rejects('provider A cannot create for provider B', () => p.create({ collection:'resources', data:{ title:'Invalid', description:'Invalid', type:'article', language:'ko', sourceUrl:'https://example.com', accessCondition:'free', status:'published', provider:providerB.id }, user:a, overrideAccess:false }))
  await rejects('anonymous resource write blocked', () => p.create({ collection:'resources', data:{ title:'Invalid', description:'Invalid', type:'article', language:'ko', sourceUrl:'https://example.com', accessCondition:'free', status:'published', provider:providerA.id }, overrideAccess:false }))
  await p.update({ collection:'users', id:a.id, data:{ role:'operator', provider:providerB.id }, user:a, overrideAccess:false })
  const aAfter = await p.findByID({ collection:'users', id:a.id, user:operator, overrideAccess:false, depth:0 })
  assert.equal(aAfter.role, 'provider')
  assert.equal(aAfter.provider, providerA.id)
  pass('provider cannot escalate role or change organization')
  await p.update({ collection:'resources', id:publicA.id, data:{ status:'withdrawn' }, user:a, overrideAccess:false })
  assert.equal((await p.find({ collection:'resources', overrideAccess:false })).totalDocs, 0)
  pass('withdrawn resource removed from anonymous listing')
  const newPublic = await create(a, 'Second A', 'published')
  await p.update({ collection:'providers', id:providerA.id, data:{ status:'disabled' }, user:operator, overrideAccess:false })
  assert.ok(!(await p.find({ collection:'resources', overrideAccess:false })).docs.some(d => d.id === newPublic.id))
  pass('disabled provider resources no longer publicly visible')
  await rejects('disabled provider cannot create resource', () => create(a, 'Blocked', 'published'))
  await rejects('disabled provider cannot update resource', () => p.update({ collection:'resources', id:newPublic.id, data:{title:'Blocked'}, user:a, overrideAccess:false }))
  const { registerProvider } = await import('../src/lib/registration')
  const application = {name:'Applicant News',description:'Test pending business',officialUrl:'https://example.com/applicant',category:'news',email:'applicant@example.test',password:accountPassword}
  const pending = await registerProvider(p, application)
  assert.equal(pending.status,'pending')
  const applicant = (await p.find({collection:'users',where:{email:{equals:application.email}},depth:0,overrideAccess:true})).docs[0]
  assert.equal(applicant.role,'provider')
  assert.equal((await p.findByID({collection:'providers',id:applicant.provider as number,overrideAccess:true})).status,'pending')
  pass('business registration creates pending provider and account')
  const before = (await p.count({collection:'providers',overrideAccess:true})).totalDocs
  await rejects('duplicate email registration rejected', () => registerProvider(p,{...application,name:'Duplicate applicant'}))
  assert.equal((await p.count({collection:'providers',overrideAccess:true})).totalDocs,before)
  pass('duplicate transaction rolls back provider record')
  await rejects('registration rejects client-controlled role', () => registerProvider(p,{...application,role:'operator'}))
  await rejects('registration rejects non-HTTPS website', () => registerProvider(p,{...application,officialUrl:'javascript:alert(1)'}))
  assert.ok((await p.login({ collection:'users',data:{email:applicant.email,password:accountPassword} })).token)
  pass('pending applicant can log in')
  await rejects('pending provider cannot create resource', () => create(applicant,'Blocked','published'))
  await p.update({collection:'providers',id:applicant.provider as number,user:applicant,overrideAccess:false,data:{status:'approved'}})
  assert.equal((await p.findByID({collection:'providers',id:applicant.provider as number,overrideAccess:true})).status,'pending')
  pass('applicant cannot approve own account')
  const { searchProviders, searchResources, getPublicResource, getPublicProvider } = await import('../src/lib/discovery')
  assert.equal(await getPublicProvider(p,{id:applicant.provider}),null)
  assert.equal(await getPublicResource(p,{id:newPublic.id}),null)
  assert.equal((await searchResources(p,{})).total,0)
  pass('discovery excludes pending and disabled records')
  await p.update({collection:'providers',id:applicant.provider as number,user:operator,overrideAccess:false,data:{status:'approved'}})
  const applicantResource = await create(applicant,'Applicant Public Article','published')
  assert.equal((await searchResources(p,{q:'Applicant Public',providerId:applicant.provider,language:'ko',type:'article'})).items[0].id,applicantResource.id)
  assert.equal((await searchProviders(p,{q:'Applicant',category:'news'})).items[0].id,applicant.provider)
  pass('approved applicant can publish and public search filters work')
  await rejects('public search rejects arbitrary where filters',()=>searchResources(p,{where:{status:{equals:'draft'}}}))
  await p.update({collection:'resources',id:applicantResource.id,data:{status:'withdrawn'},user:applicant,overrideAccess:false})
  console.log('Creating operator-managed MCP technical key')
  const {issueAgentKey,validAgentKey}=await import('../src/mcp/keys')
  const key=await issueAgentKey(p,operator,{label:'POC technical key'})
  const apiKey=key.token
  const keyIndex = createHmac('sha256',p.secret).update(apiKey).digest('hex')
  assert.equal((await p.count({collection:'agent-keys',where:{digest:{equals:keyIndex}},overrideAccess:true})).totalDocs,1)
  assert.ok(await validAgentKey(p,'Bearer '+apiKey))
  const visible=await p.findByID({collection:'agent-keys',id:key.id,user:operator,overrideAccess:false})
  assert.equal(visible.digest,undefined)
  assert.ok(!JSON.stringify(visible).includes(apiKey))
  pass('operator issues non-user technical key; secret and digest are not in key listing')
  await rejects('provider cannot issue MCP keys',()=>issueAgentKey(p,a,{label:'blocked'}))
  await rejects('operator cannot mint a key by bypassing issuer',()=>p.create({collection:'agent-keys',data:{label:'blocked',enabled:true,digest:keyIndex,expiresAt:new Date().toISOString()},user:operator,overrideAccess:false}))
  const expired=await issueAgentKey(p,operator,{label:'Expired fixture'})
  await p.update({collection:'agent-keys',id:expired.id,data:{expiresAt:new Date(Date.now()-1000).toISOString()},overrideAccess:true})
  assert.equal(await validAgentKey(p,'Bearer '+expired.token),false)
  pass('expired technical key rejected')
  const {readBoundedJson}=await import('../src/lib/http-input')
  const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('x'.repeat(17000)));controller.close()}})
  await assert.rejects(()=>readBoundedJson({headers:new Headers({'Content-Type':'application/json'}),body:stream},16000),{status:413})
  pass('chunked body limit enforced without content-length')
  const {verifyFeedIngestion}=await import('./feed-tests')
  const feedFixture=await verifyFeedIngestion(p,operator,applicant,b,pass)
  if (process.argv.includes('--http') || production) {
    await p.update({ collection:'providers', id:providerA.id, data:{ status:'approved' }, user:operator, overrideAccess:false })
    const webPort = Number(process.env.ACH_WEB_PORT || 3013)
    const base = `http://127.0.0.1:${webPort}`
    const logs: string[] = []
    let mcpBase = base
    if (production) {
      // Simulate the intended reverse proxy Host on loopback, using raw HTTP.
      // Fetch may discard caller-supplied Host, so do not rely on that behavior.
      proxy = createServer((incoming, outgoing) => {
        const upstream = request({hostname:'127.0.0.1',port:webPort,path:incoming.url,method:incoming.method,
          headers:{...incoming.headers,host:'sourcezio.test','x-forwarded-host':'sourcezio.test','x-forwarded-proto':'https'}}, response => {
          outgoing.writeHead(response.statusCode ?? 502,response.headers)
          response.pipe(outgoing)
        })
        upstream.on('error',()=>{outgoing.statusCode=502;outgoing.end()})
        incoming.pipe(upstream)
      })
      proxy.listen(0,'127.0.0.1')
      await once(proxy,'listening')
      mcpBase = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
    }
    web = spawn(process.execPath, ['node_modules/next/dist/bin/next', ...(production ? ['start'] : ['dev','--webpack']), '--hostname', '127.0.0.1', '--port', String(webPort)], { stdio:['ignore','pipe','pipe'], env:process.env })
    web.stdout?.on('data', d => { logs.push(String(d)); if (logs.length > 30) logs.shift() })
    web.stderr?.on('data', d => { logs.push(String(d)); if (logs.length > 30) logs.shift() })
    try {
      let ready = false
      for (let i=0;i<25;i++) {
        if (web.exitCode !== null) break
        try {
          const health = await fetch(base + '/api/providers?depth=0', {signal:AbortSignal.timeout(5000)})
          if (health.ok) { ready = true; break }
        } catch {}
        await delay(1000)
      }
      assert.ok(ready, 'Next server did not become ready')
      const response = await fetch(base + '/api/resources?depth=0')
      assert.equal(response.status, 200)
      const found = await response.json()
      assert.deepEqual(found.docs.map((d:{id:number})=>d.id), [newPublic.id])
      pass('public REST only returns published resource')
      const loginResponse = await fetch(base + '/api/users/login', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:a.email, password:accountPassword}) })
      assert.equal(loginResponse.status, 200)
      const providerToken=(await loginResponse.json()).token
      assert.ok(providerToken)
      pass('provider login through REST endpoint')
      const admin = await fetch(base + '/admin/login', { signal: AbortSignal.timeout(45000) })
      assert.equal(admin.status, 200)
      assert.match(await admin.text(), /log in|login|email|payload/i)
      pass('Payload admin login page HTTP 200')
      const publicPage = await fetch(base + '/', { signal: AbortSignal.timeout(45000) })
      assert.equal(publicPage.status, 200)
      const html = await publicPage.text()
      assert.match(html, /Second A/)
      assert.doesNotMatch(html, /Draft B/)
      pass('public page renders approved resource only')
      const registrationPage = await fetch(base+'/register')
      assert.equal(registrationPage.status,200)
      assert.match(await registrationPage.text(),/콘텐츠 사업자 가입 신청/)
      pass('provider self-registration page HTTP 200')
      const registerResponse = await fetch(base+'/api/provider-registration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...application,name:'HTTP Applicant',email:'http@example.test'})})
      assert.equal(registerResponse.status,201)
      assert.deepEqual(await registerResponse.json(),{status:'pending'})
      pass('business application via HTTP endpoint')
      const httpDuplicate = await fetch(base+'/api/provider-registration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...application,name:'HTTP Applicant',email:'http@example.test'})})
      assert.equal(httpDuplicate.status,409)
      pass('duplicate HTTP application rejected')
      const list = await fetch(base+'/api/discovery/resources?q=Second&language=ko')
      assert.equal(list.status,200)
      assert.deepEqual((await list.json()).items.map((item:{id:number})=>item.id),[newPublic.id])
      const privateItem = await fetch(base+'/api/discovery/resource?id='+privateB.id)
      assert.equal(privateItem.status,404)
      const invalid = await fetch(base+'/api/discovery/resources?limit=1000')
      assert.equal(invalid.status,400)
      pass('discovery HTTP search, hidden detail and query bounds')
      const homeSearch = await fetch(base+'/?q=nonexistent')
      assert.doesNotMatch(await homeSearch.text(),/Second A/)
      pass('public website search excludes nonmatching items')
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
      const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
      async function mcpClient(apiKey?:string) {
        const transport = new StreamableHTTPClientTransport(new URL(mcpBase+'/api/mcp'),{requestInit:{headers:apiKey ? {Authorization:'Bearer '+apiKey} : {}}})
        const client = new Client({name:'ach-smoke',version:'1.0.0'})
        try { await client.connect(transport); return client } catch(error) { await client.close(); throw error }
      }
      const operatorLogin=await fetch(base+'/api/users/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:operator.email,password:accountPassword})})
      const operatorToken=(await operatorLogin.json()).token
      assert.ok(operatorToken)
      const issueHttp=async(token:string)=>fetch(base+'/api/agent-key-issue',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'JWT '+token},body:JSON.stringify({label:'HTTP issuance'})})
      assert.equal((await issueHttp(providerToken)).status,403)
      const issued=await issueHttp(operatorToken)
      assert.equal(issued.status,201)
      const issuedKey=await issued.json()
      assert.ok(await validAgentKey(p,'Bearer '+issuedKey.token))
      pass('operator-only key issuance through actual authenticated HTTP')
      const triggerFeed=async(token?:string)=>fetch(base+'/api/feed-sync',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'JWT '+token}:{})},body:JSON.stringify({id:feedFixture.feedId})})
      assert.equal((await triggerFeed()).status,403)
      assert.equal((await triggerFeed(providerToken)).status,403)
      assert.equal((await triggerFeed(operatorToken)).status,503)
      pass('RSS sync endpoint only accepts operator and is disabled without explicit network opt-in')
      const feedRead=await fetch(base+'/api/feed-sources')
      assert.ok([401,403,404].includes(feedRead.status),'Anonymous feed listing should be denied')
      pass('feed settings are not exposed through public REST')
      const feedRequest=await fetch(base+'/api/feed-sources',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'JWT '+providerToken},body:JSON.stringify({feedUrl:'https://feeds.example.com/http-fixture',consent:true,status:'approved',publishAutomatically:true,allowShortDescription:false,defaultAccessCondition:'unknown',language:'ko'})})
      assert.equal(feedRequest.status,201)
      const httpFeed=(await feedRequest.json()).doc
      assert.equal(httpFeed.status,'pending')
      assert.equal(httpFeed.articleOrigin,'https://example.com')
      assert.equal(typeof httpFeed.provider==='object'?httpFeed.provider.id:httpFeed.provider,providerA.id)
      pass('provider registers RSS feed over authenticated HTTP without second metadata form or operator status')
      const feedAdmin=await fetch(base+'/admin/collections/feed-sources/create',{headers:{Cookie:'payload-token='+providerToken},redirect:'manual',signal:AbortSignal.timeout(45000)})
      assert.equal(feedAdmin.status,200)
      assert.match(await feedAdmin.text(),/RSS 주소|기사 자동 연동/)
      pass('authenticated provider RSS admin form renders')


      const evilOrigin=await fetch(mcpBase+'/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+apiKey,Origin:'https://untrusted.example'},body:'{}'})
      assert.equal(evilOrigin.status,403)
      pass('MCP rejects foreign browser Origin')
      const oversized=await fetch(mcpBase+'/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+apiKey},body:JSON.stringify({data:'x'.repeat(33000)})})
      assert.equal(oversized.status,413)
      pass('MCP rejects oversized request before validation')
      await rejects('MCP without technical key rejected',()=>mcpClient())
      await rejects('MCP with invalid technical key rejected',()=>mcpClient('invalid-key'))
      const client = await mcpClient(apiKey)
      try {
        const listed = (await client.listTools()).tools
        assert.ok(listed.every(t=>t.annotations?.readOnlyHint===true && t.annotations?.destructiveHint===false))
        const tools = listed.map(t=>t.name).sort()
        assert.deepEqual(tools,['get_provider','get_resource','search_providers','search_resources'])
        pass('real MCP protocol exposes exactly four read-only tools')
        async function call(name:string,args:Record<string,unknown>) {
          const result = await client.callTool({name,arguments:args})
          assert.equal(result.isError === true,false)
          const content = result.content as Array<{type:string,text:string}>
          return JSON.parse(content[0].text)
        }
        assert.deepEqual((await call('search_resources',{q:'Second',providerId:providerA.id})).items.map((item:{id:number})=>item.id),[newPublic.id])
        assert.equal((await call('get_provider',{id:providerA.id})).name,providerA.name)
        assert.equal((await call('search_providers',{category:'education'})).items[0].id,providerB.id)
        assert.equal((await call('get_resource',{id:newPublic.id})).sourceUrl,newPublic.sourceUrl)
        pass('all four MCP tools return projected public data')
        assert.equal(await call('get_resource',{id:privateA.id}),null)
        assert.equal(await call('get_resource',{id:privateB.id}),null)
        pass('technical key cannot retrieve drafts')
        await p.update({collection:'feed-sources',id:feedFixture.feedId,data:{status:'approved'},user:operator,overrideAccess:false})
        try {
          const item=await call('get_resource',{id:feedFixture.publishedId})
          assert.ok(item)
          assert.equal(item.description,null)
          assert.ok(!('sourceFeed' in item))
          assert.equal((await call('search_resources',{q:'RSS 긴 본문 기사'})).items[0].id,feedFixture.publishedId)
          assert.equal(await call('get_resource',{id:feedFixture.draftId}),null)
          assert.equal(await call('get_resource',{id:feedFixture.withdrawnId}),null)
          const publicRss=await fetch(base+'/api/discovery/resource?id='+feedFixture.publishedId)
          assert.equal(publicRss.status,200)
          assert.equal((await publicRss.json()).description,null)
          pass('unchanged four MCP tools and REST serve approved RSS metadata but not drafts or withdrawn articles')
          await p.update({collection:'feed-sources',id:feedFixture.feedId,data:{consent:false},overrideAccess:true})
          assert.equal(await call('get_resource',{id:feedFixture.publishedId}),null)
          assert.equal((await fetch(base+'/api/discovery/resource?id='+feedFixture.publishedId)).status,404)
          pass('revoked RSS feed disappears immediately from HTTP discovery and MCP')
        } finally {
          await p.update({collection:'feed-sources',id:feedFixture.feedId,data:{status:'disabled'},user:operator,overrideAccess:false})
        }

      } finally { await client.close() }
      const keyAttack = await fetch(base+'/api/users/'+operator.id,{headers:{Authorization:'Bearer '+apiKey}})
      assert.ok([401,403,404].includes(keyAttack.status), 'MCP key accessed private user: '+keyAttack.status)
      pass('technical key cannot read operator user record through REST')
      await p.update({collection:'agent-keys',id:key.id,data:{enabled:false},overrideAccess:false,user:operator})
      await rejects('revoked MCP key rejected',()=>mcpClient(apiKey))

    } catch (error) {
      console.error('Next server log tail:', logs.join('').slice(-6000))
      throw error
    }
  }
  console.log(`RESULT: ${checks} checks passed`)
} catch(error) {
  console.error('SMOKE FAILURE:', error instanceof Error ? error.message : String(error))
  if(error instanceof Error) console.error(error.stack?.split('\n').slice(0,7).join('\n'))
  process.exitCode=1
} finally {
  if (proxy) { proxy.closeAllConnections(); await new Promise<void>(resolve=>proxy?.close(()=>resolve())) }
  if (web && web.exitCode === null && web.signalCode === null) {
    const closed = once(web, 'exit')
    web.kill('SIGTERM')
    await Promise.race([closed, delay(5000)])
    if (web.exitCode === null && web.signalCode === null) {
      web.kill('SIGKILL')
      await closed
    }
  }
  if (payload) {
    await payload.destroy()
    // Payload's adapter destroy clears schema state; explicitly drain this POC's pool.
    await payload.db.pool.end()
  }
  if (started) await db.stop()
  await rm(dir, { recursive:true, force:true })
}
