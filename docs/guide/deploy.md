# Vercel 배포 안내

여행 수첩을 Vercel에 올리는 방법입니다. GitHub 저장소를 Vercel에 한 번 연결해 두면, 그 뒤로는 `main`에 푸시할 때마다 자동으로 다시 배포됩니다.

## 1. 처음 한 번: Vercel에 저장소 연결

1. [vercel.com](https://vercel.com)에 GitHub 계정으로 로그인합니다.
2. **Add New… › Project**를 누르고 `travel-notebook` 저장소의 **Import**를 누릅니다.
3. 설정 화면에서 아래를 확인합니다. 대부분 `vercel.json`에 적혀 있어 자동으로 채워집니다.

   | 항목 | 값 |
   |---|---|
   | Framework Preset | Vite |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |

4. **Environment Variables**에 두 값을 넣습니다. `.env.local`과 같은 값입니다.

   | 이름 | 값 |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://exsxsbqrjuwnvdssohae.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | publishable 키 (`sb_publishable_…`) |

   - 값을 찾는 곳은 [Supabase 설정 안내](supabase-setup.md) 2절에 있습니다.
   - **secret 키(`sb_secret_…`)나 service_role 키는 절대 넣지 않습니다.** `VITE_`로 시작하는 값은 빌드할 때 앱 파일에 그대로 들어가 누구나 볼 수 있습니다.
   - 세 환경(Production, Preview, Development)에 모두 넣습니다.

5. **Deploy**를 누릅니다. 1분쯤 뒤 `https://<프로젝트 이름>.vercel.app` 같은 배포 주소가 생깁니다.

> 환경 변수를 나중에 바꾸면 **다시 배포해야** 적용됩니다 (Deployments › 최근 배포 › Redeploy). 값이 빌드할 때 앱 파일에 들어가기 때문입니다.

## 2. 처음 한 번: Supabase에 배포 주소 등록

가입 확인·비밀번호 재설정 메일의 링크가 배포 주소로 돌아오게 합니다.

**Supabase 대시보드 › Authentication › URL Configuration › Redirect URLs**에 **추가**합니다.

```
https://<배포 주소>/**
```

- **Site URL은 바꾸지 않습니다.** 같은 프로젝트를 쓰는 다른 여행 앱의 주소입니다.
- 이미 있는 주소(`http://localhost:5173/**`, 다른 앱 주소)는 지우지 않습니다.
- Vercel의 미리 보기 배포(브랜치마다 생기는 주소)에서는 메일 링크를 쓰지 않으므로 등록하지 않아도 됩니다.

## 3. 배포 뒤 확인

| 확인 | 방법 |
|---|---|
| 앱이 열린다 | 배포 주소를 열면 로그인 화면이 보입니다. 로그인하면 책장이 보입니다. |
| 새로 고침해도 열린다 | 여행 지도 같은 화면에서 새로 고침해도 "404"가 아니라 같은 화면이 다시 보입니다. |
| 기기 사이에 바로 보인다 | 데스크톱에서 하루 쪽에 기록을 적고, 스마트폰에서 새로 고침하면 바로 보입니다. |
| 메일 링크가 돌아온다 | 로그인 화면 › 비밀번호 찾기로 메일을 받아, **같은 브라우저에서** 링크를 열면 새 비밀번호 화면이 열립니다. |
| 자동 확인 | 아래 명령이 배포 주소에서 설정과 Lighthouse 점수를 확인합니다. |

```bash
# PowerShell
$env:PERF_URL="https://<배포 주소>"; npm run perf
# Git Bash
PERF_URL=https://<배포 주소> npm run perf
```

- `tests/perf/deploy.spec.ts`: 화면 주소에서 새로 고침, 빌드 파일 오래 저장, 없는 빌드 파일은 404
- `tests/perf/lighthouse.spec.ts`: 모든 화면의 Lighthouse 모바일 점수(성능 85·접근성 90 이상). 로그인한 화면은 가짜 데이터로 그리므로 실제 계정 데이터는 읽거나 바꾸지 않습니다.

## 4. `vercel.json`이 하는 일

| 설정 | 하는 일 |
|---|---|
| `rewrites` | `/trips/…/map` 같은 화면 주소로 바로 들어오거나 새로 고침해도 `index.html`을 돌려줘 앱이 화면을 그립니다. 단, `/assets/` 아래는 제외합니다. 새로 배포한 뒤 예전 탭이 지난 파일을 찾으면 HTML 대신 404를 받게 해, 엉뚱한 오류 대신 새로 고침으로 해결되게 합니다. |
| `headers` | `/assets/`의 빌드 파일은 이름에 내용 지문이 붙어 있어 내용이 바뀌면 이름도 바뀝니다. 그래서 브라우저가 1년 동안 저장해 두고 다시 받지 않게 합니다. `index.html`은 Vercel 기본값대로 매번 새로 확인합니다. |

## 5. 그 뒤로 배포하기

- `main`에 푸시하면 자동으로 배포됩니다. 다른 브랜치에 푸시하면 미리 보기 주소가 따로 생깁니다.
- 배포가 실패하면 Vercel › Deployments › 실패한 배포 › Build Logs에서 오류를 봅니다. 로컬에서 `npm run build`가 통과하는지 먼저 확인합니다.
- 잘못 배포했다면 Deployments에서 이전 배포의 **Promote to Production**(또는 Instant Rollback)으로 되돌립니다.
