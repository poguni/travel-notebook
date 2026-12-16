# Supabase 설정 안내

여행 수첩이 쓰는 Supabase 설정과, 새 PC에서 개발을 시작하거나 설정을 바꿀 때 할 일을 적었습니다.

## 1. 프로젝트 정보

| 항목 | 값 |
|---|---|
| 프로젝트 이름 | Travel Apps (여러 여행 앱이 함께 씀) |
| 프로젝트 ID | `exsxsbqrjuwnvdssohae` |
| 지역 | 서울 (`ap-northeast-2`) |
| 이 앱의 테이블 | `tn_` 으로 시작하는 8개 (`tn_trips`, `tn_settings`, `tn_days`, `tn_photos`, `tn_places`, `tn_expenses`, `tn_checklist_items`, `tn_plans`) |
| 이 앱의 사진 버킷 | `tn-photos` (비공개, WebP·JPEG만, 장당 5MB까지. 앱이 줄여 올리므로 실제로는 장당 약 200~300KB) |

> 이 프로젝트는 다른 여행 앱과 함께 씁니다. **다른 앱의 테이블, 인증 설정(Site URL 등), 기본 함수는 바꾸지 않습니다.** 이 앱이 만드는 것은 모두 `tn_`·`tn-`로 시작합니다.

## 2. 새 PC에서 처음 실행하기

1. 저장소를 내려받고 `npm install`을 실행합니다.
2. `.env.example`을 복사해 `.env.local`을 만들고 값을 채웁니다.

   ```bash
   cp .env.example .env.local
   ```

   | 이름 | 값을 찾는 곳 |
   |---|---|
   | `VITE_SUPABASE_URL` | 대시보드 › Project Settings › Data API › Project URL |
   | `VITE_SUPABASE_ANON_KEY` | 대시보드 › Project Settings › API Keys › **Publishable key** (`sb_publishable_…`) |

   - publishable 키는 브라우저에 보여도 되는 키입니다. 데이터 보호는 RLS(행 단위 보안)가 맡습니다.
   - **secret 키(`sb_secret_…`)나 service_role 키는 절대 넣지 않습니다.**
   - `.env.local`은 `.gitignore`에 들어 있어 커밋되지 않습니다.
3. `npm run dev`로 개발 서버를 띄우고 `http://localhost:5173`을 엽니다.

## 3. 로그인 메일 링크 설정 (Redirect URLs)

가입 확인 메일과 비밀번호 재설정 메일의 링크가 이 앱으로 돌아오려면, 그 주소가 Supabase에 등록되어 있어야 합니다. 등록되지 않은 주소면 Supabase가 링크를 **Site URL**(다른 앱의 주소일 수 있음)로 보냅니다.

**대시보드 › Authentication › URL Configuration › Redirect URLs**에 아래를 **추가**합니다. Site URL은 다른 앱과 함께 쓰므로 바꾸지 않습니다.

| 언제 | 추가할 주소 |
|---|---|
| 지금 (개발) | `http://localhost:5173/**` |
| 배포 후 (M7) | `https://<Vercel 배포 주소>/**` ([배포 안내](deploy.md) 2절) |

이 앱이 메일 링크로 쓰는 주소는 다음 두 가지입니다.

| 메일 | 돌아오는 주소 |
|---|---|
| 가입 확인 | `/` (책장) |
| 비밀번호 재설정 | `/update-password` |

> 비밀번호 재설정 링크는 **재설정을 요청한 브라우저에서** 열어야 합니다 (보안을 위해 요청한 브라우저에만 확인 값이 저장되는 PKCE 방식).

## 4. 로그인 계정과 다른 여행 앱

