import type { IotSpec, PowerSource } from '../../types.ts'
import { TRANSPORT_LABEL } from '../../lib/labels.ts'
import { Badge } from '../ui.tsx'

export const POWER_LABEL: Record<PowerSource, string> = {
  mains: '콘센트',
  hardwired: '직결 배선',
  battery: '배터리',
  usb: 'USB',
  poe: 'PoE',
}

export const ROLE_LABEL: Record<IotSpec['role'], string> = {
  endpoint: '기기',
  hub: '허브',
  'border-router': '보더 라우터',
  bridge: '브리지',
  coordinator: '코디네이터',
  router: '라우터',
  controller: '컨트롤러',
}

/** IoT 스펙 요약 배지 줄 */
export function IotBadges({ iot, compact = false }: { iot: IotSpec | undefined; compact?: boolean }) {
  if (!iot) return null
  return (
    <div className="flex flex-wrap gap-1">
      {iot.matter ? <Badge tone="volt">Matter</Badge> : null}
      {iot.transports.map((t) => (
        <Badge key={t} tone="neutral">
          {TRANSPORT_LABEL[t]}
        </Badge>
      ))}
      {!compact ? <Badge tone="neutral">{POWER_LABEL[iot.power]}</Badge> : null}
      {iot.needsNeutral ? (
        <Badge tone="brick">
          <span title="스위치 박스 안에 중성선(N)이 있어야 해요">중성선 필요</span>
        </Badge>
      ) : null}
      {!compact && iot.localControl ? <Badge tone="leaf">로컬제어</Badge> : null}
    </div>
  )
}
