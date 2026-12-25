import { useMemo } from 'react'
import type { Id, Transport } from '../../types.ts'
import { HA_DOMAIN_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { entitiesOf, type DeviceInfo } from '../../engine/iot.ts'
import { Badge, Card, Stat } from '../ui.tsx'
import { TRANSPORT_COLOR, TransportBadges } from './common.tsx'

const POWER_LABEL: Record<string, string> = { mains: '상시 전원', hardwired: '매립 배선', battery: '배터리', usb: 'USB', poe: 'PoE' }

interface Group {
  key: string
  name: string
  devices: DeviceInfo[]
}

export function DevicesTab({ devices, onOpen }: { devices: DeviceInfo[]; onOpen: (spotId: Id) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, Group>()
    for (const d of devices) {
      const key = d.room?.id ?? '_none'
      const g = m.get(key) ?? { key, name: d.room?.name ?? '방 없음', devices: [] }
      g.devices.push(d)
      m.set(key, g)
    }
    return [...m.values()]
  }, [devices])

  const byTransport = useMemo(() => {
    const c = new Map<Transport, number>()
    for (const d of devices) for (const t of d.iot.transports) c.set(t, (c.get(t) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1])
  }, [devices])

  const matter = devices.filter((d) => d.iot.matter).length
  const local = devices.filter((d) => d.iot.localControl).length

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap gap-x-8 gap-y-3 p-4">
        <Stat label="기기" value={`${devices.length}대`} />
        <Stat label="Matter 지원" value={`${matter}대`} tone="volt" />
        <Stat label="로컬 제어" value={`${local}대`} sub={devices.length ? `${Math.round((local / devices.length) * 100)}%` : undefined} tone={local === devices.length ? 'leaf' : undefined} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-[12px] font-medium text-ink-3">통신 방식별</span>
          <div className="flex flex-wrap gap-1.5">
            {byTransport.map(([t, n]) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1 text-[12.5px] font-medium">
                <span aria-hidden className="size-2 rounded-full" style={{ background: TRANSPORT_COLOR[t] }} />
                {TRANSPORT_LABEL[t]} <b className="tabular-nums">{n}</b>
              </span>
            ))}
          </div>
        </div>
      </Card>

      {groups.map((g) => (
        <Card key={g.key} className="overflow-hidden">
          <h3 className="flex items-center gap-2 border-b border-line-soft px-4 py-2.5 text-[14px] font-bold">
            {g.name}
            <span className="text-[12px] font-medium text-ink-3">{g.devices.length}대</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="text-[12px] text-ink-3">
                <tr>
                  <th className="px-4 py-2 font-medium">자리 · 제품</th>
                  <th className="px-2 py-2 font-medium">엔터티</th>
                  <th className="px-2 py-2 font-medium">통신</th>
                  <th className="px-2 py-2 font-medium">Matter</th>
                  <th className="px-2 py-2 font-medium">전원</th>
                  <th className="px-2 py-2 font-medium">제어</th>
                  <th className="px-2 py-2 pr-4 font-medium">HA 도메인</th>
                </tr>
              </thead>
              <tbody>
                {g.devices.map((d) => (
                  <tr key={d.spot.id} className="border-t border-line-soft align-top hover:bg-paper/60">
                    <td className="px-4 py-2">
                      <button type="button" onClick={() => onOpen(d.spot.id)} className="text-left font-semibold hover:underline">
                        {d.spot.name}
                      </button>
                      <div className="text-[12px] text-ink-3">{[d.product.brand, d.product.name].filter(Boolean).join(' ')}</div>
                    </td>
                    <td className="px-2 py-2 font-mono text-[11.5px] text-ink-2">
                      {entitiesOf(d).map((e) => (
                        <div key={e}>{e}</div>
                      ))}
                    </td>
                    <td className="px-2 py-2">
                      <TransportBadges transports={d.iot.transports} />
                      {d.iot.provides?.length ? <div className="mt-1 text-[11.5px] text-volt-ink">제공: {d.iot.provides.map((t) => TRANSPORT_LABEL[t]).join(', ')}</div> : null}
                    </td>
                    <td className="px-2 py-2">{d.iot.matter ? <Badge tone="volt">Matter</Badge> : <span className="text-ink-3">—</span>}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {POWER_LABEL[d.iot.power] ?? d.iot.power}
                      {d.iot.needsNeutral ? <div className="text-[11.5px] text-oak-ink">중성선 필요</div> : null}
                    </td>
                    <td className="px-2 py-2">{d.iot.localControl ? <Badge tone="leaf">로컬</Badge> : <Badge tone="oak">클라우드</Badge>}</td>
                    <td className="px-2 py-2 pr-4 whitespace-nowrap">{d.iot.haDomain ? HA_DOMAIN_LABEL[d.iot.haDomain] : '센서'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  )
}
