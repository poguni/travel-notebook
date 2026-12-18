import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { ThemePicker } from '../../components/ThemePicker'
import ui from '../../components/ui.module.css'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { profileKeys, saveLastExportAt, useBackupInfo } from './api'
import { authErrorMessage } from '../auth/authErrors'
import { DeleteAllSection } from './DeleteAllSection'
import { DisplayNameSection } from './DisplayNameSection'
import { ImportSection } from './ImportSection'
import { PhotoQualitySection } from './PhotoQualitySection'
import { PhotoZipSection } from './PhotoZipSection'
import { ThumbRebuildSection } from './ThumbRebuildSection'
import { collectExport, downloadJson, exportFileName, exportSummary } from './exportData'
import styles from './SettingsPage.module.css'

/** 설정 (/settings): 테마, 표시 이름, 사진 화질, 썸네일 다시 만들기, 데이터 내보내기, 데이터 가져오기, 사진 내려받기, 계정(로그아웃), 데이터 모두 삭제 */
export function SettingsPage() {
  const { user } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function logout() {
    setBusy(true)
    setError(null)
    // 로그아웃되면 RequireAuth가 로그인 화면으로 보냅니다
    const { error } = await supabase.auth.signOut()
    if (error) {
      setError(authErrorMessage(error))
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader crumb="여행 수첩" title="설정" themePicker={false} />
      <section className={styles.card} aria-labelledby="theme-heading">
        <h2 id="theme-heading" className={styles.sec}>
          테마
        </h2>
        <p className={styles.help}>
          테마를 바꿔도 기록과 버튼 위치는 그대로입니다. 고른 테마는 계정에 저장되어 다른 기기에서도
          같게 보입니다.
        </p>
        <ThemePicker variant="inline" />
      </section>
      <DisplayNameSection userId={user?.id} />
      <PhotoQualitySection userId={user?.id} />
      <ThumbRebuildSection userId={user?.id} />
      <ExportSection userId={user?.id} />
      <ImportSection userId={user?.id} />
      <PhotoZipSection userId={user?.id} />
      <section className={styles.card} aria-labelledby="account-heading">
        <h2 id="account-heading" className={styles.sec}>
          계정
        </h2>
        <p className={styles.help}>
          로그인한 이메일: <strong>{user?.email}</strong>
        </p>
        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <div>
          <button className={ui.btnGhost} type="button" onClick={logout} disabled={busy}>
            {busy ? '로그아웃하는 중…' : '로그아웃'}
          </button>
        </div>
      </section>
      <DeleteAllSection userId={user?.id} />
    </>
  )
}

/**
 * 데이터 내보내기 (PRD F-14): 이 계정의 여행 수첩 데이터를 JSON 파일 하나로.
 * 내려받은 때를 계정에 적어 두고, 30일이 지나면 책장에서 백업을 안내합니다.
 */
function ExportSection({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient()
  const lastExportAt = useBackupInfo().data?.lastExportAt
  // 책장의 백업 안내에서 왔으면(#export-heading) 이 칸이 보이게 내립니다
  const { hash } = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (hash === '#export-heading') headingRef.current?.scrollIntoView({ block: 'start' })
  }, [hash])
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function run() {
    if (!userId) return
    setBusy(true)
    setError(null)
    setDone('')
    try {
      const file = await collectExport(userId)
      downloadJson(file, exportFileName())
      setDone(`내려받았어요: ${exportSummary(file)}`)
      // 날짜를 못 적어도 파일은 이미 받았으니 알리지 않고, 다음 내보내기 때 다시 적습니다
      const at = new Date()
      saveLastExportAt(userId, at)
        .then(() => queryClient.invalidateQueries({ queryKey: profileKeys.backup }))
        .catch((e) => console.warn('내보낸 날짜를 저장하지 못했어요', e))
    } catch {
      setError('데이터를 모으지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="export-heading">
      <h2 id="export-heading" ref={headingRef} className={styles.sec}>
        데이터 내보내기
      </h2>
      <p className={styles.help}>
        모든 여행의 기록·장소·경비·준비물·일정을 JSON 파일 하나로 내려받아요. 사진 파일은 들어가지
        않고 저장 위치(경로)만 들어가요.
      </p>
      <p className={`${styles.help} num`}>
        {lastExportAt
          ? `마지막으로 내보낸 날: ${new Date(lastExportAt).toLocaleDateString('ko-KR')}`
          : '아직 내보낸 적이 없어요.'}
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div>
        <button className={ui.btnGhost} type="button" onClick={run} disabled={busy || !userId}>
          {busy ? '모으는 중…' : 'JSON 파일로 내려받기'}
        </button>
      </div>
      <p className={`${styles.help} num`} role="status">
        {done}
      </p>
    </section>
  )
}
