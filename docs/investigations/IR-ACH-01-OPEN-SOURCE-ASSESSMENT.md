# IR-ACH-01 — 콘텐츠 리소스 연결 플랫폼 오픈소스 조사

- 기준일: 2026-12-23
- 저장소: Renagang21/agent-content-hub
- 상태: 1차 공식 문서·공개 소스 검토 완료 / 설치 실증 대기
- 결론: Payload CMS 우선 채택 후보, 실제 설치·버전/라이선스 및 권한/검색/MCP 시험 통과를 조건으로 확정
- 범위: 조사 문서 작성만 수행. 애플리케이션 코드, 운영 DB, O4O 저장소 변경 및 배포 없음.

## 1. 판단 기준

사업자는 자기 전문 분야와 콘텐츠 리소스 메타데이터를 등록한다. 외부 AI 에이전트는 목적에 맞는 사업자·콘텐츠를 검색해 출처, 이용 조건, 공식 원본 경로를 반환한다. 초기에는 콘텐츠 원본 보관, 자체 결제·정산, 자동 생성, 대규모 크롤링을 하지 않는다.

1. 원본 참조 중심 콘텐츠 모델 및 자동 관리자
2. 사업자별 다중 사용자와 데이터 격리
3. 공개 검색과 비공개 자료 보호
4. 에이전트 전용 API/MCP 구현 용이성
5. 상용 서비스 도입에 적합한 라이선스 및 검색/운영 비용
6. 설치·업데이트 및 테스트의 단순성
7. O4O 업무와 독립된 운영, 불필요한 기술/기능 확대 금지

## 2. 후보 비교

| 후보 | 확인된 기능/상태 | 판단 |
|---|---|---|
| Payload CMS | TypeScript/Next.js 기반. 관리자, 인증, 접근제어, REST/GraphQL, 관계형 DB 어댑터. 공식 multi-tenant, search, MCP 플러그인. 핵심 및 확인된 MCP 패키지 MIT. | 1순위. 독립 서비스로 설치 실증. |
| Strapi | 콘텐츠 모델, 관리 화면, 역할별 API 권한. Community Edition MIT, EE 별도 조건. | 2순위 대안. 사업자 포털/범위 격리 구현 부담 확인 필요. |
| CKAN | 조직·데이터셋·리소스 목록과 조회/검색 API. AGPL v3 계열, Python 및 Solr 검색 구성. | 직접 채택 보류. 리소스 분류/카탈로그 설계 참고. |
| 공식 MCP TypeScript SDK | MCP 서버/클라이언트, tools/resources, HTTP 전송 등 라이브러리. 공식 저장소의 현재 README는 신규 기여 Apache-2.0, 기존 코드 MIT라고 명시. 버전별 실제 라이선스 재검토. | Payload MCP 플러그인에 부족한 공개 검색/인증 호환이 있을 때 얇은 어댑터 구현. |
| MCP Registry | MCP 서버 메타데이터 등록 및 발견 API. 프리뷰 상태, 공식 코드는 셀프호스팅을 대상으로 하지 않음. 콘텐츠 카탈로그 자체는 아님. | 구조·공개 MCP 인입 경로 참고. 직접 포크·도입하지 않음. |

위 판단은 문서·소스 라이선스 근거의 기능 적합성 비교이며, 실제 대상 패키지의 설치·성능·보안 합격을 의미하지 않는다. 다른 오픈소스 후보를 무한정 늘리지 않는다.

## 3. Payload CMS가 적합한 이유

### A. 기존 기능과 신규 작업

| 요구 | Payload 활용 | 신규 구현/설정 |
|---|---|---|
| 가입 및 인증 | 인증 컬렉션, 기본 관리자 | 사업자 승인 흐름과 역할 |
| 사업자 프로필 | 구조화 컬렉션, 관리자 자동 생성 | 전문 분야·공식 URL·공개 상태 |
| 사업자별 작업공간 | multi-tenant 플러그인 | tenant 모델, 사업자 소유권, 공개 읽기 예외 설계 및 격리 시험 |
| 콘텐츠 등록 | 컬렉션, 관계, 자동 관리 UI/API | 리소스 제목, 유형, 출처, 접근 조건, 검증 상태 |
| 검색 | 기본 필터, search 플러그인 후보 | 검색 의도/태그/언어/이용 조건 매핑, 공개 상태 확인, 중복 제거 |
| 일반 웹 공개 | Next.js와 REST API | 사업자 소개·리소스 목록/상세·기계 판독형 JSON |
| 에이전트 MCP | 공식 MCP 플러그인, 사용자 정의 도구 | 조회 전용 5개 도구, 결과 DTO, 클라이언트 인증 호환 검증 |
| 운영 관리 | 자동 관리자 및 접근제어 | 승인/숨김/신고/정정, 최소 이벤트 기록 |
| 외부 데이터 등록 | 기본 API | CSV 일괄 등록(최소 범위), 향후 연동 확장 |

