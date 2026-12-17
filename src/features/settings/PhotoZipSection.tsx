import { useState } from 'react'
import ui from '../../components/ui.module.css'
import { downloadBlob } from './exportData'
import { buildPhotoZip, collectPhotoEntries, photoZipFileName } from './photoZip'
import styles from './SettingsPage.module.css'

/** 사진 ZIP 내려받기: 쪽 사진과 여행기록 사진을 여행별 폴더로 묶어 ZIP 파일 하나로 */
export function PhotoZipSection({ userId }: { userId: string | undefined }) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function run() {
    if (!userId) return
    setBusy(true)
    setError(null)
    setDone('')
    try {
      const entries = await collectPhotoEntries(userId)
      if (entries.length === 0) {
        setDone('내려받을 사진이 없어요.')
        return
      }
      setProgress({ done: 0, total: entries.length })
      const { blob, saved, failed } = await buildPhotoZip(entries, (d, total) =>
        setProgress({ done: d, total }),
      )
      if (saved === 0) {
        setError('사진을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
        return
      }
      downloadBlob(blob, photoZipFileName())
      setDone(
        failed === 0
          ? `내려받았어요: 사진 ${saved}장`
          : `내려받았어요: 사진 ${saved}장. ${failed}장은 받지 못했어요.`,
      )
      if (failed > 0) setError('받지 못한 사진은 인터넷 연결을 확인하고 다시 눌러 받아 주세요.')
    } catch {
      setError('사진 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setProgress(null)
      setBusy(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="photo-zip-heading">
      <h2 id="photo-zip-heading" className={styles.sec}>
        사진 내려받기
      </h2>
      <p className={styles.help}>
        모든 여행의 사진과 여행기록 사진을 ZIP 파일 하나로 내려받아요. 여행마다 폴더가 나뉘고, 사진
        이름에 날짜가 붙어요. 사진이 많으면 시간이 걸릴 수 있어요.
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div>
        <button className={ui.btnGhost} type="button" onClick={run} disabled={busy || !userId}>
          {progress
            ? `받는 중… ${progress.done}/${progress.total}장`
            : busy
              ? '사진 목록을 모으는 중…'
              : '사진 ZIP으로 내려받기'}
        </button>
      </div>
      <p className={`${styles.help} num`} role="status">
        {done}
      </p>
    </section>
  )
}
