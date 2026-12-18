import { useState, type RefObject } from 'react'
import ui from '../../components/ui.module.css'
import { downloadBlob } from '../settings/exportData'
import { mapImageFileName, renderMapPng } from './mapImage'
import type { AtlasName } from './recordRules'
import styles from './RecordsPage.module.css'

/** 지도 그림 저장: 지금 보이는 지도(테마 색·표시 방식·확대 상태 그대로)를 고해상도 PNG로 내려받습니다 */
export function SaveMapButton({
  atlas,
  year,
  boxRef,
}: {
  atlas: AtlasName
  /** 연도별 보기에서 고른 해 (파일 이름에 넣음) */
  year: number | null
  /** 지도 카드. 안의 지도 SVG를 그리고, 카드 바탕색을 그림 바탕으로 씁니다 */
  boxRef: RefObject<HTMLElement | null>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    const box = boxRef.current
    const svg = box?.querySelector<SVGSVGElement>('svg[role="img"]')
    if (!box || !svg) return
    setBusy(true)
    setError('')
    try {
      const blob = await renderMapPng(svg, getComputedStyle(box).backgroundColor)
      downloadBlob(blob, mapImageFileName(atlas, new Date(), year))
    } catch {
      setError('지도 그림을 만들지 못했어요. 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.mapActions}>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <button type="button" className={ui.btnGhost} onClick={() => void save()} disabled={busy}>
        {busy ? '그림을 만드는 중…' : '지도 그림 저장 (PNG)'}
      </button>
    </div>
  )
}
