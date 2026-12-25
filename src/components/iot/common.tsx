import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import type { Capability, Id, StateValue, Transport } from '../../types.ts'
import { useStore } from '../../store.ts'
import { CAPABILITY_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { href } from '../../lib/router.ts'
import { CAP_RANGE, devicesOf, valueKind, type DeviceInfo, type IssueLevel } from '../../engine/iot.ts'
import { Button, EmptyState, Input, Select, cx } from '../ui.tsx'
import { SpotInspector } from '../SpotInspector.tsx'
import { FOCUSABLE } from '../catalog/Modal.tsx'

/** 집의 IoT 기기 목록 (자리·제품·방이 바뀔 때만 다시 계산) */
export function useDevices(): DeviceInfo[] {
  const spots = useStore((s) => s.home.spots)
  const products = useStore((s) => s.home.products)
  const rooms = useStore((s) => s.home.rooms)
  return useMemo(() => devicesOf({ ...useStore.getState().home, spots, products, rooms }), [spots, products, rooms])
}

/** 평면도 SVG·배지에서 쓰는 통신 방식별 색 */
export const TRANSPORT_COLOR: Record<Transport, string> = {
  thread: '#1fa39a',
  zigbee: '#d08a2e',
  zwave: '#8a5a17',
  wifi: '#2f5d8a',
  ble: '#6a5acd',
  ir: '#c2462e',
  ethernet: '#3d4a4f',
  rf433: '#4f8a3c',
}

export function primaryTransport(d: DeviceInfo): Transport | undefined {
  return d.iot.provides?.[0] ?? d.iot.transports[0]
}

export function TransportBadges({ transports, className }: { transports: Transport[]; className?: string }) {
  if (!transports.length) return <span className="text-ink-3">—</span>
  return (
    <span className={cx('inline-flex flex-wrap gap-1', className)}>
      {transports.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-sunken px-1.5 py-0.5 text-[11.5px] font-medium leading-4 text-ink-2">
          <span aria-hidden className="size-2 rounded-full" style={{ background: TRANSPORT_COLOR[t] }} />
          {TRANSPORT_LABEL[t]}
        </span>
      ))}
    </span>
  )
}

export const LEVEL_INFO: Record<IssueLevel, { label: string; tone: 'brick' | 'oak' | 'volt'; box: string }> = {
  error: { label: '문제', tone: 'brick', box: 'border-brick/40 bg-brick-soft/40' },
  warn: { label: '주의', tone: 'oak', box: 'border-oak/50 bg-oak-soft/40' },
  info: { label: '참고', tone: 'volt', box: 'border-line bg-surface' },
}

/** 기기가 하나도 없을 때 */
export function NoDevices() {
  return (
    <EmptyState
      title="아직 IoT 기기가 없어요"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <a href={href('/app/spots')} className="inline-flex h-10 items-center rounded-lg bg-ink px-3.5 text-sm font-medium text-paper hover:bg-ink-2">
            자리별 제품 고르기
          </a>
          <a href={href('/app/catalog')} className="inline-flex h-10 items-center rounded-lg bg-surface px-3.5 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken">
            카탈로그 보기
          </a>
        </div>
      }
    >
      자리에 조명·스위치·센서·허브·도어록처럼 IoT 스펙이 있는 제품을 고르면 여기서 기기가 돼요. 카탈로그의 <b>조명·IoT</b> 묶음에서 찾아보세요. 그다음 네트워크 점검, 자동화, 시뮬레이터, Home Assistant 내보내기를 쓸 수 있어요.
    </EmptyState>
  )
}

/** 오른쪽에서 열리는 자리 상세 패널 */
export function SpotDrawer({ spotId, onClose }: { spotId: Id | undefined; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!spotId) return
    const prev = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [spotId, onClose])
  // aria-modal이므로 Tab이 뒤쪽 화면으로 새지 않게 패널 안에서 돈다
  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const el = panel.current
    if (e.key !== 'Tab' || !el || !el.contains(e.target as Node)) return
    const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement)
    if (!items.length) {
      e.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  if (!spotId) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" tabIndex={-1} aria-label="패널 닫기" className="absolute inset-0 bg-ink/25" onClick={onClose} />
      <div ref={panel} tabIndex={-1} onKeyDown={trapTab} role="dialog" aria-modal="true" aria-label="자리 상세" className="relative h-full w-full max-w-md overflow-y-auto bg-surface shadow-pop outline-none">
        <SpotInspector spotId={spotId} onClose={onClose} />
      </div>
    </div>
  )
}

