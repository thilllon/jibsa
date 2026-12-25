import { useState } from 'react'
import type { Id, Scene } from '../../types.ts'
import { useStore } from '../../store.ts'
import { useSim } from '../../engine/simStore.ts'
import { deviceLabel, formatValue, type DeviceInfo } from '../../engine/iot.ts'
import { CAPABILITY_LABEL } from '../../lib/labels.ts'
import { uid } from '../../lib/util.ts'
import { Button, Card, EmptyState, Field, Input, cx } from '../ui.tsx'
import { CapabilitySelect, DeviceSelect, IconButton, ValueInput } from './common.tsx'
import { controllableCaps, initialValue } from './drafts.ts'

function newScene(devices: DeviceInfo[]): Scene {
  const d = devices.find((x) => controllableCaps(x).length)
  const cap = d ? controllableCaps(d)[0] : 'onoff'
  return { id: uid('scene'), name: '새 장면', states: d ? [{ spotId: d.spot.id, capability: cap, value: initialValue(cap) }] : [] }
}

export function ScenesTab({ devices, onApply }: { devices: DeviceInfo[]; onApply: () => void }) {
  const home = useStore((s) => s.home)
  const upsert = useStore((s) => s.upsertScene)
  const remove = useStore((s) => s.removeScene)
  const dispatch = useSim((s) => s.dispatch)
  const [editing, setEditing] = useState<Scene | null>(null)
  const [confirmId, setConfirmId] = useState<Id | null>(null)
  const controllable = devices.filter((d) => controllableCaps(d).length)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className={cx('flex min-w-0 flex-col gap-2.5', editing && 'hidden lg:flex')}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-ink-3">장면 {home.scenes.length}개 · 여러 기기 상태를 한 번에 바꾸는 묶음</p>
          <Button variant="primary" size="sm" disabled={!controllable.length} onClick={() => setEditing(newScene(devices))}>
            + 새 장면
          </Button>
        </div>
        {home.scenes.length === 0 ? (
          <EmptyState title="장면이 없어요" action={controllable.length ? <Button onClick={() => setEditing(newScene(devices))}>첫 장면 만들기</Button> : undefined}>
            {controllable.length ? '"영화 보기: 거실 조명 20%, 블라인드 닫기"처럼 묶어 두면 버튼 하나나 자동화로 불러올 수 있어요.' : '조명·블라인드처럼 제어할 수 있는 기기가 있어야 장면을 만들 수 있어요.'}
          </EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {home.scenes.map((s) => (
              <li key={s.id}>
                <Card className={cx('flex h-full flex-col gap-2 p-3', editing?.id === s.id && 'ring-2 ring-volt')}>
                  <div className="flex items-center gap-2">
                    {s.icon ? <span aria-hidden>{s.icon}</span> : null}
                    <span className="flex-1 text-[14px] font-semibold">{s.name}</span>
                    <span className="text-[12px] text-ink-3">{s.states.length}개 상태</span>
                  </div>
                  <ul className="flex-1 text-[12.5px] text-ink-2">
                    {s.states.slice(0, 4).map((st, i) => (
                      <li key={i} className="truncate">
                        {deviceLabel(home, st.spotId)} · {CAPABILITY_LABEL[st.capability]} {formatValue(st.capability, st.value)}
                      </li>
                    ))}
                    {s.states.length > 4 ? <li className="text-ink-3">외 {s.states.length - 4}개</li> : null}
                  </ul>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {confirmId === s.id ? (
                      <>
                        <span className="self-center text-[12.5px] text-brick">삭제할까요? 이 장면을 쓰는 자동화 동작도 지워져요.</span>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                          아니요
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            remove(s.id)
                            setConfirmId(null)
                            if (editing?.id === s.id) setEditing(null)
                          }}
                        >
                          삭제
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(s.id)}>
                          삭제
                        </Button>
                        <Button size="sm" onClick={() => setEditing(s)}>
                          편집
                        </Button>
                        <Button
                          size="sm"
                          variant="volt"
                          onClick={() => {
                            dispatch({ type: 'scene', sceneId: s.id })
                            onApply()
                          }}
                        >
                          시뮬레이터에 적용
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="min-w-0">
        {editing ? (
          <SceneEditor
            key={editing.id}
            initial={editing}
            devices={controllable}
            onCancel={() => setEditing(null)}
            onSave={(s) => {
              upsert(s)
              setEditing(null)
            }}
          />
        ) : (
          <Card className="hidden p-6 text-center text-[13px] text-ink-3 lg:block">장면을 고르거나 새로 만들면 여기서 편집해요.</Card>
        )}
      </div>
    </div>
  )
}

function SceneEditor({ initial, devices, onSave, onCancel }: { initial: Scene; devices: DeviceInfo[]; onSave: (s: Scene) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [touched, setTouched] = useState(false)
  const known = new Set(devices.map((d) => d.spot.id))
  const errors = [
    ...(draft.name.trim() ? [] : ['이름을 입력하세요']),
    ...(draft.states.length ? [] : ['상태를 하나 이상 넣으세요']),
    ...draft.states.flatMap((s, i) => (known.has(s.spotId) ? [] : [`${i + 1}번째 줄: 기기를 고르세요`])),
  ]
  const setRow = (i: number, row: Scene['states'][number]) => setDraft((d) => ({ ...d, states: d.states.map((x, j) => (j === i ? row : x)) }))

  return (
    <Card className="flex flex-col gap-3 p-4">
      <Field label="이름">
        <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="예: 영화 보기" />
      </Field>
      <div className="flex flex-col gap-1.5 border-t border-line-soft pt-3">
        <h4 className="text-[13px] font-bold text-ink-2">기기 상태</h4>
        {draft.states.map((st, i) => {
          const d = devices.find((x) => x.spot.id === st.spotId)
          return (
            <div key={i} className="flex items-start gap-1.5 rounded-lg bg-paper p-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <DeviceSelect
                  devices={devices}
                  value={st.spotId}
                  onChange={(id) => {
                    const nd = devices.find((x) => x.spot.id === id)
                    const caps = nd ? controllableCaps(nd) : []
                    const cap = caps.includes(st.capability) ? st.capability : (caps[0] ?? st.capability)
                    setRow(i, { spotId: id, capability: cap, value: cap === st.capability ? st.value : initialValue(cap) })
                  }}
                />
                {d ? <CapabilitySelect caps={controllableCaps(d)} value={st.capability} onChange={(c) => setRow(i, { ...st, capability: c, value: initialValue(c) })} /> : null}
                <ValueInput cap={st.capability} value={st.value} onChange={(v) => setRow(i, { ...st, value: v })} />
              </div>
              <IconButton label={`${i + 1}번째 상태 삭제`} onClick={() => setDraft({ ...draft, states: draft.states.filter((_, j) => j !== i) })}>
                ✕
              </IconButton>
            </div>
          )
        })}
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => {
            const d = devices[0]
            if (!d) return
            const cap = controllableCaps(d)[0]
            setDraft({ ...draft, states: [...draft.states, { spotId: d.spot.id, capability: cap, value: initialValue(cap) }] })
          }}
        >
          + 기기 상태 추가
        </Button>
      </div>
      {touched && errors.length ? (
        <ul role="alert" className="rounded-lg bg-brick-soft/60 px-3 py-2 text-[12.5px] text-brick">
          {errors.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex justify-end gap-2 border-t border-line-soft pt-3">
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            setTouched(true)
            if (!errors.length) onSave({ ...draft, name: draft.name.trim() })
          }}
        >
          저장
        </Button>
      </div>
    </Card>
  )
}
