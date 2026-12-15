# 여행 수첩 (Travel Notebook) 구현 계획

| 항목 | 내용 |
|---|---|
| 문서 종류 | 구현 계획 (Implementation Plan) |
| 문서 버전 | v1.0 |
| 작성일 | 2026-12-05 |
| 기준 문서 | `docs/PRD.md` v1.1, `design/DESIGN.md` v1.0, `design/theme-1~3-*.html` |
| 상태 | 구현 착수 전 확정본 |

> 이 문서는 PRD와 디자인 가이드를 분석하고 인터뷰에서 정한 내용을 반영해, **무엇을 어떤 순서로 만들고 어떻게 확인할지**를 적은 것입니다. PRD와 이 문서가 다르면 이 문서의 "2. 결정 사항"과 "3. PRD 보완 사항"을 따릅니다.

---

## 1. 분석 요약

### 1.1 핵심 목표

"하루 사진 3장 + 세 줄"이라는 제약으로 기록 부담을 줄인 **개인용 여행 저널**입니다.

1. 여행 기록을 쉽고 간편하게 기록할 수 있게 합니다.
2. 데스크탑과 스마트폰에서 같은 수첩을 이어서 씁니다.
3. 여행 전(준비물·일정), 여행 중(경비·장소), 여행 후(일기·통계)를 여행 하나로 묶습니다.
4. 종이 수첩·항공 여행·말랑 깜찍 세 테마를 같은 화면 구조 위에서 바꿔 씁니다.

### 1.2 구현 범위

| 포함 (P0 + P1) | 제외 (P2, 다음 버전) |
|---|---|
| F-01 로그인, F-02 책장, F-03 표지, F-04 날짜별 쪽, F-05 기록 제한, F-06 꾸미기, F-07 날씨·기분, F-08 태그·검색, F-09 지도·동선, F-10 경비, F-11 준비물, F-12 일정, F-13 통계, F-14 JSON 내보내기, F-19 테마 | F-15 사진 ZIP, F-16 PDF·인쇄, F-17 PWA, F-18 공유 링크, 어두운 화면 모드 |

### 1.3 시안 분석

- 시안 HTML 3개는 `<title>`과 `<body data-theme>` 값만 다르고 내용은 같습니다. 한 파일(`design/theme-1-paper.html`)을 기준으로 옮깁니다.
- 시안에서 그대로 가져올 것
  - CSS 토큰 세 벌(`:root, [data-theme=…]`) → `src/styles/themes/*.css`
  - 아이콘 경로(`ICON`, `WEATHER`, `MOODS`, `STICKERS`) → `src/components/icons/`
  - SVG 장식: 짐꾼이 마스코트, 관광지 스카이라인, 점 세계 지도, 비행기 로고, 책 로고
  - 컴포넌트 모양: 티켓 3종, 사진 틀 3종, 쪽 도장 3종, 책 표지 3종, 하단 탭 바, 테마 버튼
- 시안에 없어 토큰·컴포넌트 규칙으로 새로 만들 화면: 로그인, 새 여행·표지, 지도, 경비, 준비물, 일정, 여행 설정, 검색, 통계, 설정

---

## 2. 결정 사항 (인터뷰, 2026-12-05)

| 질문 | 결정 |
|---|---|
| 폴더 구조 | 현재 구조를 따릅니다. 디자인 파일은 `design/`, 문서는 `docs/`에 있습니다. |
| 날씨 종류 | PRD대로 **7종**: 맑음, 구름 조금, 흐림, 비, 눈, 바람, 안개 (DESIGN.md 4.3을 7종으로 고침) |
| 꾸미기 방식 | **티켓은 기록 쪽의 고정 칸**(시안과 같음), **스탬프·마스킹 테이프는 쪽 위에 자유 배치**(위치·각도 조절). 쪽 하나에 티켓 포함 최대 5개 |
| Supabase | 프로젝트는 **이미 있음**. 필요할 때 사용자가 Supabase MCP로 로그인 |
| 공용 프로젝트 | 이 Supabase 프로젝트는 **앞으로 만들 여러 여행 앱이 함께 씀** → 모든 객체에 `tn_` 접두어 |
| DB 구분 | `public` 스키마 + `tn_` 접두어 (`tn_trips`, `tn_days` …), 버킷 `tn-photos` |
| 계정 삭제 | 로그인 계정은 지우지 않고 **이 앱의 데이터와 사진만 삭제** |
| 사용자 | 당분간 본인만 사용 |
| "현재 여행" | 오늘이 기간 안에 있는 여행 → 없으면 마지막으로 연 여행 → 여행이 없으면 새 여행 만들기 |
| 커밋 | 사용자가 직접 합니다. 개발 중 커밋 시점과 한글 커밋 메시지를 안내합니다(9장). |

---

## 3. PRD 보완 사항

문서끼리 맞지 않거나 빠진 부분을 아래처럼 정합니다. M0에서 PRD·DESIGN.md에도 같은 내용을 반영합니다(두 문서는 항상 같아야 하므로).