/** 기기 고르기 (조건에 맞는 기기만) */
export function DeviceSelect({
  devices,
  value,
  onChange,
  label = '기기',
}: {
  devices: DeviceInfo[]
  value: Id
  onChange: (spotId: Id) => void
  label?: string
}) {
  const known = devices.some((d) => d.spot.id === value)
  return (
    <Select aria-label={label} value={known ? value : ''} onChange={(e) => onChange(e.target.value)} className="min-w-0">
      {!known ? <option value="">기기 선택…</option> : null}
      {devices.map((d) => (
        <option key={d.spot.id} value={d.spot.id}>
          {d.room ? `${d.room.name} · ` : ''}
          {d.spot.name}
        </option>
      ))}
    </Select>
  )
}

export function CapabilitySelect({ caps, value, onChange }: { caps: Capability[]; value: Capability; onChange: (c: Capability) => void }) {
  return (
    <Select aria-label="기능" value={caps.includes(value) ? value : ''} onChange={(e) => onChange(e.target.value as Capability)}>
      {!caps.includes(value) ? <option value="">기능 선택…</option> : null}
      {caps.map((c) => (
        <option key={c} value={c}>
          {CAPABILITY_LABEL[c]}
        </option>
      ))}
    </Select>
  )
}

const BOOL_OPTIONS: Partial<Record<Capability, [string, string]>> = {
  onoff: ['켜기', '끄기'],
  motion: ['감지', '없음'],
  occupancy: ['재실', '비어 있음'],
  contact: ['열림', '닫힘'],
  leak: ['누수', '정상'],
  smoke: ['연기', '정상'],
  lock: ['잠금', '열림'],
  fan: ['켜기', '끄기'],
  media: ['재생', '끄기'],
  vacuum: ['청소', '복귀'],
}

/** 기능에 맞는 값 입력 (켜기/끄기, 숫자, 색) */
export function ValueInput({ cap, value, onChange }: { cap: Capability; value: StateValue | undefined; onChange: (v: StateValue) => void }) {
  const kind = valueKind(cap)
  if (kind === 'bool') {
    const [t, f] = BOOL_OPTIONS[cap] ?? ['참', '거짓']
    return (
      <Select aria-label="값" value={value === false ? 'false' : 'true'} onChange={(e) => onChange(e.target.value === 'true')}>
        <option value="true">{t}</option>
        <option value="false">{f}</option>
      </Select>
    )
  }
  if (kind === 'color') {
    return <input aria-label="색" type="color" value={typeof value === 'string' ? value : '#ffd9a0'} onChange={(e) => onChange(e.target.value)} className="h-9 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1" />
  }
  if (kind === 'event') return <span className="self-center text-[12.5px] text-ink-3">누름</span>
  const r = CAP_RANGE[cap] ?? { min: 0, max: 100, step: 1 }
  return (
    <Input
      aria-label="값"
      type="number"
      inputMode="decimal"
      min={r.min}
      max={r.max}
      step={r.step}
      value={typeof value === 'number' ? value : ''}
      onChange={(e) => onChange(e.target.value === '' ? r.min : Number(e.target.value))}
      className="w-24"
    />
  )
}

/** 아이콘 버튼 (aria-label 필수) */
export function IconButton({ label, onClick, children, disabled, className }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken disabled:opacity-35', className)}
    >
      {children}
    </button>
  )
}

/** 켜기/끄기 스위치 */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors', checked ? 'bg-volt' : 'bg-line')}
    >
      <span className={cx('absolute size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  )
}

/** 복사 버튼 (잠깐 "복사됨" 표시) */
export function CopyButton({ text, label = '복사' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Button
      size="sm"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => setDone(true),
          () => setDone(false),
        )
      }}
    >
      {done ? '복사됨' : label}
    </Button>
  )
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-[12.5px] text-ink-3">{children}</span>
}

