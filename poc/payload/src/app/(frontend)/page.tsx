import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@/payload.config'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const payload = await getPayload({ config })
  const providers = await payload.find({ collection: 'providers', overrideAccess: false, depth: 0, limit: 20 })
  const resources = await payload.find({ collection: 'resources', overrideAccess: false, depth: 0, limit: 20 })
  return (
    <main style={{maxWidth: 920, margin: '3rem auto', padding: '1rem', fontFamily: 'system-ui'}}>
      <h1>콘텐츠 리소스 연결 플랫폼</h1>
      <p>공개 사업자 및 콘텐츠 목록 (설치 검증용)</p>
      <Link href="/admin">콘텐츠 사업자·운영자 로그인</Link>
      <h2>콘텐츠 사업자</h2>
      {providers.docs.map(p => <section key={p.id}><h3>{p.name}</h3><p>{p.description}</p><a href={/^https?:\/\//.test(p.officialUrl) ? p.officialUrl : '#'}>공식 사이트</a></section>)}
      <h2>콘텐츠 리소스</h2>
      {resources.docs.map(r => <section key={r.id}><h3>{r.title}</h3><p>{r.description} · {r.accessCondition}</p><a href={r.sourceUrl}>원본 자료</a></section>)}
    </main>
  )
}
