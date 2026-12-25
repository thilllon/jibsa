import { useMemo, useState, type ReactNode } from 'react'
import type { Action, Automation, Condition, Trigger } from '../../types.ts'
import { useStore } from '../../store.ts'
import { describeAutomation, validateAutomation, type DeviceInfo } from '../../engine/iot.ts'
import { Button, Card, Field, Input, Select } from '../ui.tsx'
import { IconButton, Toggle } from './common.tsx'
import { ActionFields, ConditionFields, TriggerFields } from './AutomationFields.tsx'
import { defaultAction, defaultCondition, defaultTrigger, move } from './drafts.ts'

const TRIGGER_TYPES: { value: Trigger['type']; label: string }[] = [
  { value: 'device', label: '기기 상태' },
  { value: 'time', label: '시각' },
  { value: 'sun', label: '일출·일몰' },
  { value: 'presence', label: '외출·귀가' },
  { value: 'manual', label: '직접 실행' },
]

const CONDITION_TYPES: { value: Condition['type']; label: string }[] = [
  { value: 'time-range', label: '시간대' },
  { value: 'presence', label: '재실' },
  { value: 'device', label: '기기 상태' },
]

const ACTION_TYPES: { value: Action['type']; label: string }[] = [
  { value: 'set', label: '기기 제어' },
  { value: 'scene', label: '장면' },
  { value: 'notify', label: '알림' },
  { value: 'delay', label: '기다리기' },
]

function Section({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-line-soft pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="flex-1 text-[13px] font-bold text-ink-2">{title}</h4>
        {extra}
      </div>
      {children}
    </section>
  )
}

function AddMenu<T extends string>({ label, options, onAdd }: { label: string; options: { value: T; label: string }[]; onAdd: (v: T) => void }) {
  return (
    <Select
      aria-label={label}
      value=""
      onChange={(e) => {
        if (e.target.value) onAdd(e.target.value as T)
      }}
      className="h-8 text-[13px]"
    >
      <option value="">+ {label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  )
}

export function AutomationEditor({
  initial,
  devices,
  onSave,
  onCancel,
  onSaveAndRun,
}: {
  initial: Automation
  devices: DeviceInfo[]
  onSave: (a: Automation) => void
  onCancel: () => void
  onSaveAndRun: (a: Automation) => void
}) {
  const home = useStore((s) => s.home)
  const [draft, setDraft] = useState(initial)
  const [touched, setTouched] = useState(false)
  const errors = useMemo(() => validateAutomation(home, draft), [home, draft])
  const summary = useMemo(() => describeAutomation(home, draft), [home, draft])
  const patch = (p: Partial<Automation>) => setDraft((d) => ({ ...d, ...p }))

  const trySave = (run: boolean) => {
    setTouched(true)
    if (errors.length) return
    if (run) onSaveAndRun(draft)
    else onSave(draft)
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="이름" className="min-w-0 flex-1">
          <Input value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="예: 복도 야간등" />
        </Field>
        <label className="flex h-9 items-center gap-2 text-[13px] font-medium text-ink-2">
          <Toggle checked={draft.enabled} onChange={(v) => patch({ enabled: v })} label="자동화 켜기" />
          {draft.enabled ? '켜짐' : '꺼짐'}
        </label>
      </div>

      <p className="rounded-lg bg-volt-soft/60 px-3 py-2 text-[13px] leading-relaxed text-volt-ink">{summary}</p>

      <Section
        title="언제 (트리거)"
        extra={
          <Select aria-label="트리거 종류" value={draft.trigger.type} onChange={(e) => patch({ trigger: defaultTrigger(e.target.value as Trigger['type'], devices) })} className="h-8 text-[13px]">
            {TRIGGER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        }
      >
        <TriggerFields trigger={draft.trigger} devices={devices} onChange={(t) => patch({ trigger: t })} />
      </Section>

      <Section title="조건 (모두 만족할 때만)" extra={<AddMenu label="조건 추가" options={CONDITION_TYPES} onAdd={(t) => patch({ conditions: [...draft.conditions, defaultCondition(t, devices)] })} />}>
        {draft.conditions.length === 0 ? <p className="text-[12.5px] text-ink-3">조건 없음 — 트리거가 오면 항상 실행해요.</p> : null}
        {draft.conditions.map((c, i) => (
          <div key={i} className="flex items-start gap-1.5 rounded-lg bg-paper p-2">
            <div className="min-w-0 flex-1">
              <ConditionFields cond={c} devices={devices} onChange={(nc) => patch({ conditions: draft.conditions.map((x, j) => (j === i ? nc : x)) })} />
            </div>
            <IconButton label={`조건 ${i + 1} 삭제`} onClick={() => patch({ conditions: draft.conditions.filter((_, j) => j !== i) })}>
              ✕
            </IconButton>
          </div>
        ))}
      </Section>

      <Section title="무엇을 (동작, 위에서부터 차례로)" extra={<AddMenu label="동작 추가" options={ACTION_TYPES} onAdd={(t) => patch({ actions: [...draft.actions, defaultAction(t, devices, home.scenes[0]?.id)] })} />}>
        {draft.actions.length === 0 ? <p className="text-[12.5px] text-ink-3">동작을 하나 이상 넣으세요.</p> : null}
        <ol className="flex flex-col gap-1.5">
          {draft.actions.map((a, i) => (
            <li key={i} className="flex items-start gap-1.5 rounded-lg bg-paper p-2">
              <span className="mt-2 w-5 shrink-0 text-center text-[12px] font-semibold text-ink-3">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <ActionFields action={a} devices={devices} scenes={home.scenes} onChange={(na) => patch({ actions: draft.actions.map((x, j) => (j === i ? na : x)) })} />
              </div>
              <div className="flex shrink-0">
                <IconButton label={`동작 ${i + 1} 위로`} disabled={i === 0} onClick={() => patch({ actions: move(draft.actions, i, -1) })}>
                  ↑
                </IconButton>
                <IconButton label={`동작 ${i + 1} 아래로`} disabled={i === draft.actions.length - 1} onClick={() => patch({ actions: move(draft.actions, i, 1) })}>
                  ↓
                </IconButton>
                <IconButton label={`동작 ${i + 1} 삭제`} onClick={() => patch({ actions: draft.actions.filter((_, j) => j !== i) })}>
                  ✕
                </IconButton>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {touched && errors.length ? (
        <ul role="alert" className="flex flex-col gap-0.5 rounded-lg bg-brick-soft/60 px-3 py-2 text-[12.5px] text-brick">
          {errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button onClick={() => trySave(true)}>저장하고 시뮬레이터에서 실행</Button>
        <Button variant="primary" onClick={() => trySave(false)}>
          저장
        </Button>
      </div>
    </Card>
  )
}