| # | 내용 | 처리 |
|---|---|---|
| 1 | 공용 Supabase 프로젝트 | 테이블·함수 `tn_` 접두어, `profiles` 대신 `tn_settings`, 버킷 `tn-photos` |
| 2 | 계정 삭제(F-01) | "여행 수첩 데이터 모두 삭제"로 바꿈. `tn_` 행과 `tn-photos/{user_id}/` 파일만 지움 |
| 3 | 공용 인증 설정 | Site URL은 바꾸지 않고, 비밀번호 재설정용 **Redirect URL만 추가**(`http://localhost:5173/**`, 배포 주소) |
| 4 | 날씨 종류 | 7종. 바람·안개 아이콘을 같은 선 아이콘 규칙(24×24, 1.8px)으로 추가 |
| 5 | 장소 방문 시각 | 시안의 동선 목록에 시각이 있으므로 `tn_places.visit_time time` 추가 |
| 6 | 사진 촬영 시각 | 항공 여행 사진 틀의 "● 10:24" 표시용. EXIF에서 **시각만** 읽어 `tn_photos.taken_at`에 저장하고 위치 정보는 버림. → v1 이후 변경: 카메라 기종·촬영 설정·촬영 위치도 읽어 `tn_photos`에 저장(4.6) |
| 7 | 공항·도시 코드 | 항공 표지(KIX), 쪽 도장(OSAKA·KIX)용으로 `tn_trips.code`(3~4자, 선택), `tn_trips.stamp_label`(영문 도시명, 선택) 추가. 비어 있으면 여행지 이름으로 대신함 |
| 8 | 표지 색 8가지 | DB에는 색 번호 `cover_color smallint (0~7)`만 저장. 테마마다 8색 팔레트를 따로 두어 같은 번호를 테마에 맞는 색으로 그림 |
| 9 | 경비 분류 6종 | 시안 범례는 4색. 숙박 `--accent-2-soft`(진한 테두리 추가), 기타 `--line`. 범례에 이름을 함께 써서 색으로만 구분하지 않음 |
| 10 | 사진 1~9장 | 첫 장은 두 칸 너비로 크게, 나머지는 2열로 이어 놓음 |
| 11 | 스마트폰 설정 진입 | 하단 탭 바(책장·오늘 쪽·+·지도·통계)에 설정이 없으므로, 상단 오른쪽에 설정 아이콘 버튼을 둠. 경비·준비물·일정은 표지 화면의 메뉴에서 들어감 |
| 12 | 설정 메뉴(데스크탑) | 사이드바 메뉴 8개는 시안대로 두고, 테마 선택 위에 "설정" 링크를 추가 |
| 13 | 마지막으로 연 여행 | 기기 간에 이어지도록 `tn_settings.last_trip_id`에 저장 |
| 14 | 여행 기간 상한 | 날짜를 잘못 넣어 쪽이 수천 개 생기지 않도록 한 여행은 **최대 90일**로 제한 (입력 검사) |

---

## 4. 아키텍처

### 4.1 기술 구성

| 영역 | 선택 | 메모 |
|---|---|---|
| 빌드 | Vite 8 + React 19 + TypeScript (strict) | Node 24, npm 사용 (현재 PC에 설치됨) |
| 라우팅 | React Router | `createBrowserRouter`, 로그인 보호 라우트 |
| 서버 상태 | TanStack Query | 캐시, 낙관적 업데이트, 자동 저장 재시도 |
| DB·인증·파일 | `@supabase/supabase-js` | anon(publishable) 키 + RLS |
| 스타일 | CSS Modules + 전역 테마 CSS | 테마별 차이는 `:global([data-theme="paper"]) .x` 형태 |
| 끌어서 순서 바꾸기 | `@dnd-kit` | 사진·체크리스트 순서. 터치·키보드 지원 |
| 지도 | Leaflet + react-leaflet | React 19에 맞는 버전을 M3 착수 시 공식 문서로 확인 |
| 그래프 | Recharts | 경비·통계 |
| 날짜 | `date-fns` | 한국어 형식, 기간 → 날짜 목록 |
| EXIF | `exifr` | 촬영 시각·카메라 기종·촬영 설정·GPS 위치 읽음 |
| 테스트 | Vitest + Testing Library, Playwright | 단위·화면 테스트 |
| 배포 | Vercel | SPA 새로 고침 대응 `vercel.json` rewrites |

> 라이브러리 버전과 API는 설치 시점에 공식 문서(Context7)로 확인합니다.

### 4.2 폴더 구조 (현재 구조 기준)

```
TravelNotebook/
├─ design/                  디자인 가이드와 시안 (그대로 둠)
├─ docs/                    PRD, 구현 계획, 안내서
│  └─ guide/                Supabase·Vercel 설정 안내서 (M0, M7)
├─ supabase/
│  └─ migrations/           {버전}_tn_schema.sql, {버전}_tn_storage.sql, … (버전은 서버 기록과 같게)
├─ src/
│  ├─ app/                  router.tsx, providers.tsx, layouts/ (AppLayout, AuthLayout)
│  ├─ features/
│  │  ├─ auth/  bookshelf/  trip/  day/  decorate/  map/
│  │  ├─ expenses/  checklist/  plans/  search/  stats/  settings/
│  ├─ components/           Button, IconButton, Modal, Tabs, Chip, SaveStatus, icons/
│  ├─ lib/                  supabase.ts, database.types.ts, photo.ts, dates.ts, money.ts, currentTrip.ts
│  ├─ theme/                ThemeProvider.tsx, fonts.ts (표지 색 팔레트는 themes/*.css의 `--cover-0~7`)
│  └─ styles/
│     ├─ tokens.css         공통 토큰 이름과 기본값, 기본 스타일, data-only 규칙
│     └─ themes/            paper.css, voyage.css, mallang.css
├─ tests/e2e/               Playwright
├─ index.html  vite.config.ts  vercel.json  .env.example
```

