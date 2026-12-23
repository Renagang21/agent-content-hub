import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { searchProviders, searchResources } from '@/lib/discovery'

export const dynamic = 'force-dynamic'

export default async function HomePage({ searchParams }: {searchParams:Promise<{q?:string|string[]}>}) {
  const payload = await getPayload({ config })
  const raw = (await searchParams).q
  const q = typeof raw === 'string' ? raw.slice(0,150).trim() : ''
  const [providers,resources] = await Promise.all([searchProviders(payload,{q}),searchResources(payload,{q})])
  return <main className="container">
    <nav><Link href="/">SourceZio</Link><div><Link href="/register">사업자 가입</Link><Link href="/admin">로그인</Link></div></nav>
    <header><h1>콘텐츠와 정보 제공자를 찾아보세요</h1><p>공개된 콘텐츠의 원본 출처와 이용 조건을 확인할 수 있습니다.</p></header>
    <form className="search"><input type="search" name="q" aria-label="검색어" placeholder="사업자명, 콘텐츠 제목, 설명" defaultValue={q}/><button>검색</button></form>
    <h2>콘텐츠 사업자 ({providers.total})</h2>
    {!providers.items.length && <p>해당 사업자가 없습니다.</p>}
    {providers.items.map(p => <section key={p.id}><h3>{p.name}</h3><p>{p.description}</p><a href={p.officialUrl}>공식 사이트</a></section>)}
    <h2>콘텐츠 리소스 ({resources.total})</h2>
    {!resources.items.length && <p>해당 콘텐츠가 없습니다.</p>}
    {resources.items.map(r => <section key={r.id}><h3>{r.title}</h3>{r.description && <p>{r.description}</p>}<p>{r.provider.name} · {({free:'공개',paid:'유료',members:'회원 전용',inquiry:'문의',unknown:'이용 조건 미확인'})[r.accessCondition]}{r.sourcePublishedAt ? ' · '+r.sourcePublishedAt.slice(0,10) : ''}</p><a href={r.sourceUrl}>원문 보기</a></section>)}
  </main>
}
