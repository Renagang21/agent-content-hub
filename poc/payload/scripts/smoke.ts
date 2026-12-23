import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'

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
let checks = 0
function pass(label: string) { checks++; console.log('PASS', label) }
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
  // Use the command-line NODE_ENV=development for POC schema sync.
  const { getPayload } = await import('payload')
  const { default: config } = await import('../src/payload.config')
  payload = await getPayload({ config })
  const p = payload
  pass('Payload initialization and schema creation')
  // Only fixture setup is privileged. Business-path checks below explicitly enable access control.
  const operator = await p.create({ collection:'users', data:{ email:'operator@example.test', password:accountPassword, role:'operator' }, overrideAccess:true })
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
  if (process.argv.includes('--http')) {
    await p.update({ collection:'providers', id:providerA.id, data:{ status:'approved' }, user:operator, overrideAccess:false })
    const webPort = Number(process.env.ACH_WEB_PORT || 3013)
    const base = `http://127.0.0.1:${webPort}`
    const logs: string[] = []
    web = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(webPort)], { stdio:['ignore','pipe','pipe'], env:process.env })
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
      assert.ok((await loginResponse.json()).token)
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
    } catch (error) {
      console.error('Next dev log tail:', logs.join('').slice(-6000))
      throw error
    }
  }
  console.log(`RESULT: ${checks} checks passed`)
} finally {
  if (web && web.exitCode === null) {
    const closed = once(web, 'exit')
    web.kill('SIGTERM')
    await Promise.race([closed, delay(5000)])
    if (web.exitCode === null) web.kill('SIGKILL')
  }
  if (payload) {
    await payload.destroy()
    // Payload's adapter destroy clears schema state; explicitly drain this POC's pool.
    await payload.db.pool.end()
  }
  if (started) await db.stop()
  await rm(dir, { recursive:true, force:true })
}