### 4.3 화면과 주소

| 화면 | 주소 | 비고 |
|---|---|---|
| 로그인·가입·재설정 | `/login`, `/signup`, `/reset-password` | 로그인 전 화면은 `paper` 테마 |
| 책장 | `/` | 요약 수치 4개, 필터, 표지 목록 |
| 새 여행 | `/trips/new` | 입력 양식 + 표지 미리보기 |
| 표지 | `/trips/:id` | 표지, 요약, 쪽 목록, 여행 메뉴(지도·경비·준비물·일정·설정) |
| 날짜별 쪽 | `/trips/:id/days/:date` | 사진 쪽 + 기록 쪽 |
| 지도·경비·준비물·일정·여행 설정 | `/trips/:id/map` 등 | PRD 5.2와 같음 |
| 검색·통계·설정 | `/search`, `/stats`, `/settings` | |
| 바로 가기 | `/today` | "현재 여행" 규칙으로 해당 쪽으로 이동(하단 탭 "+", "오늘 쪽") |
| 바로 가기 | `/current/:section` | "현재 여행"의 지도·경비·준비물·일정으로 이동(사이드바, 하단 탭 "지도") |

**현재 여행 고르기** (`lib/currentTrip.ts`, 단위 테스트 대상)

1. 오늘이 `start_date ~ end_date` 안에 있는 여행 (여러 개면 시작일이 늦은 것) → 오늘 쪽
2. 없으면 `tn_settings.last_trip_id` 여행 → 마지막으로 연 쪽, 없으면 DAY 1
   - 마지막으로 연 여행을 모르면(처음 쓰는 계정, 지운 여행) 시작일이 가장 늦은 여행의 DAY 1로 엽니다.
   - 여행은 표지·날짜별 쪽·여행 설정을 열 때 계정에 저장해 기기 간에 이어지고, 마지막으로 연 쪽 날짜는 기기마다(`localStorage`) 둡니다. 기간을 바꿔 그 쪽이 없어졌으면 DAY 1.
3. 여행이 하나도 없으면 `/trips/new`

사이드바의 지도·경비·준비물·일정도 같은 규칙으로 여행을 정합니다.

### 4.4 테마 구현

- `<html data-theme="…">`만 바꿔 전환합니다. 컴포넌트는 토큰(`var(--accent)` 등)만 씁니다.
- **깜빡임 방지**: `index.html`의 작은 인라인 스크립트가 `localStorage`의 테마를 렌더링 전에 적용 → 로그인 후 `tn_settings.theme`으로 맞춤.
- **글꼴**: 현재 테마의 Google Fonts `<link>`만 넣고(`display=swap`), 테마를 바꾸면 해당 링크를 추가합니다. 전환 시 레이아웃이 움직이지 않도록 대체 글꼴 크기를 맞춥니다.
- **장식 슬롯**: `data-only="paper|voyage|mallang"` + `aria-hidden="true"`, 규칙은 `tokens.css`에 한 번만 둡니다.
- **테마별 모양이 크게 다른 컴포넌트**: `Ticket`, `PhotoFrame`, `PageStamp`, `BookCover`, `LineList`는 같은 props를 받아 내부에서 테마별 마크업을 고릅니다(`useTheme()`).
- 표지 색: 테마 CSS마다 `--cover-0` ~ `--cover-7` 8색을 두고, 표지에는 `background: var(--cover-N)`만 지정합니다. 테마를 바꾸면 다시 그리지 않아도 색이 바뀝니다.

### 4.5 데이터 흐름과 저장

- **조회**: 화면별 `useQuery` 훅(`useTrip`, `useDay`, `useExpenses` …)을 각 `features/*/api.ts`에 둡니다.
- **자동 저장**(세 줄 기록, 사진 설명, 메모)
  - 입력을 멈추고 1초 뒤 저장, 실패 시 3회까지 다시 시도
  - 저장 상태 표시: 저장 중 / 저장됨 / 오류(다시 시도 버튼)
  - 저장 전 내용은 `localStorage` 임시 보관 → 네트워크 오류나 새로 고침에도 입력을 잃지 않음. 저장 성공 시 지움
- **날짜별 쪽 생성**: 여행을 만들거나 기간을 바꾸면 기간 안의 날짜 행을 만듭니다. 기간 밖으로 밀려난 쪽에 기록(글·사진·장소)이 있으면 확인 대화상자를 띄운 뒤 지웁니다.
- **삭제 순서**: Storage 파일 먼저 지우고(`{user_id}/{trip_id}/` 폴더) DB 행을 지웁니다(`on delete cascade`).

### 4.6 사진 처리

