import { useState } from 'react'
import type { Automation, Id } from '../../types.ts'
import { useStore } from '../../store.ts'
import { useSim } from '../../engine/simStore.ts'
import { describeAutomation, validateAutomation, type DeviceInfo } from '../../engine/iot.ts'
import { Badge, Button, Card, EmptyState, cx } from '../ui.tsx'
import { Toggle } from './common.tsx'
import { AutomationEditor } from './AutomationEditor.tsx'
import { newAutomation } from './drafts.ts'

const TRIGGER_BADGE: Record<Automation['trigger']['type'], string> = {
  device: '기기',
  time: '시각',
  sun: '해',
  presence: '재실',
  manual: '직접',
}

export function AutomationsTab({ devices, onRun }: { devices: DeviceInfo[]; onRun: () => void }) {
  const home = useStore((s) => s.home)
  const upsert = useStore((s) => s.upsertAutomation)
  const remove = useStore((s) => s.removeAutomation)
  const dispatch = useSim((s) => s.dispatch)
  const [editing, setEditing] = useState<Automation | null>(null)
  const [confirmId, setConfirmId] = useState<Id | null>(null)

  const run = (a: Automation) => {
    dispatch({ type: 'manual', automationId: a.id })
    onRun()
  }

  const editor = editing ? (
    <AutomationEditor
      key={editing.id}
      initial={editing}
      devices={devices}
      onCancel={() => setEditing(null)}
      onSave={(a) => {
        upsert(a)
        setEditing(null)
      }}
      onSaveAndRun={(a) => {
        upsert(a)
        setEditing(null)
        run(a)
      }}
    />
  ) : null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className={cx('flex min-w-0 flex-col gap-2.5', editing && 'hidden lg:flex')}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-3">자동화 {home.automations.length}개</p>
          <Button variant="primary" size="sm" onClick={() => setEditing(newAutomation(devices))}>
            + 새 자동화
          </Button>
        </div>
        {home.automations.length === 0 ? (
          <EmptyState title="자동화가 없어요" action={<Button onClick={() => setEditing(newAutomation(devices))}>첫 자동화 만들기</Button>}>
            "복도에서 움직이면 밤에만 조명 30%로 켜기"처럼 트리거 → 조건 → 동작을 정해 두면 시뮬레이터에서 바로 돌려볼 수 있어요.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {home.automations.map((a) => {
              const errs = validateAutomation(home, a)
              return (
                <li key={a.id}>
                  <Card className={cx('flex flex-col gap-2 p-3', editing?.id === a.id && 'ring-2 ring-volt')}>
                    <div className="flex items-start gap-2.5">
                      <Toggle checked={a.enabled} onChange={(v) => upsert({ ...a, enabled: v })} label={`${a.name} 켜기`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={cx('text-[14px] font-semibold', !a.enabled && 'text-ink-3')}>{a.name}</span>
                          <Badge>{TRIGGER_BADGE[a.trigger.type]}</Badge>
                          {errs.length ? <Badge tone="brick">확인 필요 {errs.length}</Badge> : null}
                        </div>
                        <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">{describeAutomation(home, a)}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {confirmId === a.id ? (
                        <>
                          <span className="self-center text-[12.5px] text-brick">삭제할까요?</span>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            아니요
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              remove(a.id)
                              setConfirmId(null)
                              if (editing?.id === a.id) setEditing(null)
                            }}
                          >
                            삭제
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(a.id)}>
                            삭제
                          </Button>
                          <Button size="sm" onClick={() => setEditing(a)}>
                            편집
                          </Button>
                          <Button size="sm" variant="volt" onClick={() => run(a)}>
                            시뮬레이터에서 실행
                          </Button>
                        </>
                      )}
                    </div>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <div className="min-w-0">
        {editor ?? (
          <Card className="hidden p-6 text-center text-[13px] text-ink-3 lg:block">
            자동화를 고르거나 새로 만들면 여기서 편집해요.
            <br />
            "시뮬레이터에서 실행"은 조건을 건너뛰고 동작을 바로 돌려요.
          </Card>
        )}
      </div>
    </div>
  )
}
