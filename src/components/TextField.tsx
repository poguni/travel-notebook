import { useId, type InputHTMLAttributes } from 'react'
import ui from './ui.module.css'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> {
  label: string
  /** 입력 칸 아래 도움말. 화면 낭독기는 이름과 따로 읽습니다 (aria-describedby). */
  hint?: string
}

/** 이름표·입력 칸·도움말 한 묶음 */
export function TextField({ label, hint, ...input }: TextFieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={ui.field}>
      <label className={ui.label} htmlFor={id}>
        {label}
      </label>
      <input id={id} className={ui.input} aria-describedby={hintId} {...input} />
      {hint && (
        <span id={hintId} className={ui.hint}>
          {hint}
        </span>
      )}
    </div>
  )
}