핵심: CMS 코어를 직접 수정(포크)하기보다 공식 패키지와 프로젝트 자체 설정, 컬렉션, API 어댑터를 이용한다. Next.js와 PostgreSQL 조합을 우선 실증하고, 기존 O4O 코드/DB는 변경하지 않는다.

### B. 중요한 기술 사항

- Payload multi-tenant 플러그인은 테넌트 필드, 목록 필터, 소속되지 않은 테넌트에 대한 쓰기 제한을 지원한다. 이 기능이 공개 읽기/비공개 읽기 분리까지 자동으로 우리 요구에 맞게 처리하는 것은 아니므로 테넌트 및 역할별 테스트가 필수다. 테넌트 삭제 시 연관 레코드 정리 기본 옵션을 검토하고, 1차에는 삭제 대신 비공개/중지와 명시적 운영자 처리 우선.
- MCP 플러그인은 API 키 Bearer 인증을 모든 요청에 요구한다고 공식 문서에 명시한다. 컬렉션별 find/create/update/delete 및 별도의 사용자 정의 도구를 제어할 수 있다. 첫 실증은 find 및 공개 검색 도구만 활성화한다. 사용자/관리자 키를 외부 에이전트에 공용으로 배포하지 않는다.
- 외부 플랫폼마다 MCP API 키/인증 방식 지원 차이가 있을 수 있다. 이 플러그인을 바로 모든 에이전트에 연결할 수 있다고 가정하지 않는다. 직접 연결 시험과 공식 앱 등록/심사를 구분한다.
- Payload Local API는 기본적으로 접근제어를 건너뛰는 옵션이 켜져 있으므로 외부 요청 경로에서는 overrideAccess: false와 적절한 요청/사용자 컨텍스트를 강제한다. 공개 정책·최소 반환 필드·관계 누출 여부 및 조회전용 제약을 테스트한다.
- Search 플러그인은 별도 색인 컬렉션을 관리한다. 1차는 기본 검색부터 시작하고 검색 품질·데이터 규모에 따라 채택한다. 색인 비공개/철회/삭제 후 잔존 여부와 읽기 접근제어를 별도로 검증한다. 검색 레코드에서 비공개 정보가 노출되지 않도록 한다.
- PostgreSQL 어댑터는 Drizzle과 마이그레이션 기능을 제공한다. 개발 격리 DB와 운영 DB를 분리하고, 운영에서 자동 스키마 변경하지 않는다.
- 공식 릴리스 화면에 3.x 버전과 4.x beta가 함께 존재하는 것을 확인했다. 실증은 지원되는 안정 버전 일관 고정, 호환 Node.js·Next.js·플러그인 버전 확인, lockfile 커밋, 라이선스/취약점 검사 후 채택. 최신 공식 문서의 요구사항이 실제 선택한 3.x와 같다고 가정하지 않는다.
- MIT로 확인된 코어·MCP 플러그인의 고지문을 유지하고, multi-tenant 등 추가 설치 패키지와 의존성 라이선스는 선택한 패키지 버전에서 전체 검토해야 한다.

## 4. 에이전트에 알려주는 두 경로

### 공개 발견 경로
사업자 목록·상세 페이지, 콘텐츠 목록·상세 페이지, 공개 JSON/REST 조회, sitemap, 적절한 Schema.org 메타데이터(Organization, CreativeWork 및 콘텐츠 유형별 타입; DataCatalog는 데이터셋 카탈로그에 제한 적용). 이 구조는 일반 웹 및 기계가 읽을 수 있는 공개 데이터를 제공하기 위한 것이다. 모든 LLM 또는 검색 엔진의 자동 인덱싱·노출은 보장하지 않는다.

### 연결된 에이전트의 직접 검색
MCP/REST 읽기 전용 검색 도구: search_providers, get_provider, list_provider_resources, search_resources, get_resource.
- 검색과 접근 제어 로직을 한 곳에 유지. 실제 콘텐츠 원본 URL 및 공개·유료·회원·문의·미확인 이용 조건 반환.
- 공식 MCP 플러그인으로 연동 시험. 인증/접근 제약을 충족하지 못할 때만 별도 공식 SDK 어댑터를 추가.
- 공개 검색과 사업자 내부 관리 인터페이스 분리. IP/클라이언트 단위 요청량 제한 및 입력 검증. 사업자 설명을 AI 실행 지시로 해석하지 않도록 데이터 필드 및 결과 스키마 제한.
- MCP Registry는 플랫폼의 MCP 서버 발견을 위한 별도 경로 후보다. 현재 가용성과 등록 요건을 실제 적용 시 검증한다.