1. 파일 선택 → 형식 확인(HEIC는 브라우저가 못 읽으면 "JPG로 바꿔 올려 주세요" 안내)
2. `exifr`로 촬영 시각, 카메라 기종(Make·Model), 촬영 설정(FNumber·ExposureTime·ISO), GPS 위치를 읽어 `tn_photos`의 `taken_at`, `camera`, `f_number`, `exposure_time`, `iso`, `lat`, `lng`에 저장 (없는 값은 null, 0·0 좌표는 위치 없음으로 봄)
3. 캔버스로 다시 그려 **WebP 원본(긴 변 1600px, 약 300KB 이하)**과 **썸네일(긴 변 800px, 처음엔 400px였으나 고해상도 화면에서 거칠어 늘림)** 생성. 크게 줄일 때는 반씩 여러 번 줄이고 고품질 보간(`imageSmoothingQuality: 'high'`)을 써서 계단 현상을 막음. 썸네일 경로는 `…_thumb800.webp`라 예전 400px 썸네일(`…_thumb.webp`)과 구분됨 → 다시 그리는 과정에서 파일의 EXIF(위치 포함)는 모두 사라짐. 브라우저가 WebP를 만들지 못하면(아이폰 Safari) 같은 크기의 JPEG로 만듦
4. `tn-photos/{user_id}/{trip_id}/{uuid}.webp`, `…_thumb.webp`(JPEG면 `.jpg`)로 업로드 후 `tn_photos` 행 추가
5. 표시: 서명 URL을 한 번에 여러 개 발급(`createSignedUrls`, 유효 1시간). 쪽 화면은 썸네일 → 크게 볼 때 원본. 크게 볼 때 사진 아래에 촬영 정보(카메라 · f/1.8 · 1/120초 · ISO 100, 위치와 OpenStreetMap 링크)를 함께 보여 줌. 이 기능 전에 올린 사진은 촬영 시각만 있음
6. 제한 도달 시 "사진 3/3 · 오늘의 세 장을 골랐어요"와 "사진 바꾸기" 버튼. → v1 이후 변경: 정한 장수를 채워도 "사진 더 올리기"로 하루 최대 9장(`PHOTO_MAX`)까지, 기록은 "한 줄 더하기"로 최대 10줄(`LINES_MAX`, DB 검사와 같음)까지 더할 수 있음

### 4.7 꾸미기 데이터 (`tn_days.decorations jsonb`)

```json
{
  "ticket": { "kind": "flight", "from": "인천", "fromCode": "ICN", "to": "간사이", "toCode": "KIX",
              "time": "09:10", "extra": "좌석 32A · 탑승구 23" },
  "items": [
    { "id": "uuid", "type": "stamp", "stamp": "castle", "page": "photo", "x": 0.72, "y": 0.18, "rot": -8 },
    { "id": "uuid", "type": "tape", "color": "gold", "pattern": "stripe", "page": "record", "x": 0.1, "y": 0.05, "rot": 12 }
  ]
}
```

- `page`는 요소가 놓인 쪽(`photo` 사진 쪽, `record` 기록 쪽)입니다. 데스크탑은 두 쪽이 나란히, 스마트폰은 위아래로 놓이므로 쪽마다 따로 비율 자리를 정해야 화면이 바뀌어도 같은 곳에 보입니다.
- 스탬프 이름표(`stamp`)와 테이프 색·무늬는 `src/components/stamps/catalog.ts`의 목록에 있는 값만 받고, 모르는 값은 읽을 때 건너뜁니다.
- 새로 붙인 요소는 사진 쪽의 날짜·도장 아래, 사진 모서리 둘레의 빈자리에 놓입니다.

- 티켓 종류: 비행기·기차·버스·배 (PRD F-06). 티켓 1개 + 자유 배치 요소 합쳐 최대 5개.
- `x`, `y`는 쪽 크기에 대한 비율(0~1)이라 화면 크기가 바뀌어도 같은 자리에 놓입니다. 스마트폰에서는 글자를 가리지 않도록 가장자리 안쪽으로 맞춥니다.
- 자유 배치: 포인터로 끌기 + 회전 핸들, 키보드는 화살표(이동)·`[` `]`(회전)·Delete(삭제). 평소에는 입력을 가리지 않도록 누르기를 통과시키고, "자리 옮기기" 중에만 조작을 받습니다. 쪽 사이(사진 쪽 ↔ 기록 쪽)로 끌어 옮기지는 않고, 붙일 때 쪽을 고릅니다.
- 스탬프 20종 이상: 도시·랜드마크·음식·교통 분류의 SVG. 테마 색 토큰으로 칠해 테마마다 어울리게 보입니다.
- 쪽 도장(종이 원형 도장·공항 소인·"참 잘했어요")은 꾸미기 개수에 넣지 않고, 그날 기록이 있으면 자동으로 찍힙니다.

---

## 5. 데이터베이스 설계 (공용 프로젝트용)

### 5.1 원칙

