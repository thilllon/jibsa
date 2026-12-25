import { useMemo, useState } from 'react'
import type { Id } from '../../types.ts'
import { useStore } from '../../store.ts'
import { TRANSPORT_LABEL } from '../../lib/labels.ts'
import { MESH_HOP_CM, WIFI_RANGE_CM, checkNetwork, meshSummary, type DeviceInfo, type IotIssue } from '../../engine/iot.ts'
import { Badge, Card, cx } from '../ui.tsx'
import { LEVEL_INFO, TRANSPORT_COLOR } from './common.tsx'
import { MiniPlan, PlanLegend } from './MiniPlan.tsx'

export function NetworkTab({ devices, onOpen }: { devices: DeviceInfo[]; onOpen: (spotId: Id) => void }) {
  const home = useStore((s) => s.home)
  const issues = useMemo(() => checkNetwork(home, devices), [home, devices])
  const mesh = useMemo(() => meshSummary(home, devices), [home, devices])
  const [focus, setFocus] = useState<string | null>(null)
  const highlight = useMemo(() => new Set(issues.find((i) => i.id === focus)?.spotIds ?? []), [issues, focus])
  const names = useMemo(() => new Map(devices.map((d) => [d.spot.id, d.spot.name])), [devices])

  const counts = { error: 0, warn: 0, info: 0 }
  for (const i of issues) counts[i.level]++

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex min-w-0 flex-col gap-3">
        <Card className="p-3">
          <MiniPlan rooms={home.rooms} devices={devices} mode="network" highlight={highlight} onSelect={onOpen} />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <PlanLegend devices={devices} />
            <span className="text-[12px] text-ink-3">
              점선 원: Wi-Fi AP 약 {WIFI_RANGE_CM / 100}m · 허브·라우터 한 홉 약 {MESH_HOP_CM / 100}m
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-1 text-[14px] font-bold">메시 네트워크</h3>
          <p className="mb-3 text-[12.5px] text-ink-3">Thread·Zigbee는 전원이 늘 들어오는 기기가 신호를 중계(라우터)해요. 배터리 센서는 중계하지 않아요.</p>
          {mesh.length ? (
            <div className="grid gap-2 sm:grid-cols-3">
              {mesh.map((m) => (
                <div key={m.transport} className="rounded-lg bg-paper p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: TRANSPORT_COLOR[m.transport] }} />
                    {TRANSPORT_LABEL[m.transport]}
                  </div>
                  <dl className="grid grid-cols-[1fr_auto] gap-y-0.5 text-[12.5px]">
                    <dt className="text-ink-3">허브·코디네이터</dt>
                    <dd className={cx('text-right font-semibold tabular-nums', !m.providers && 'text-brick')}>{m.providers}</dd>
                    <dt className="text-ink-3">라우터(중계)</dt>
                    <dd className="text-right font-semibold tabular-nums">{m.routers}</dd>
                    <dt className="text-ink-3">말단(배터리)</dt>
                    <dd className="text-right font-semibold tabular-nums">{m.endpoints}</dd>
                  </dl>
                  {m.endpoints > 0 && m.routers === 0 ? <p className="mt-1.5 text-[11.5px] text-oak-ink">중계 기기가 없어 허브와 멀면 끊길 수 있어요.</p> : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-ink-3">Thread·Zigbee·Z-Wave 기기가 없어요. 모두 Wi-Fi·유선이면 메시 점검은 필요 없어요.</p>
          )}
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="mr-1 text-[14px] font-bold">점검 결과</h3>
          {counts.error ? <Badge tone="brick">문제 {counts.error}</Badge> : null}
          {counts.warn ? <Badge tone="oak">주의 {counts.warn}</Badge> : null}
          {counts.info ? <Badge tone="volt">참고 {counts.info}</Badge> : null}
        </div>
        {issues.length === 0 ? (
          <Card className="p-4 text-[13px] text-leaf">문제가 없어요. 허브·통신·안전 센서 구성이 잘 갖춰졌어요.</Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {issues.map((i) => (
              <IssueCard key={i.id} issue={i} names={names} focused={focus === i.id} onFocus={() => setFocus(focus === i.id ? null : i.id)} onOpen={onOpen} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function IssueCard({ issue, names, focused, onFocus, onOpen }: { issue: IotIssue; names: Map<Id, string>; focused: boolean; onFocus: () => void; onOpen: (id: Id) => void }) {
  const info = LEVEL_INFO[issue.level]
  return (
    <li className={cx('rounded-xl border p-3', info.box, focused && 'ring-2 ring-brick/50')}>
      <div className="flex items-start gap-2">
        <Badge tone={info.tone} className="mt-0.5 shrink-0">
          {info.label}
        </Badge>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold leading-snug">{issue.title}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">{issue.detail}</p>
          {issue.fix ? (
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink">
              <b className="text-volt-ink">해결</b> {issue.fix}
            </p>
          ) : null}
          {issue.spotIds.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <button type="button" onClick={onFocus} aria-pressed={focused} className="rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-brick hover:bg-brick-soft">
                {focused ? '평면도 표시 끄기' : '평면도에 표시'}
              </button>
              {issue.spotIds.slice(0, 8).map((id) => (
                <button key={id} type="button" onClick={() => onOpen(id)} className="rounded-md bg-surface px-1.5 py-0.5 text-[11.5px] text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken">
                  {names.get(id) ?? id}
                </button>
              ))}
              {issue.spotIds.length > 8 ? <span className="text-[11.5px] text-ink-3">외 {issue.spotIds.length - 8}개</span> : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  )
}
