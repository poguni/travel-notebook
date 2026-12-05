import { useCallback, useEffect, useRef, useState } from 'react'

// 자동 저장 (구현 계획 4.5)
// - 입력을 멈추고 1초 뒤 저장, 실패하면 3번까지 다시 시도
// - 저장 전 내용은 localStorage에 임시 보관해 새로 고침·네트워크 오류에도 잃지 않음 (저장되면 지움)
// - 인터넷이 다시 연결되면 저장하지 못한 내용을 바로 저장

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

const DELAY_MS = 1000
const RETRIES = 3
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 저장하지 못하고 남은 임시 내용 */
export function readDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

interface AutosaveOptions<T> {
  /** 임시 보관 이름 (예: tn-draft:lines:<쪽 id>) */
  draftKey: string
  value: T
  /** 서버에 이미 저장된 값 */
  savedValue: T
  save: (value: T) => Promise<void>
  /** 다시 시도 사이 기다리는 시간의 기준 (테스트에서 줄임) */
  retryDelayMs?: number
}

export function useAutosave<T>({
  draftKey,
  value,
  savedValue,
  save,
  retryDelayMs = 500,
}: AutosaveOptions<T>) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const saveRef = useRef(save)
  const valueRef = useRef(value)
  const lastSaved = useRef(JSON.stringify(savedValue))
  // 저장 요청이 겹쳐도 입력한 순서대로 저장되도록 줄을 세웁니다
  const queue = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(() => {
    const v = valueRef.current
    const json = JSON.stringify(v)
    if (json === lastSaved.current) return
    setStatus('saving')
    queue.current = queue.current.then(async () => {
      if (json === lastSaved.current) return
      for (let attempt = 0; attempt <= RETRIES; attempt++) {
        try {
          await saveRef.current(v)
          lastSaved.current = json
          if (JSON.stringify(valueRef.current) === json) {
            localStorage.removeItem(draftKey)
            setStatus('saved')
          }
          return
        } catch {
          if (attempt < RETRIES) await sleep(retryDelayMs * 2 ** attempt)
        }
      }
      setStatus('error')
    })
  }, [draftKey, retryDelayMs])

  useEffect(() => {
    valueRef.current = value
    const json = JSON.stringify(value)
    if (json === lastSaved.current) return
    localStorage.setItem(draftKey, json)
    const timer = setTimeout(flush, DELAY_MS)
    return () => clearTimeout(timer)
  }, [value, draftKey, flush])

  useEffect(() => {
    window.addEventListener('online', flush)
    return () => {
      window.removeEventListener('online', flush)
      // 1초가 지나기 전에 다른 쪽으로 넘어가도 남은 입력을 저장합니다
      flush()
    }
  }, [flush])

  return { status, retry: flush }
}