## 5. 최소 데이터 모델

- tenants/providers: 사업자 표시명, 전문 분야, 공식 사이트, 검토·공개 상태
- users: 운영자/사업자 소속과 역할 (credential 및 비공개 필드 노출 금지)
- resources: 사업자 관계, 자료명, 설명, 유형, 주제/태그, 언어, 원본 URL, 이용 조건, 공개/철회 상태, 갱신 시각
- categories: 검색 분류
- 필요 시 verification records 및 최소 discovery events

콘텐츠 본문 복제·유료 파일 재배포 기능은 제외한다.

## 6. 후속 POC (WO-ACH-OSS-POC-V1)

### 구현할 최소 실증
1. 격리 개발 환경에서 안정 Payload + DB 설치, 관리자 접속.
2. 사업자 2~3개와 각 사업자 리소스 3개 이상 시험 데이터.
3. 운영자 승인 → 사업자 자체 등록 → 공개 페이지·검색 표시(Draft 및 비공개 제외) → 철회 시 검색 제거.
4. A 사업자가 B 사업자의 비공개 리소스나 계정 정보를 조회·변경하지 못하는지 API와 관리자, 관계 필드, 색인에서 시험.
5. 조회 전용 MCP 도구를 설치하고 MCP Inspector 및 지원되는 외부 에이전트 최소 한 종에서 목록/호출/원본 안내를 검증.
6. 쓰기 도구 비노출, 잘못된/누락 API 키 거절, 비공개 자료 접근 거절. 공개 REST는 공개 허용 메타데이터만.
7. Build, 테스트, DB 마이그레이션/재시작, 버전 및 라이선스·보안 검사 기록.

### 합격 기준과 대안
- 위 사항을 1영업일의 기술 실증에서 검증할 수 있는가?
- 미흡한 기능을 설정 또는 얇은 어댑터로 해결 가능하면 Payload 채택.
- 다중 사업자 권한/공개 읽기나 MCP 호환이 해결되지 않으면 해당 부족 기능과 수정 비용을 보고하고, Strapi 또는 기존 O4O 공통 기반 재사용과 비교. 무리한 CMS 포크 금지.

## 7. 일정

기존 1월 7일 실증 배포 목표 유지. 공식 문서 조사는 완료했으므로 다음 작업은 기술 실증이며 합격 시 기존 10영업일 계획 안에서 조기 완료 가능성을 판단한다. 외부 플랫폼 심사와 사업자 실제 모집은 별도 일정이다. 코드 설치 및 실행 실증, 실제 비용, MCP 앱 승인, 운영 보안 검증은 미확인 상태다.

## 8. 공식 참고 자료

- Payload 소개: https://payloadcms.com/docs/getting-started/what-is-payload
- Payload 설치: https://payloadcms.com/docs/getting-started/installation
- Payload PostgreSQL: https://payloadcms.com/docs/database/postgres
- Payload migration: https://payloadcms.com/docs/database/migrations
- Payload multi-tenant: https://payloadcms.com/docs/plugins/multi-tenant
- Payload search: https://payloadcms.com/docs/plugins/search
- Payload MCP: https://payloadcms.com/docs/plugins/mcp
- Payload access control: https://payloadcms.com/docs/local-api/access-control
- Payload 릴리스: https://github.com/payloadcms/payload/releases
- Payload core license: https://github.com/payloadcms/payload/blob/main/packages/payload/LICENSE.md
- Payload MCP license: https://github.com/payloadcms/payload/blob/main/packages/plugin-mcp/LICENSE.md
- Strapi license: https://github.com/strapi/strapi/blob/develop/LICENSE
- Strapi users and permissions: https://docs.strapi.io/cms/features/users-permissions
- CKAN: https://github.com/ckan/ckan
- CKAN license: https://github.com/ckan/ckan/blob/master/LICENSE.txt
- CKAN API: https://docs.ckan.org/en/latest/api/index.html
- CKAN install: https://docs.ckan.org/en/latest/maintaining/installing/install-from-package.html
- MCP SDK: https://github.com/modelcontextprotocol/typescript-sdk
- MCP Registry: https://modelcontextprotocol.org/registry/about
- Schema.org CreativeWork: https://schema.org/CreativeWork
- Schema.org DataCatalog: https://schema.org/DataCatalog
