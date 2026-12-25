import type { Action, Capability, CompareOp, Condition, Id, Scene, Trigger } from '../../types.ts'
import { valueKind, type DeviceInfo } from '../../engine/iot.ts'
import { Input, Select } from '../ui.tsx'
import { CapabilitySelect, DeviceSelect, ValueInput } from './common.tsx'
import { controllableCaps, initialValue, triggerCaps } from './drafts.ts'

/** 자동화 편집기의 트리거·조건·동작 입력 줄들 */

const OP_LABEL: Record<CompareOp, string> = { eq: '=', neq: '≠', gt: '>', lt: '<', changed: '바뀌면' }

function opsFor(cap: Capability, allowChanged: boolean): CompareOp[] {
  const k = valueKind(cap)
  const base: CompareOp[] = k === 'event' ? [] : k === 'number' ? ['eq', 'gt', 'lt'] : ['eq', 'neq']
  return allowChanged ? [...base, 'changed'] : base.length ? base : ['eq']
}

/** 기기·기능이 바뀌었을 때 나머지 값을 맞춰 준다 */
function fitDevice<T extends { spotId: Id; capability: Capability; value?: unknown }>(row: T, spotId: Id, devices: DeviceInfo[], capsOf: (d: DeviceInfo) => Capability[]): T {
  const d = devices.find((x) => x.spot.id === spotId)
  const caps = d ? capsOf(d) : []
  const cap = caps.includes(row.capability) ? row.capability : (caps[0] ?? row.capability)
  return { ...row, spotId, capability: cap, value: cap === row.capability ? row.value : initialValue(cap) }
}

const row = 'flex flex-wrap items-center gap-1.5'

export function TriggerFields({ trigger, devices, onChange }: { trigger: Trigger; devices: DeviceInfo[]; onChange: (t: Trigger) => void }) {
  switch (trigger.type) {
    case 'device': {
      const pool = devices.filter((d) => triggerCaps(d).length)
      const d = pool.find((x) => x.spot.id === trigger.spotId)
      const ops = opsFor(trigger.capability, true)
      return (
        <div className={row}>
          <DeviceSelect devices={pool} value={trigger.spotId} onChange={(id) => onChange(normalizeOp(fitDevice(trigger, id, pool, triggerCaps)))} />
          {d ? <CapabilitySelect caps={triggerCaps(d)} value={trigger.capability} onChange={(c) => onChange(normalizeOp({ ...trigger, capability: c, value: initialValue(c) }))} /> : null}
          {ops.length > 1 ? (
            <Select aria-label="비교" value={trigger.op} onChange={(e) => onChange({ ...trigger, op: e.target.value as CompareOp })} className="w-24">
              {ops.map((o) => (
                <option key={o} value={o}>
                  {OP_LABEL[o]}
                </option>
              ))}
            </Select>
          ) : null}
          {trigger.op !== 'changed' ? <ValueInput cap={trigger.capability} value={trigger.value} onChange={(v) => onChange({ ...trigger, value: v })} /> : null}
        </div>
      )
    }
    case 'time':
      return (
        <div className={row}>
          <span className="text-[13px] text-ink-2">매일</span>
          <Input aria-label="시각" type="time" value={trigger.at} onChange={(e) => onChange({ ...trigger, at: e.target.value })} className="w-32" />
        </div>
      )
    case 'sun':
      return (
        <div className={row}>
          <Select aria-label="해" value={trigger.event} onChange={(e) => onChange({ ...trigger, event: e.target.value as 'sunrise' | 'sunset' })}>
            <option value="sunrise">일출</option>
            <option value="sunset">일몰</option>
          </Select>
          <Input aria-label="오프셋(분)" type="number" step={5} min={-240} max={240} value={trigger.offsetMin} onChange={(e) => onChange({ ...trigger, offsetMin: Number(e.target.value) || 0 })} className="w-24" />
          <span className="text-[12.5px] text-ink-3">분 (음수 = 전, 양수 = 후)</span>
        </div>
      )
    case 'presence':
      return (
        <Select aria-label="재실" value={String(trigger.home)} onChange={(e) => onChange({ ...trigger, home: e.target.value === 'true' })}>
          <option value="false">모두 외출하면</option>
          <option value="true">집에 돌아오면</option>
        </Select>
      )
    case 'manual':
      return <p className="text-[12.5px] text-ink-3">버튼이나 다른 자동화로 직접 실행해요. Home Assistant에서는 이벤트로 실행돼요.</p>
  }
}

