import { useState } from 'react'
import type { Capability, Id, StateValue } from '../../types.ts'
import { CAPABILITY_LABEL } from '../../lib/labels.ts'
import { CAP_RANGE, formatValue, type DeviceInfo } from '../../engine/iot.ts'
import type { SimEvent } from '../../engine/simulator.ts'
import { Button, Card, cx } from '../ui.tsx'
import { Toggle } from './common.tsx'

/** 시뮬레이터 기기 조작판: 조명 켜기, 모션·문 열림 발생, 수치 슬라이더 */

type State = Partial<Record<Capability, StateValue>>

/** 놓을 때만 값을 보내는 슬라이더 (드래그 중 이벤트가 쏟아지지 않게) */
function CommitSlider({ cap, value, onCommit, label }: { cap: Capability; value: number; onCommit: (v: number) => void; label: string }) {
  const r = CAP_RANGE[cap] ?? { min: 0, max: 100, step: 1 }
  const [local, setLocal] = useState<number | null>(null)
  const shown = local ?? value
  const commit = () => {
    if (local !== null && local !== value) onCommit(local)
    setLocal(null)
  }
  return (
    <label className="flex min-w-0 items-center gap-2 text-[12.5px]">
      <span className="w-16 shrink-0 text-ink-3">{CAPABILITY_LABEL[cap]}</span>
      <input
        type="range"
        aria-label={label}
        min={r.min}
        max={r.max}
        step={r.step}
        value={shown}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="min-w-0 flex-1 accent-[var(--color-volt)]"
      />
      <span className="w-20 shrink-0 text-right font-medium tabular-nums">{formatValue(cap, shown)}</span>
    </label>
  )
}

const SLIDER_CAPS: Capability[] = ['brightness', 'colorTemp', 'cover', 'thermostat', 'temperature', 'humidity', 'co2', 'pm25', 'illuminance', 'power']
const TOGGLE_CAPS: Capability[] = ['onoff', 'fan', 'media', 'vacuum', 'lock']
const SENSOR_BUTTONS: Capability[] = ['motion', 'occupancy', 'contact', 'leak', 'smoke']

function DeviceCard({ d, st, send }: { d: DeviceInfo; st: State; send: (e: SimEvent) => void }) {
  const caps = d.iot.capabilities
  const set = (capability: Capability, value: StateValue) => send({ type: 'set', spotId: d.spot.id, capability, value })
  const name = d.spot.name
  const lit = st.onoff === true

  return (
    <div className={cx('flex flex-col gap-1.5 rounded-lg p-2.5', lit ? 'bg-oak-soft/60' : 'bg-paper')}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold" title={name}>
          {name}
        </span>
        {caps.includes('lock') ? <span className={cx('text-[12px] font-medium', st.lock ? 'text-leaf' : 'text-brick')}>{formatValue('lock', st.lock)}</span> : null}
      </div>
      {TOGGLE_CAPS.filter((c) => caps.includes(c)).map((c) => (
        <label key={c} className="flex items-center gap-2 text-[12.5px]">
          <Toggle checked={st[c] === true} onChange={(v) => set(c, v)} label={`${name} ${CAPABILITY_LABEL[c]}`} />
          <span className="text-ink-2">
            {CAPABILITY_LABEL[c]} · {formatValue(c, st[c])}
          </span>
        </label>
      ))}
      {SENSOR_BUTTONS.filter((c) => caps.includes(c)).map((c) => {
        const on = st[c] === true
        if (c === 'motion' || c === 'occupancy') {
          return (
            <div key={c} className="flex items-center gap-2">
              <Button size="sm" variant={on ? 'volt' : 'secondary'} onClick={() => set(c, true)} aria-label={`${name} 움직임 발생`}>
                {on ? '감지 중' : '움직임 발생'}
              </Button>
              <span className="text-[11.5px] text-ink-3">{c === 'motion' ? '2분 뒤 자동 해제' : CAPABILITY_LABEL[c]}</span>
            </div>
          )
        }
        const [onText, offText] = c === 'contact' ? ['열기', '닫기'] : ['발생', '해제']
        return (
          <div key={c} className="flex items-center gap-2">
            <Button size="sm" variant={on ? (c === 'contact' ? 'secondary' : 'danger') : 'secondary'} onClick={() => set(c, !on)} aria-label={`${name} ${CAPABILITY_LABEL[c]} ${on ? offText : onText}`}>
              {CAPABILITY_LABEL[c]} {on ? offText : onText}
            </Button>
            <span className={cx('text-[12px] font-medium', on && c !== 'contact' ? 'text-brick' : 'text-ink-3')}>{formatValue(c, st[c])}</span>
          </div>
        )
      })}
      {caps.includes('button') ? (
        <Button size="sm" className="self-start" onClick={() => set('button', 'single')}>
          버튼 누르기
        </Button>
      ) : null}
      {SLIDER_CAPS.filter((c) => caps.includes(c) && typeof st[c] === 'number').map((c) => (
        <CommitSlider key={c} cap={c} value={st[c] as number} onCommit={(v) => set(c, v)} label={`${name} ${CAPABILITY_LABEL[c]}`} />
      ))}
    </div>
  )
}

export function DeviceControls({ devices, states, send }: { devices: DeviceInfo[]; states: Record<Id, State>; send: (e: SimEvent) => void }) {
  const groups = new Map<string, { name: string; items: DeviceInfo[] }>()
  for (const d of devices) {
    // 허브·AP는 조작할 게 없어서 뺀다
    if (!d.iot.capabilities.some((c) => c !== 'camera')) continue
    const key = d.room?.id ?? '_none'
    const g = groups.get(key) ?? { name: d.room?.name ?? '방 없음', items: [] }
    g.items.push(d)
    groups.set(key, g)
  }
  if (!groups.size) return <p className="text-[13px] text-ink-3">조작할 수 있는 기기가 없어요.</p>
  return (
    <div className="flex flex-col gap-3">
      {[...groups.entries()].map(([key, g]) => (
        <Card key={key} className="p-3">
          <h4 className="mb-2 text-[13px] font-bold text-ink-2">{g.name}</h4>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((d) => (
              <DeviceCard key={d.spot.id} d={d} st={states[d.spot.id] ?? {}} send={send} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}
