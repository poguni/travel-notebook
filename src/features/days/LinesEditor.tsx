import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SaveStatusText } from '../../components/SaveStatusText'
import { readDraft, useAutosave } from '../../lib/useAutosave'
import { tripKeys } from '../trips/api'
import { dayKeys, saveLines, type Day, type DayDetail } from './api'
import { Icon } from '../../components/icons/Icon'
import { LINE_MAX, LINES_MAX, cleanLines, linesForEdit } from './dayRules'
import styles from './LinesEditor.module.css'

const COUNT_WORDS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

/** 세 줄 기록 (PRD F-04): 줄마다 60자, 입력을 멈추면 자동 저장 */
export function LinesEditor({ day, limit }: { day: Day; limit: number }) {
  const queryClient = useQueryClient()
  const draftKey = `tn-draft:lines:${day.id}`
  // 저장하지 못한 임시 내용이 있으면 그것부터 보여 줍니다 (새로 고침·오프라인 대비)
  const [lines, setLines] = useState(() =>
    linesForEdit(readDraft<string[]>(draftKey) ?? day.lines, limit),
  )
  const inputs = useRef<(HTMLTextAreaElement | null)[]>([])
  // "한 줄 더하기"로 만든 칸에 바로 글을 쓸 수 있게 옮길 자리
  const focusLine = useRef<number | null>(null)
  useEffect(() => {
    if (focusLine.current === null) return
    inputs.current[focusLine.current]?.focus()
    focusLine.current = null
  }, [lines])

  // 긴 줄은 다음 행으로 넘겨 다 보이게: 내용 높이에 맞춰 칸을 늘립니다 (글씨가 큰 손글씨 테마·작은 화면)
  useLayoutEffect(() => {
    function fit() {
      for (const el of inputs.current) {
        if (!el) continue
        el.style.height = 'auto'
        el.style.height = `${el.scrollHeight}px`
      }
    }
    fit()
    window.addEventListener('resize', fit)
    // 테마를 바꾸면 글꼴 크기가 달라지므로 글꼴을 다 불러온 뒤에도 맞춥니다
    document.fonts?.ready.then(fit)
    return () => window.removeEventListener('resize', fit)
  }, [lines])
  const value = useMemo(() => cleanLines(lines), [lines])
  const savedValue = useMemo(() => cleanLines(day.lines), [day.lines])

  const { status, retry } = useAutosave({
    draftKey,
    value,
    savedValue,
    save: async (value) => {
      await saveLines(day.id, value)
      // 다른 쪽에 갔다 돌아와도 방금 저장한 내용이 보이도록 캐시도 고칩니다
      queryClient.setQueryData<DayDetail | null>(dayKeys.detail(day.trip_id, day.date), (old) =>
        old ? { ...old, day: { ...old.day, lines: value } } : old,
      )
      // 표지의 쪽 목록·책장 수치에 바로 반영
      await queryClient.invalidateQueries({ queryKey: tripKeys.detail(day.trip_id), exact: true })
      await queryClient.invalidateQueries({ queryKey: tripKeys.shelf, exact: true })
    },
  })

  const title = limit === 3 ? '세 줄 기록' : `${COUNT_WORDS[limit] ?? limit} 줄 기록`

  return (
    <section className={styles.col} aria-labelledby={`lines-${day.id}`}>
      <div className={styles.head}>
        <h2 id={`lines-${day.id}`} className={styles.sec}>
          {title}
        </h2>
        <SaveStatusText status={status} onRetry={retry} />
      </div>
      <ol className={styles.lines}>
        {lines.map((text, i) => (
          <li key={i} className={styles.line}>
            <span className={styles.n} aria-hidden="true">
              <span data-only="voyage">{String(i + 1).padStart(2, '0')}</span>
              <span data-only="paper mallang">{i + 1}</span>
            </span>
            <textarea
              rows={1}
              ref={(el) => {
                inputs.current[i] = el
              }}
              className={styles.txt}
              aria-label={`기록 ${i + 1}번째 줄`}
              maxLength={LINE_MAX}
              placeholder={i === 0 && !text ? '오늘 있었던 일을 한 줄로' : undefined}
              value={text}
              onChange={(e) => {
                const next = [...lines]
                // 한 줄 기록이므로 붙여 넣은 줄바꿈은 띄어 쓰기로 바꿉니다
                next[i] = e.target.value.replace(/\s*[\r\n]+\s*/g, ' ')
                setLines(next)
              }}
              onKeyDown={(e) => {
                // Enter로 다음 줄로
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  inputs.current[i + 1]?.focus()
                }
              }}
            />
            <span className={`${styles.cnt} num`} aria-hidden="true">
              {text.length}/{LINE_MAX}
            </span>
          </li>
        ))}
      </ol>
      {/* 정한 줄 수를 채운 뒤에도 하루 최대 줄 수까지 더 적을 수 있습니다 (빈 줄은 저장하지 않음) */}
      {lines.length < LINES_MAX && (
        <button
          type="button"
          className={styles.more}
          onClick={() => {
            focusLine.current = lines.length
            setLines([...lines, ''])
          }}
        >
          <Icon name="plus" size={16} />한 줄 더하기
        </button>
      )}
    </section>
  )
}
