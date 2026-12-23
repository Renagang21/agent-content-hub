import React from 'react'
import './styles.css'

export const metadata = {
  description: '콘텐츠 사업자 및 공개 리소스 발견 서비스',
  title: 'Agent Content Hub POC',
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props

  return (
    <html lang="ko">
      <body>
        {children}
      </body>
    </html>
  )
}
