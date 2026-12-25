import { useId, useRef, useState } from 'react'
import { Button, cx } from '../ui.tsx'
import type { UploadState } from './useUpload.ts'

/** 파일 끌어다 놓기·고르기·카메라. compact면 한 줄 바 */
export function UploadZone({
  onFiles,
  state,
  onDismiss,
  compact,
  roomName,
}: {
  onFiles: (files: FileList | null) => void
  state: UploadState
  onDismiss: () => void
  compact?: boolean
  /** 지금 고른 방 이름. 있으면 그 방으로 바로 들어간다 */
  roomName?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const hintId = useId()

  const inputs = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onFiles(e.target.files)
          e.target.value = ''
        }}
      />
    </>
  )

  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={compact ? 'secondary' : 'primary'} size={compact ? 'sm' : 'md'} onClick={() => fileRef.current?.click()} disabled={state.busy} aria-describedby={hintId}>
        사진 고르기
      </Button>
      <Button variant="secondary" size={compact ? 'sm' : 'md'} onClick={() => camRef.current?.click()} disabled={state.busy} className="sm:hidden">
        📷 바로 찍기
      </Button>
    </div>
  )

  return (
    <div>
      <div
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          setOver(false)
          onFiles(e.dataTransfer.files)
        }}
        className={cx(
          'rounded-xl border border-dashed transition-colors',
          over ? 'border-volt bg-volt-soft' : 'border-line bg-surface/60',
          compact ? 'flex flex-wrap items-center gap-3 px-3 py-2' : 'flex flex-col items-center gap-3 px-6 py-10 text-center',
        )}
      >
        {inputs}
        {compact ? (
          <>
            {buttons}
            <p id={hintId} className="min-w-0 flex-1 text-[12.5px] text-ink-3">
              {state.busy ? `줄이고 위치정보 지우는 중… ${state.done}/${state.total}` : `여기에 끌어다 놓아도 돼요${roomName ? ` · ${roomName}에 추가` : ''}`}
            </p>
          </>
        ) : (
          <>
            <span aria-hidden className="text-3xl">
              🏠
            </span>
            <p className="font-semibold">사진을 끌어다 놓거나 골라 주세요</p>
            <p id={hintId} className="max-w-sm text-[13px] text-ink-3">
              사진은 긴 변 2400px로 줄이고 위치정보(EXIF·GPS)를 지운 뒤 이 브라우저에만 저장해요.
            </p>
            {buttons}
            {state.busy ? (
              <p role="status" className="text-[13px] text-ink-2">
                처리 중… {state.done}/{state.total}
              </p>
            ) : null}
          </>
        )}
      </div>
      {state.failed.length ? (
        <div role="alert" className="mt-2 rounded-lg bg-brick-soft px-3 py-2 text-[12.5px] text-brick">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">{state.failed.length}장을 올리지 못했어요</p>
            <button type="button" onClick={onDismiss} aria-label="닫기" className="-mt-0.5 rounded px-1 hover:bg-white/50">
              ✕
            </button>
          </div>
          <ul className="mt-1 space-y-0.5">
            {state.failed.slice(0, 6).map((f, i) => (
              <li key={i}>
                <b className="font-medium">{f.name}</b> — {f.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