- 로그인 계정(`auth.users`)은 이 프로젝트를 쓰는 여행 앱들이 함께 씁니다. 다른 여행 앱에서 가입했다면 같은 이메일·비밀번호로 바로 로그인할 수 있습니다.
- 이 앱의 "데이터 모두 삭제"(M6)는 `tn_` 데이터와 `tn-photos` 사진만 지우고 로그인 계정은 남깁니다.
- 가입 확인 메일 사용 여부, 비밀번호 최소 길이 같은 인증 설정은 모든 앱에 함께 적용됩니다. 바꾸기 전에 다른 앱에 미칠 영향을 먼저 확인합니다.
- Supabase 기본 메일 발송은 시간당 보낼 수 있는 수가 적습니다. 메일이 오지 않으면 잠시 뒤에 다시 시도하고, 많이 써야 하면 대시보드 › Authentication › SMTP Settings에서 별도 메일 서비스를 연결합니다.

## 5. 데이터베이스 바꾸기 (마이그레이션)

DB 구조는 `supabase/migrations/`의 SQL 파일로 관리합니다. 파일 이름 앞의 숫자는 서버에 기록된 버전과 같습니다.

| 파일 | 내용 |
|---|---|
| `20261205094536_tn_schema.sql` | 테이블 8개, 값 검사, RLS 정책, 권한 |
| `20261205094538_tn_storage.sql` | 사진 버킷 `tn-photos`와 폴더별 접근 정책 |
| `20261205094601_tn_fk_indexes.sql` | 외래 키 인덱스 (성능 점검 반영) |
| `20261205155535_tn_photos_allow_jpeg.sql` | 사진 버킷이 JPEG도 받도록 (WebP를 못 만드는 아이폰 Safari용) |
| `20261205164434_tn_photos_size_5mb.sql` | 사진 파일 크기 제한 2MB → 5MB (여유분) |
| `20261210115909_tn_search.sql` | 검색 함수 `tn_search` (여행 제목·여행지, 세 줄 기록, 장소, 일정) |
| `20261210121135_tn_stats.sql` | 통계 함수 `tn_stats` |
| `20261211105211_tn_settings_photo_quality.sql` | 설정에 사진 화질 칸 (`standard`·`high`·`best`) |
| `20261214114629_tn_photos_exif.sql` | 사진 촬영 정보 칸 (카메라·조리개·셔터 속도·ISO·촬영 위치) |
| `20261215132203_tn_visits.sql` | 여행기록 방문 테이블 `tn_visits`와 표시 방식 `tn_settings.atlas_mark` |
| `20261215135402_tn_settings_atlas_fill.sql` | 여행기록 색칠 색 `tn_settings.atlas_fill` |
| `20261216101227_tn_visits_fill_color.sql` | 여행기록 기록마다 색칠 색 `tn_visits.fill_color` |

바꿀 때 순서

1. 새 SQL 파일을 만들고, 먼저 트랜잭션 안에서 시험 실행 후 되돌려 오류가 없는지 확인합니다.
2. Supabase MCP `apply_migration`으로 적용하고, 서버에 기록된 버전으로 파일 이름을 맞춥니다.
3. Supabase MCP `get_advisors`(security, performance)로 경고를 확인합니다.
4. Supabase MCP `generate_typescript_types`로 `src/lib/database.types.ts`를 다시 만듭니다.

## 6. 무료 요금제에서 알아 둘 것

- 무료 프로젝트는 7일 동안 사용이 적으면 **일시 중지**됩니다. 앱이 열리지 않으면 대시보드에서 프로젝트를 열어 **Resume project**를 누릅니다(멈춘 지 90일 안). 자세한 내용은 [운영 안내](operations.md) 1절에 있습니다.
- 저장 용량과 전송량에 한도가 있습니다. 사진은 앱에서 줄여 올리지만(기본 화질 긴 변 1600px, 썸네일 800px), 무료 요금제는 DB 백업 파일을 받을 수 없으므로 주기적으로 JSON 내보내기로 백업해 두기를 권합니다([운영 안내](operations.md) 2절).
- 요금제 한도와 정책은 바뀔 수 있으니 Supabase 공식 문서를 함께 확인합니다.