function normalizeOp(t: Extract<Trigger, { type: 'device' }>): Trigger {
  const ops = opsFor(t.capability, true)
  return ops.includes(t.op) ? t : { ...t, op: ops[0] }
}

export function ConditionFields({ cond, devices, onChange }: { cond: Condition; devices: DeviceInfo[]; onChange: (c: Condition) => void }) {
  switch (cond.type) {
    case 'time-range':
      return (
        <div className={row}>
          <Input aria-label="시작 시각" type="time" value={cond.from} onChange={(e) => onChange({ ...cond, from: e.target.value })} className="w-32" />
          <span className="text-ink-3">~</span>
          <Input aria-label="끝 시각" type="time" value={cond.to} onChange={(e) => onChange({ ...cond, to: e.target.value })} className="w-32" />
          <span className="text-[12px] text-ink-3">자정을 넘어도 돼요</span>
        </div>
      )
    case 'presence':
      return (
        <Select aria-label="재실" value={String(cond.home)} onChange={(e) => onChange({ ...cond, home: e.target.value === 'true' })}>
          <option value="true">집에 있을 때</option>
          <option value="false">외출 중일 때</option>
        </Select>
      )
    case 'device': {
      const pool = devices.filter((d) => triggerCaps(d).some((c) => valueKind(c) !== 'event'))
      const capsOf = (d: DeviceInfo) => triggerCaps(d).filter((c) => valueKind(c) !== 'event')
      const d = pool.find((x) => x.spot.id === cond.spotId)
      const ops = opsFor(cond.capability, false) as Exclude<CompareOp, 'changed'>[]
      return (
        <div className={row}>
          <DeviceSelect devices={pool} value={cond.spotId} onChange={(id) => onChange(fitCondOp(fitDevice(cond, id, pool, capsOf)))} />
          {d ? <CapabilitySelect caps={capsOf(d)} value={cond.capability} onChange={(c) => onChange(fitCondOp({ ...cond, capability: c, value: initialValue(c) }))} /> : null}
          <Select aria-label="비교" value={cond.op} onChange={(e) => onChange({ ...cond, op: e.target.value as Exclude<CompareOp, 'changed'> })} className="w-20">
            {ops.map((o) => (
              <option key={o} value={o}>
                {OP_LABEL[o]}
              </option>
            ))}
          </Select>
          <ValueInput cap={cond.capability} value={cond.value} onChange={(v) => onChange({ ...cond, value: v })} />
        </div>
      )
    }
  }
}

function fitCondOp(c: Extract<Condition, { type: 'device' }>): Condition {
  const ops = opsFor(c.capability, false)
  return ops.includes(c.op) ? c : { ...c, op: 'eq' }
}

export function ActionFields({ action, devices, scenes, onChange }: { action: Action; devices: DeviceInfo[]; scenes: Scene[]; onChange: (a: Action) => void }) {
  switch (action.type) {
    case 'set': {
      const pool = devices.filter((d) => controllableCaps(d).length)
      const d = pool.find((x) => x.spot.id === action.spotId)
      return (
        <div className={row}>
          <DeviceSelect devices={pool} value={action.spotId} onChange={(id) => onChange(fitDevice(action, id, pool, controllableCaps))} />
          {d ? <CapabilitySelect caps={controllableCaps(d)} value={action.capability} onChange={(c) => onChange({ ...action, capability: c, value: initialValue(c) })} /> : null}
          <ValueInput cap={action.capability} value={action.value} onChange={(v) => onChange({ ...action, value: v })} />
        </div>
      )
    }
    case 'scene':
      return (
        <Select aria-label="장면" value={action.sceneId} onChange={(e) => onChange({ ...action, sceneId: e.target.value })}>
          {!scenes.some((s) => s.id === action.sceneId) ? <option value="">{scenes.length ? '장면 선택…' : '장면이 없어요 — 장면 탭에서 만드세요'}</option> : null}
          {scenes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      )
    case 'notify':
      return <Input aria-label="알림 내용" placeholder="예: 현관문이 열렸어요" value={action.message} onChange={(e) => onChange({ ...action, message: e.target.value })} className="w-full min-w-0 sm:w-80" />
    case 'delay':
      return (
        <div className={row}>
          <Input aria-label="대기 시간(초)" type="number" min={1} step={10} value={action.seconds} onChange={(e) => onChange({ ...action, seconds: Math.max(0, Number(e.target.value) || 0) })} className="w-24" />
          <span className="text-[12.5px] text-ink-3">초 기다린 뒤 다음 동작</span>
        </div>
      )
  }
}