- 모든 객체 이름에 `tn_` 접두어(테이블, 함수, 트리거, 정책), 버킷은 `tn-photos`.
- 모든 테이블: `id uuid pk default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users on delete cascade`, `created_at`, `updated_at`(공통 트리거 `tn_set_updated_at`).
- RLS를 켜고 정책은 `user_id = (select auth.uid())` (select/insert/update/delete).
- 자식 테이블은 `(trip_id, user_id) references tn_trips(id, user_id) on delete cascade` 복합 외래 키로, 다른 사람의 여행에 행을 붙일 수 없게 합니다.
- 다른 앱의 테이블·`auth` 설정은 건드리지 않습니다. 마이그레이션은 `supabase/migrations/`에 파일로 남기고 MCP `apply_migration`으로 적용합니다.

### 5.2 테이블

| 테이블 | 주요 열 (공통 열 생략) |
|---|---|
| `tn_settings` | `user_id pk`, `theme text check in (paper, voyage, mallang) default 'paper'`, `display_name`, `last_trip_id uuid null` |
| `tn_trips` | `title`, `destination`, `code`, `stamp_label`, `start_date`, `end_date` (check end ≥ start), `cover_photo_path`, `cover_color smallint 0~7`, `cover_stamp`, `tags text[]`, `currency_code default 'KRW'`, `exchange_rate numeric default 1`, `budget_krw`, `photo_limit 1~9 default 3`, `line_limit 1~10 default 3`, `unique (id, user_id)` |
| `tn_days` | `trip_id`, `date`, `lines text[]`, `weather text check (7종 코드)`, `mood smallint 1~5`, `decorations jsonb default '{}'`, `unique (trip_id, date)` |
| `tn_photos` | `trip_id`, `day_id`, `storage_path`, `thumb_path`, `position`, `caption`, `width`, `height`, `taken_at timestamptz` |
| `tn_places` | `trip_id`, `day_id`, `name`, `lat`, `lng`, `visit_order`, `visit_time time`, `memo` |
| `tn_expenses` | `trip_id`, `date`, `category check (food, transport, lodging, sight, shopping, etc)`, `title`, `amount`, `currency_code`, `rate_to_krw`, `payment check (cash, card)` |
| `tn_checklist_items` | `trip_id`, `label`, `category`, `checked`, `position` |
| `tn_plans` | `trip_id`, `date`, `time`, `title`, `place_id → tn_places on delete set null`, `memo`, `done` |

- 날씨 코드: `sunny, partly, cloudy, rain, snow, wind, fog`
- 인덱스: 각 테이블 `(user_id)`, 자식 테이블 `(trip_id)`, `tn_days (trip_id, date)`, `tn_expenses (trip_id, date)`

### 5.3 함수 (RPC, `security invoker`로 RLS 적용, M6에서 별도 마이그레이션으로 추가)

| 함수 | 용도 |
|---|---|
| `tn_search(q text)` | 여행 제목·여행지·세 줄 기록·장소 이름·일정 제목을 한 번에 찾아 `(종류, trip_id, date, 글 조각)` 반환 |
| `tn_stats()` | 통계 화면 수치를 JSON 하나로 반환 (여행 횟수, 일수, 장소·도시 수, 경비, 쪽·사진 수, 날씨·기분 분포) |

### 5.4 Storage

- 비공개 버킷 `tn-photos`, 파일 크기 제한 5MB(마이그레이션 `tn_photos_size_5mb`, 줄인 뒤 파일에 걸리는 여유분), 허용 형식 `image/webp`, `image/jpeg` (마이그레이션 `tn_photos_allow_jpeg`)
- `storage.objects` 정책: `bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text` (읽기·올리기·지우기)

### 5.5 보안 확인

- 두 번째 테스트 계정으로 로그인해 첫 계정의 여행·사진 경로에 접근이 막히는지 확인합니다.
- 적용 뒤 Supabase MCP `get_advisors`(security)로 RLS 누락 경고가 없는지 확인합니다.
- service_role 키는 코드와 저장소에 두지 않습니다. `.env.local`은 `.gitignore`에 넣습니다.

---

## 6. 단계별 실행 계획

각 단계는 **할 일 → 확인 방법 → 커밋 시점** 순서입니다. 단계마다 세 테마 × 세 너비(390px, 768px, 1440px) 화면 확인을 완료 조건에 넣습니다(DESIGN.md 9.4).

### M0 준비 — 프로젝트 뼈대, 테마, DB, 로그인

| # | 할 일 |
|---|---|
| 0-1 | PRD·DESIGN.md에 3장 보완 사항 반영 (날씨 7종, 공용 DB, 데이터 삭제, 경로 `design/`) |
| 0-2 | Vite + React + TS 프로젝트 생성, ESLint·Prettier, Vitest, Playwright 설정, `.gitignore`, `.env.example` |
| 0-3 | `tokens.css`, `themes/*.css`를 시안 CSS에서 옮김. 아이콘 컴포넌트, 장식 SVG 컴포넌트(짐꾼이, 스카이라인, 세계 지도, 로고) |
| 0-4 | `ThemeProvider` (전환, 깜빡임 방지, 테마별 글꼴 불러오기), 테마 선택 버튼 |
| 0-5 | `AppLayout`: 데스크탑 사이드바 / 스마트폰·태블릿 하단 탭 바와 상단 설정 버튼 |
| 0-6 | 마이그레이션 `tn_schema`, `tn_storage`, `tn_fk_indexes` 작성 → 사용자가 MCP 로그인 → 적용 → 타입 생성(`database.types.ts`) |
| 0-7 | 로그인·가입·비밀번호 재설정·로그아웃, 보호 라우트, 첫 로그인 시 `tn_settings` 행 생성 |
| 0-8 | `docs/guide/supabase-setup.md`: 키 확인, Redirect URL 추가, `.env.local` 작성법 |

