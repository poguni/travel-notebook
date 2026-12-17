import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ui from '../../components/ui.module.css'
import { EXPORT_TABLES, type ExportTable } from './exportData'
import {
  countExisting,
  ImportError,
  importTables,
  parseImportFile,
  TABLE_LABELS,
  totalRows,
  type ImportFile,
  type ImportMode,
} from './importData'
import styles from './SettingsPage.module.css'

interface Preview {
  name: string
  file: ImportFile
  existing: Record<ExportTable, number>
}

const MODES: [ImportMode, string, string][] = [
  ['skip', '같은 기록은 건너뛰기', '지금 있는 기록은 그대로 두고, 없는 기록만 넣어요.'],
  ['overwrite', '같은 기록은 덮어쓰기', '지금 있는 기록을 파일 내용으로 바꿔요.'],
]

function sumExisting(existing: Record<ExportTable, number>): number {
  return EXPORT_TABLES.reduce((sum, t) => sum + existing[t], 0)
}

/** JSON 가져오기(복원): 내보낸 파일을 고르고, 미리 본 뒤, 같은 id를 어떻게 할지 골라 넣습니다 */
export function ImportSection({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [mode, setMode] = useState<ImportMode>('skip')
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const busy = reading || progress !== null

  async function pick(picked: File) {
    setReading(true)
    setError(null)
    setDone('')
    setPreview(null)
    try {
      const file = parseImportFile(await picked.text())
      if (totalRows(file) === 0) {
        setError('파일에 넣을 기록이 없어요.')
        return
      }
      setPreview({ name: picked.name, file, existing: await countExisting(file) })
      setMode('skip')
    } catch (e) {
      setError(
        e instanceof ImportError
          ? e.message
          : '지금 기록과 견주어 보지 못했어요. 인터넷 연결을 확인하고 다시 골라 주세요.',
      )
    } finally {
      setReading(false)
    }
  }

  async function run() {
    if (!preview || !userId) return
    const { file, existing } = preview
    const total = totalRows(file)
    const same = sumExisting(existing)
    setError(null)
    setProgress({ done: 0, total })
    try {
      await importTables(file, userId, mode, (d, t) => setProgress({ done: d, total: t }))
      setDone(
        `가져왔어요: 새로 넣은 기록 ${total - same}개, ${mode === 'skip' ? '건너뛴' : '덮어쓴'} 기록 ${same}개`,
      )
      setPreview(null)
    } catch (e) {
      const where = e instanceof ImportError ? e.message : '기록을 넣다가 멈췄어요.'
      setError(
        `${where} 이미 넣은 기록은 그대로 있어요. 인터넷 연결을 확인하고 다시 누르면 이어서 넣어요.`,
      )
    } finally {
      setProgress(null)
      // 책장·쪽·지도 등 모든 화면이 새로 넣은 기록을 받도록 새로 불러옵니다
      await queryClient.invalidateQueries()
    }
  }

  const same = preview ? sumExisting(preview.existing) : 0

  return (
    <section className={styles.card} aria-labelledby="import-heading">
      <h2 id="import-heading" className={styles.sec}>
        데이터 가져오기
      </h2>
      <p className={styles.help}>
        데이터 내보내기로 받은 JSON 파일을 다시 넣어요. 넣기 전에 무엇이 들어 있는지 먼저 보여
        드려요. 설정(테마·이름 등)은 지금 값을 그대로 두고, 파일에 없는 기록은 지우지 않아요.
      </p>
      <input
        ref={input}
        className="sr-only"
        type="file"
        accept=".json,application/json"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="import-file"
        onChange={(e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (picked) void pick(picked)
        }}
      />
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      {!preview && (
        <div>
          <button
            className={ui.btnGhost}
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy || !userId}
          >
            {reading ? '파일을 읽는 중…' : 'JSON 파일 고르기'}
          </button>
        </div>
      )}
      {preview && (
        <>
          <div className={styles.preview}>
            <p className={styles.help}>
              <strong>{preview.name}</strong>
              {preview.file.exportedAt && (
                <span className="num">
                  {' '}
                  · 내보낸 때{' '}
                  {new Date(preview.file.exportedAt).toLocaleString('ko-KR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              )}
            </p>
            <ul className={`${styles.counts} num`} aria-label="파일에 든 기록">
              {EXPORT_TABLES.filter((t) => preview.file.tables[t].length > 0).map((t) => {
                const [label, unit] = TABLE_LABELS[t]
                const n = preview.file.tables[t].length
                const ex = preview.existing[t]
                return (
                  <li key={t}>
                    {label} {n}
                    {unit}
                    {ex > 0 && <small> (이미 있음 {ex})</small>}
                  </li>
                )
              })}
            </ul>
            {preview.file.userId && preview.file.userId !== userId && (
              <p className={styles.help}>다른 계정에서 내보낸 파일이에요. 지금 계정으로 넣어요.</p>
            )}
            {preview.file.tables.tn_photos.length + preview.file.tables.tn_visits.length > 0 && (
              <p className={styles.help}>
                사진 파일은 JSON에 들어 있지 않아요. 저장소에 사진이 남아 있을 때만 다시 보여요.
              </p>
            )}
          </div>
          {same > 0 ? (
            <fieldset className={styles.choices} disabled={busy}>
              <legend className={styles.help}>
                지금 계정에 이미 있는 기록이 <span className="num">{same}</span>개 있어요. 어떻게
                할까요?
              </legend>
              {MODES.map(([code, label, help]) => (
                <label key={code} className={styles.choice}>
                  <input
                    type="radio"
                    name="import-mode"
                    value={code}
                    checked={mode === code}
                    onChange={() => setMode(code)}
                  />
                  <span>
                    <b>{label}</b>
                    <small>{help}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <p className={styles.help}>지금 계정에 같은 기록이 없어 모두 새로 넣어요.</p>
          )}
          <div className={styles.row}>
            <button
              className={ui.btnPrimary}
              type="button"
              onClick={run}
              disabled={busy || !userId}
            >
              {progress ? `넣는 중… ${progress.done}/${progress.total}개` : '가져오기'}
            </button>
            <button
              className={ui.btnGhost}
              type="button"
              onClick={() => {
                setPreview(null)
                setError(null)
              }}
              disabled={busy}
            >
              취소
            </button>
          </div>
        </>
      )}
      <p className={`${styles.help} num`} role="status">
        {done}
      </p>
    </section>
  )
}
