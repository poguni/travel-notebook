# 여행 수첩 (Travel Notebook)

하루에 사진 세 장과 세 줄 기록만 남기는 여행 수첩입니다. 다녀온 곳은 지도에 하루 동선으로 그려지고, 현지 돈으로 쓴 경비는 원화로 바꿔 정리해 줍니다. 컴퓨터에서 쓴 기록을 스마트폰에서 바로 볼 수 있습니다.

- 배포 주소: https://travel-notebook-poguni.vercel.app
- 사용법: [docs/guide/usage.md](docs/guide/usage.md)

## 주요 기능

| 기능        | 내용                                                                   |
| ----------- | ---------------------------------------------------------------------- |
| 책장        | 여행을 책 한 권씩 꽂아 두고, 연도·태그로 거르고 정렬                   |
| 날짜별 쪽   | 하루 사진 세 장 + 세 줄 기록(여행마다 1~9장, 1~10줄로 조절), 자동 저장 |
| 꾸미기      | 티켓, 스탬프 20종 이상, 마스킹 테이프, 날씨·기분 도장, 자동 쪽 도장    |
| 지도와 동선 | 장소 검색·핀 꽂기, 날짜별 색으로 방문 순서 잇기                        |
| 경비        | 현지 통화와 환율, 분류별·날짜별 합계, 예산 대비 사용률                 |
| 준비물·일정 | 기본 목록 불러오기, 진행률, 일정에 장소 연결                           |
| 검색·통계   | 기록·장소·일정 검색, 모든 여행 통계                                    |
| 테마        | 종이 수첩 · 항공 여행 · 말랑 깜찍 (계정에 저장)                        |
| 설정        | 표시 이름, 사진 화질, JSON 내보내기, 데이터 모두 삭제                  |

스마트폰(390px)·태블릿(768px)·데스크톱(1440px) 너비와 키보드 사용, 화면 낭독기를 고려해 만들었습니다(WCAG 2.1 AA 자동 점검, Lighthouse 모바일 성능 85·접근성 90 이상).

## 기술 구성

- React 19 + Vite + TypeScript, React Router, TanStack Query
- Supabase (인증, Postgres + RLS, 사진 저장소) — 다른 여행 앱과 함께 쓰는 프로젝트, 이 앱의 것은 모두 `tn_`·`tn-`로 시작
- Leaflet + OpenStreetMap (지도, 장소 검색)
- Vercel (배포)
- Vitest (단위 테스트), Playwright + axe-core (화면·접근성 테스트), Lighthouse (성능 측정)

## 개발 시작

```bash
npm install
cp .env.example .env.local   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY(publishable 키) 입력
npm run dev                  # http://localhost:5173
```

secret 키나 service_role 키는 절대 넣지 않습니다. 자세한 내용은 [Supabase 설정 안내](docs/guide/supabase-setup.md)에 있습니다.

## 명령어

| 명령                              | 하는 일                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                     | 개발 서버                                                                    |
| `npm run build`                   | 타입 검사 + 배포용 빌드 (`dist/`)                                            |
| `npm run lint` / `npm run format` | 코드 검사 / 정리                                                             |
| `npm test`                        | 단위 테스트 (Vitest)                                                         |
| `npm run e2e`                     | 화면 테스트 (Playwright, 스마트폰·태블릿·데스크톱 너비)                      |
| `npm run perf`                    | 빌드 결과의 Lighthouse 모바일 점수 측정 (`PERF_URL=<주소>`면 그 주소를 측정) |

## 폴더 구성

```
src/
├─ app/          라우터, 레이아웃, 공용 캐시
├─ components/   공용 컴포넌트 (책 표지, 대화상자, 장식, 아이콘)
├─ features/     화면별 기능 (auth, bookshelf, trips, days, places, expenses, checklist, plans, search, stats, settings)
├─ lib/          Supabase 클라이언트, 날짜·사진 처리, 현재 여행 규칙
├─ styles/       디자인 토큰과 테마 3종
└─ theme/        테마 전환, 글꼴 불러오기
supabase/migrations/   DB 구조 (SQL)
tests/e2e/             화면·접근성·반응형 테스트
tests/perf/            Lighthouse·배포 확인
```

## 문서

| 문서                                                         | 내용                            |
| ------------------------------------------------------------ | ------------------------------- |
| [docs/PRD.md](docs/PRD.md)                                   | 제품 요구사항                   |
| [docs/Implementation Plan.md](docs/Implementation%20Plan.md) | 구현 계획 (M0~M7)               |
| [design/DESIGN.md](design/DESIGN.md)                         | 디자인 시스템과 구현 규칙       |
| [docs/guide/usage.md](docs/guide/usage.md)                   | 사용법                          |
| [docs/guide/supabase-setup.md](docs/guide/supabase-setup.md) | Supabase 설정, 마이그레이션     |
| [docs/guide/deploy.md](docs/guide/deploy.md)                 | Vercel 배포                     |
| [docs/guide/operations.md](docs/guide/operations.md)         | 일시 중지 해제, 백업, 저장 공간 |