**확인**: `npm run build`·`npm test` 통과 / 로그인 후 빈 책장이 보임 / 테마 세 개가 새로 고침 없이 바뀌고 다른 기기(다른 브라우저)에서도 같은 테마 / 다른 계정으로 데이터가 안 보임 / `get_advisors` 경고 없음

### M1 핵심 수첩 — 책장, 표지, 날짜별 쪽

| # | 할 일 |
|---|---|
| 1-1 | 새 여행 양식(제목, 기간, 표지 색 8가지, 여행지, 코드, 도장 이름, 태그, 통화·환율) + 표지 미리보기. 대표 사진은 1-6 사진 올리기와 함께, 표지 스탬프는 2-3 스탬프와 함께 넣음 |
| 1-2 | 기간 → 날짜별 쪽 자동 생성, 기간 변경 시 추가·삭제 확인 |
| 1-3 | 책장: 요약 수치, 정렬 3가지, 연도·태그 필터, 테마별 `BookCover`, 빈 책장 안내, "새 여행 수첩" 카드 |
| 1-4 | 표지 화면: 여행 요약, 쪽 목록, 여행 메뉴. 여행 설정 화면(`/trips/:id/settings`): 여행 정보 고치기, 여행 삭제(파일 → 행 순서) |
| 1-5 | 날짜별 쪽: 두 쪽 펼침(데스크탑) / 세로 이어 보기(스마트폰), 날짜 탭, ←·→ 키, 쪽 모서리 클릭, 스와이프 |
| 1-6 | 사진: 올리기 파이프라인(4.6), 테마별 `PhotoFrame`, 설명, 끌어서 순서 바꾸기(키보드는 앞으로·뒤로 버튼), 빼기, 제한 안내, 표지 대표 사진(쪽의 사진 중에서 "표지로") |
| 1-7 | 세 줄 기록: 줄마다 60자·글자 수, 테마별 `LineList`, 자동 저장과 저장 상태. 긴 줄은 다음 행으로 넘겨 다 보이게 함 |
| 1-8 | 여행 설정: 사진 수 1~9, 줄 수 1~10 (줄여도 기존 기록 보존, 추가만 막음), 통화·환율, 삭제. 기록 제한은 새 여행 양식에서도 고를 수 있음 |
| 1-9 | `/today`, `/current/:section` 바로 가기와 현재 여행 규칙, `last_trip_id` 저장 |

**확인**: 단위 테스트(날짜 목록 생성, 기간 변경 차이 계산, 제한 판정, 현재 여행 규칙) / e2e: 여행 만들기 → DAY 1에 사진 3장·세 줄 → 새 로그인 창에서 그대로 보임 / 네트워크 끊고 입력 → 다시 연결 시 저장 / 사진 파일에 위치 정보 없음

### M2 꾸미기 — 티켓, 스탬프, 테이프, 날씨·기분, 쪽 넘김

| # | 할 일 |
|---|---|
| 2-1 | 날씨 7종·기분 5단계 도장 (`aria-pressed`, 테마별 선택 모양) |
| 2-2 | 티켓 입력(교통편 4종, 출발·도착, 코드, 시각, 부가 정보) + 테마별 `Ticket` 3종 |
| 2-3 | 스탬프 20종 이상 SVG, 마스킹 테이프(색·무늬), 꾸미기 고르기 패널, 표지 스탬프 |
| 2-4 | 자유 배치: 끌기, 회전, 키보드 조작, 쪽당 5개 제한 |
| 2-5 | 테마별 쪽 도장 자동 표시 |
| 2-6 | 쪽 넘김 효과 0.3초, `prefers-reduced-motion`이면 끔 |

**확인**: 같은 쪽을 세 테마로 바꿔도 티켓 내용·스탬프 위치가 그대로 / 390px에서 스탬프가 글자를 가리지 않음 / 키보드만으로 스탬프를 놓고 돌리고 지울 수 있음

### M3 지도 — 장소와 동선

| # | 할 일 |
|---|---|
| 3-1 | 장소 기록(이름, 메모, 방문 시각, 순서) — 날짜별 쪽과 지도 화면 양쪽에서 |
| 3-2 | 위치 입력: 지도 눌러 핀 꽂기, Nominatim 검색(검색 버튼을 누를 때만, 초당 1회 이하, 자동 완성 없음) |
| 3-3 | 여행 지도: 모든 핀, 방문 순서 선, 날짜별 색, 날짜 필터, 핀 → 해당 쪽 링크 |
| 3-4 | 날짜별 쪽의 "오늘의 동선" 작은 지도(시안 모양) |

**확인**: 검색 연속 입력 시 요청 간격 1초 이상(네트워크 탭) / 지도 타일 출처 표기 / 핀 순서 바꾸면 선도 바뀜

### M4 경비 — 가계부

