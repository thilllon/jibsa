import { useEffect, useState, type InputHTMLAttributes } from 'react'
import { Input } from '../ui.tsx'

/**
 * 숫자 입력. 타이핑 중 빈칸·"-" 같은 중간 상태를 허용하려고 문자열을 따로 들고,
 * 유효한 숫자일 때만 onCommit 한다. 바깥 값이 바뀌면 따라간다.
 */
export function NumberField({
  value,
  onCommit,
  min,
  max,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'type'> & {
  value: number
  onCommit: (n: number) => void
  min?: number
  max?: number
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => {
    setText((t) => (Number(t) === value && t.trim() !== '' ? t : String(value)))
  }, [value])

  return (
    <Input
      {...rest}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() === '' || !Number.isFinite(n)) return
        if (min != null && n < min) return
        if (max != null && n > max) return
        onCommit(n)
      }}
      onBlur={(e) => {
        setText(String(value))
        rest.onBlur?.(e)
      }}
    />
  )
}
