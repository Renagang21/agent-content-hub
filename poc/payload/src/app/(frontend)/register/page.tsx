'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'

export default function RegistrationPage() {
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [done,setDone] = useState(false)
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/provider-registration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))})
      if (response.status === 201) { setDone(true); setMessage('가입 신청을 접수했습니다. 운영자가 확인한 뒤 콘텐츠 등록을 할 수 있습니다.') }
      else setMessage('가입 신청을 처리하지 못했습니다. 입력 내용을 확인하거나 운영자에게 문의하세요.')
    } catch { setMessage('연결이 원활하지 않습니다. 다시 시도하세요.') }
    finally { setBusy(false) }
  }
  return <main className="container narrow">
    <Link href="/">← 공개 검색</Link>
    <h1>콘텐츠 사업자 가입 신청</h1>
    <p>언론사, 출판사, 교육기관 등 콘텐츠를 제공하는 사업자를 위한 계정입니다.</p>
    {done ? <section><p role="status">{message}</p><Link href="/admin">로그인</Link></section> :
      <form className="registration" onSubmit={submit}>
        <label>사업자명<input name="name" required minLength={2} maxLength={150}/></label>
        <label>사업자 소개<textarea name="description" required minLength={5} maxLength={2000}/></label>
        <label>공식 웹사이트<input name="officialUrl" type="url" placeholder="https://example.com" required maxLength={2048}/></label>
        <label>분류<select name="category"><option value="news">언론·출판</option><option value="education">교육</option><option value="media">미디어</option><option value="other">기타</option></select></label>
        <label>담당자 이메일<input name="email" type="email" required maxLength={254} autoComplete="email"/></label>
        <label>비밀번호<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/><small>12자 이상</small></label>
        <button disabled={busy}>{busy ? '신청 중…' : '가입 신청'}</button>
        {message && <p role="alert">{message}</p>}
      </form>}
  </main>
}