| # | 할 일 |
|---|---|
| 4-1 | 지출 추가·수정·삭제(날짜·통화 기본값은 오늘·현지 통화), 입력 당시 환율 저장 |
| 4-2 | 합계: 원화·현지 통화, 분류별 합계와 비율 그래프, 날짜별 합계·하루 평균, 예산 사용률 |
| 4-3 | 날짜별 쪽의 "오늘 쓴 돈"(시안 모양) |
| 4-4 | 스마트폰 "+" 빠른 입력 흐름(PRD 5.3) |

**확인**: 단위 테스트(환산, 합계, 여행 환율을 바꿔도 기존 지출 원화 금액 유지) / 금액은 고정폭 숫자

### M5 준비 — 준비물과 일정

| # | 할 일 |
|---|---|
| 5-1 | 체크리스트: 추가·체크·삭제·순서 바꾸기, 분류 6종, 진행률, 템플릿(국내·해외), 다른 여행에서 불러오기 |
| 5-2 | 일정: 날짜별 시간·제목·메모, 장소 연결(지도에 함께 표시), 완료 체크 |
| 5-3 | 완료한 일정을 날짜별 쪽에 참고용으로 표시 |

**확인**: 템플릿 불러오기 후 진행률 0/N / 연결한 장소를 지우면 일정은 남고 연결만 풀림

### M6 돌아보기 — 검색, 통계, 내보내기, 설정

| # | 할 일 |
|---|---|
| 6-1 | `tn_search` + 검색 화면(결과 → 해당 쪽으로 이동) |
| 6-2 | `tn_stats` + 통계 화면(요약 수치, 연도별 여행, 경비 비율, 날씨·기분 분포) |
| 6-3 | JSON 내보내기(모든 `tn_` 데이터, 사진은 경로만) |
| 6-4 | 설정 화면: 테마, 표시 이름, 내보내기, 로그아웃, "여행 수첩 데이터 모두 삭제"(이중 확인) |

**확인**: 세 줄 기록의 한 단어로 검색 → 해당 쪽 열림 / 내보낸 JSON에 다른 사용자·다른 앱 데이터 없음 / 데이터 삭제 후 로그인 계정은 살아 있고 책장이 비어 있음

### M7 마무리 — 점검과 배포

| # | 할 일 |
|---|---|
| 7-1 | 반응형 점검: 모든 화면 × 세 테마 × 세 너비, 가로 스크롤 없음 |
| 7-2 | 접근성: 키보드 순서, 포커스 표시, 대체 텍스트, 명도 대비, 누르는 영역 44px |
| 7-3 | 성능: 화면별 코드 분할(지도·그래프 지연 불러오기), 글꼴 굵기 최소화, Lighthouse 모바일 성능 85·접근성 90 이상 |
| 7-4 | Vercel 배포: 환경 변수, `vercel.json` rewrites, Supabase Redirect URL에 배포 주소 추가 |
| 7-5 | 안내서 `docs/guide/`: 사용법, 배포, 무료 요금제 일시 중지 시 재개 방법, 백업 권장 |

**확인**: 배포 주소에서 데스크탑 기록 → 스마트폰 새로 고침 후 바로 보임 / Lighthouse 기준 통과

### M8 여행기록 — 다녀온 곳 지도 (PRD 4.17, DESIGN 4.9.6)

자세한 결정과 위험은 `docs/Travel Records Plan.md`에 있습니다.

| # | 할 일 |
|---|---|
| R0 | PRD·DESIGN·구현 계획 반영. 경계 데이터 출처·이용 조건 확인(vuski/admdongkor ver20261001, CC BY 4.0). `scripts/build-atlas.mjs`(`npm run atlas`, mapshaper로 행정동을 구·시군으로 합치고 단순화 → `public/atlas/*.json` TopoJSON). 서울 데이터와 단위 테스트 |
| R1 | 마이그레이션 `tn_visits`·`tn_settings.atlas_mark`, 타입, 가짜 서버. 메뉴 '여행기록'과 `/records/seoul`: 그림 지도(d3-geo·topojson-client 지연 불러오기), 지역 목록, 진행 표시, 기록 쓰기·고치기·지우기(사진 1장), 표시 방식 4가지와 저장, 데이터 삭제·내보내기 포함 |
| R2 | 우리나라 시·군 데이터(광역시 합치기), `/records/korea`, 확대·이동, 서울 올려 세기, 여행에서 불러오기(좌표 → 지역) |
| R3 | 세계 데이터(Natural Earth, 한글 나라 이름), `/records/world`, 대한민국 올려 세기, 해외 좌표 불러오기 |

**확인**: R0 서울 25개 구 데이터 단위 테스트 / R1 날짜 규칙·진하기 계산 단위 테스트, 기록 흐름·표시 방식 전환·접근성 e2e, 세 테마 스크린숏 / R2·R3 좌표로 지역 찾기 단위 테스트(서울 시청 → 중구, 해운대 → 부산, 오사카 → 일본), 불러오기 e2e

---

## 7. 테스트 전략

