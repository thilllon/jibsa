import { useEffect, useState, type ReactNode } from 'react'
import type { Id, Room } from '../../types.ts'
import { ROOM_KIND_LABEL } from '../../lib/labels.ts'
import { minuteToHHMM } from '../../lib/util.ts'
import { useSim } from '../../engine/simStore.ts'
import { cx, Segmented } from '../ui.tsx'
import { useView, walkInput, type CameraMode, type LightMode } from './viewStore.ts'

/** 3D 캔버스 위에 뜨는 조작 패널들 */

const MODE_OPTIONS: { value: CameraMode; label: string }[] = [
  { value: 'dollhouse', label: '돌하우스' },
  { value: 'walk', label: '방 안' },
  { value: 'top', label: '평면 위' },
]

const LIGHT_OPTIONS: { value: LightMode; label: string }[] = [
  { value: 'sim', label: '시뮬레이터' },
  { value: 'on', label: '모두 켬' },
  { value: 'off', label: '모두 끔' },
]

function Toggle({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx('h-8 rounded-md px-2.5 text-[12.5px] font-medium transition-colors', on ? 'bg-ink text-paper' : 'bg-surface/90 text-ink-2 shadow-card hover:bg-sunken')}
    >
      {children}
    </button>
  )
}

export function TopBar() {
  const mode = useView((s) => s.mode)
  const setMode = useView((s) => s.setMode)
  const cutaway = useView((s) => s.cutaway)
  const setCutaway = useView((s) => s.setCutaway)
  const labels = useView((s) => s.labels)
  const setLabels = useView((s) => s.setLabels)
  const lightMode = useView((s) => s.lightMode)
  const setLightMode = useView((s) => s.setLightMode)
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
      <Segmented value={mode} options={MODE_OPTIONS} onChange={setMode} className="bg-surface/90 shadow-card backdrop-blur" />
      {mode === 'dollhouse' && (
        <Toggle on={cutaway} onClick={() => setCutaway(!cutaway)} label="벽을 허리 높이로 잘라 보기">
          단면
        </Toggle>
      )}
      {mode !== 'walk' && (
        <Toggle on={labels} onClick={() => setLabels(!labels)} label="방 이름표 보기">
          이름표
        </Toggle>
      )}
      <label className="flex h-8 items-center gap-1 rounded-md bg-surface/90 pr-1 pl-2 text-[12.5px] text-ink-2 shadow-card">
        <span aria-hidden>💡</span>
        <span className="sr-only">조명</span>
        <select value={lightMode} onChange={(e) => setLightMode(e.target.value as LightMode)} className="h-7 rounded bg-transparent text-[12.5px] font-medium text-ink outline-none" aria-label="조명 상태">
          {LIGHT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

/** 방으로 날아가기 목록. 좁은 화면에서는 선택 상자 */
export function RoomJump({ rooms, current, onJump }: { rooms: Room[]; current?: Id; onJump: (id: Id) => void }) {
  if (!rooms.length) return null
  return (
    <nav aria-label="방으로 이동" className="pointer-events-auto">
      <select
        className="h-8 max-w-40 rounded-md bg-surface/90 px-2 text-[12.5px] font-medium text-ink shadow-card md:hidden"
        value=""
        onChange={(e) => e.target.value && onJump(e.target.value)}
        aria-label="방으로 이동"
      >
        <option value="">방으로 이동…</option>
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <ul className="hidden max-h-[min(52dvh,420px)] w-36 flex-col gap-0.5 overflow-y-auto rounded-lg bg-surface/90 p-1 shadow-card backdrop-blur md:flex">
        <li className="px-2 pt-1 pb-0.5 text-[11px] font-semibold text-ink-3">방으로 이동</li>
        {rooms.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onJump(r.id)}
              className={cx(
                'flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1 text-left text-[12.5px] transition-colors',
                r.id === current ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-sunken',
              )}
            >
              <span className="truncate font-medium">{r.name}</span>
              <span className={cx('shrink-0 text-[10.5px]', r.id === current ? 'text-paper/70' : 'text-ink-3')}>{ROOM_KIND_LABEL[r.kind]}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** 시간 슬라이더: 시뮬레이터 세계 시각을 바꿔 낮·밤을 미리 본다 */
export function TimeBar() {
  const minute = useSim((s) => s.world.minute)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const { world, setWorld } = useSim.getState()
      setWorld({ ...world, minute: (world.minute + 6) % 1440 })
    }, 100)
    return () => clearInterval(t)
  }, [playing])

  const set = (m: number) => {
    const { world, setWorld } = useSim.getState()
    setWorld({ ...world, minute: m })
  }
  const night = minute < 6 * 60 || minute >= 19 * 60
  return (
    <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-lg bg-surface/90 px-2.5 py-1.5 shadow-card backdrop-blur">
      <button
        type="button"
        onClick={() => setPlaying(!playing)}
        aria-label={playing ? '시간 흐름 멈추기' : '시간 흐르게 하기'}
        aria-pressed={playing}
        className="grid size-7 shrink-0 place-items-center rounded-md text-[13px] text-ink-2 hover:bg-sunken"
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <span aria-hidden className="text-[15px]">
        {night ? '🌙' : '☀️'}
      </span>
      <input
        type="range"
        min={0}
        max={1439}
        step={5}
        value={minute}
        onChange={(e) => set(Number(e.target.value))}
        aria-label="시각"
        aria-valuetext={minuteToHHMM(minute)}
        className="h-2 min-w-0 flex-1 accent-[var(--color-oak)]"
      />
      <span className="w-11 shrink-0 text-right font-mono text-[12.5px] font-semibold text-ink">{minuteToHHMM(minute)}</span>
    </div>
  )
}

/** 방 안 모드 화면 이동 버튼 (터치 기기용, 키보드도 같은 입력을 쓴다) */
export function WalkPad() {
  const hold = (k: 'fwd' | 'back' | 'left' | 'right', label: string, icon: string, className: string) => (
    <button
      type="button"
      aria-label={label}
      className={cx('grid size-11 place-items-center rounded-lg bg-surface/90 text-lg text-ink shadow-card select-none active:bg-sunken', className)}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        walkInput[k] = 1
      }}
      onPointerUp={() => (walkInput[k] = 0)}
      onPointerCancel={() => (walkInput[k] = 0)}
      onLostPointerCapture={() => (walkInput[k] = 0)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {icon}
    </button>
  )
  return (
    <div className="pointer-events-auto grid grid-cols-3 grid-rows-2 gap-1">
      {hold('fwd', '앞으로', '▲', 'col-start-2')}
      {hold('left', '왼쪽으로', '◀', 'col-start-1 row-start-2')}
      {hold('back', '뒤로', '▼', 'col-start-2 row-start-2')}
      {hold('right', '오른쪽으로', '▶', 'col-start-3 row-start-2')}
    </div>
  )
}