| 종류 | 도구 | 대상 |
|---|---|---|
| 단위 | Vitest | 날짜 목록·기간 변경, 기록 제한, 환율·합계, 현재 여행 규칙, 꾸미기 개수 제한, 사진 크기 계산 |
| 컴포넌트 | Testing Library | 날씨·기분 도장 `aria-pressed`, 세 줄 글자 수, 저장 상태 표시 |
| 화면 | Playwright | 단계별 핵심 흐름 1~2개, 세 테마 × 세 너비 화면 캡처 비교 |
| 보안 | 수동 + MCP `get_advisors` | 다른 계정 접근 차단, RLS·Storage 정책 |

- 테스트용 계정은 실제 데이터와 섞이지 않도록 별도 이메일을 씁니다.
- 각 단계 완료 시 `npm run build`, `npm test`, 해당 단계 e2e가 모두 통과해야 다음 단계로 넘어갑니다.

---

## 8. 위험과 대응

| 위험 | 대응 |
|---|---|
| 공용 프로젝트에서 다른 앱과 충돌 | `tn_` 접두어, 인증 설정은 Redirect URL 추가만, 마이그레이션은 `tn_` 객체만 만들고 지움 |
| 공용 프로젝트의 Storage 용량 공유 | 사진 압축·썸네일, 버킷 파일 크기 제한 |
| 자유 배치 꾸미기가 작은 화면에서 글자를 가림 | 비율 좌표 + 가장자리 보정, 390px e2e 캡처로 확인 |
| 테마 세 벌 유지 부담 | 토큰만 쓰는 규칙, 테마별 컴포넌트는 5개로 한정, 단계마다 세 테마 확인 |
| HEIC 사진 | 브라우저가 못 읽으면 안내 문구 |
| Nominatim 사용 제한 | 버튼으로만 검색, 1초 간격, 지도에서 직접 핀 꽂기 |
| 한글 웹 글꼴 용량 | 현재 테마 글꼴만, 필요한 굵기만 |

---

## 9. 커밋 안내

커밋은 사용자가 직접 합니다. 로컬 폴더가 아직 git 저장소가 아니므로, 첫 커밋 전에 아래를 먼저 해 주세요.

```bash
git init
git remote add origin <GitHub 저장소 주소>
git branch -M main
```

개발 중에는 아래 시점마다 "지금 커밋할 시점"과 메시지를 알려 드립니다. 실제 진행에 따라 시점을 더 나누거나 합칠 수 있습니다.

| 단계 | 커밋 시점 | 커밋 메시지 (예) |
|---|---|---|
| 지금 | 계획 문서 작성 후 | `docs: 구현 계획 문서 추가` |
| M0 | 0-1 끝 | `docs: PRD·디자인 가이드에 인터뷰 결정 사항 반영` |
| M0 | 0-2 끝 | `chore: Vite + React + TS 프로젝트 초기 설정` |
| M0 | 0-3~0-5 끝 | `feat: 세 테마 토큰과 앱 레이아웃 추가` |
| M0 | 0-6 끝 | `feat: Supabase 스키마와 RLS 정책 추가` |
| M0 | 0-7~0-8 끝 | `feat: 로그인·회원가입 화면 추가` |
| M1 | 1-1~1-4 끝 | `feat: 책장과 여행 표지 만들기` |
| M1 | 1-5~1-7 끝 | `feat: 날짜별 쪽 사진·세 줄 기록과 자동 저장` |
| M1 | 1-8~1-9 끝 | `feat: 기록 제한 설정과 오늘 쪽 바로 가기` |
| M2 | 2-1~2-2 끝 | `feat: 날씨·기분 도장과 테마별 티켓` |
| M2 | 2-3~2-6 끝 | `feat: 스탬프·테이프 꾸미기와 쪽 넘김 효과` |
| M3 | 끝 | `feat: 장소 기록과 여행 지도 동선` |
| M4 | 끝 | `feat: 여행 경비 가계부` |
| M5 | 끝 | `feat: 준비물 체크리스트와 날짜별 일정` |
| M6 | 6-1~6-2 끝 | `feat: 검색과 여행 통계` |
| M6 | 6-3~6-4 끝 | `feat: 설정 화면과 JSON 내보내기` |
| M7 | 점검 끝 | `fix: 반응형·접근성·성능 점검 반영` |
| M7 | 배포 끝 | `chore: Vercel 배포 설정과 안내서 추가` |
| M8 | R0 끝 | `docs: 여행기록 기획 반영과 서울 지도 데이터 만들기` |
| M8 | R1 끝 | `feat: 여행기록 서울 지도에 다녀온 곳 기록하기` |
| M8 | R2 끝 | `feat: 여행기록 우리나라 시·군 지도와 여행에서 불러오기` |
| M8 | R3 끝 | `feat: 여행기록 세계 지도` |

---

## 10. 사용자에게 필요한 일

| 시점 | 할 일 |
|---|---|
| M0 시작 전 | 로컬 폴더 `git init`과 원격 연결 (9장) |
| M0-6 | Supabase MCP 로그인 (공용 프로젝트 선택) |
| M0-8 | `.env.local`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 입력 (안내서 제공) |
| M0-8 | Supabase 대시보드에서 Redirect URL에 `http://localhost:5173/**` 추가 |
| M7-4 | Vercel에 GitHub 저장소 연결, 환경 변수 입력, 배포 주소를 Redirect URL에 추가 |
