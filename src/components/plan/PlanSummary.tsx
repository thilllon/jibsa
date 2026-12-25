import { useMemo } from 'react'
import type { Id, Transport } from '../../types.ts'
import { useStore } from '../../store.ts'
import { ROOM_KIND_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { cm2ToM2, polygonArea } from '../../lib/util.ts'
import { Stat } from '../ui.tsx'
import { SectionTitle } from './fields.tsx'
import { ROOM_TINT, TOOLS, TRANSPORT_RING } from './constants.ts'

/** 아무것도 고르지 않았을 때: 방 목록·합계·도구 도움말·범례 */
export function PlanSummary({ onPickRoom }: { onPickRoom: (id: Id) => void }) {
  const rooms = useStore((s) => s.home.rooms)
  const spots = useStore((s) => s.home.spots)
  const openings = useStore((s) => s.home.openings)

  const rows = useMemo(
    () =>
      rooms.map((r) => ({
        room: r,
        area: cm2ToM2(polygonArea(r.points)),
        spots: spots.filter((s) => s.roomId === r.id).length,
      })),
    [rooms, spots],
  )
  const total = Math.round(rows.reduce((s, r) => s + r.area, 0) * 10) / 10
  const decided = spots.filter((s) => s.chosenProductId).length

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <h2 className="text-[17px] font-bold tracking-tight">평면 요약</h2>
        <p className="text-[12.5px] text-ink-3">방·자리·문을 눌러 자세히 봐요.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="바닥 합계" value={`${total}㎡`} sub={`${(total / 3.3058).toFixed(1)}평`} />
        <Stat label="방" value={rooms.length} sub={`문·창 ${openings.length}`} />
        <Stat label="자리" value={spots.length} sub={`결정 ${decided}`} />
      </div>

      {rows.length ? (
        <div className="flex flex-col gap-1">
          <SectionTitle>방 목록</SectionTitle>
          <ul className="-mx-1 flex flex-col">
            {rows.map(({ room, area, spots: n }) => (
              <li key={room.id}>
                <button type="button" onClick={() => onPickRoom(room.id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-sunken">
                  <span aria-hidden className="size-3 shrink-0 rounded-sm" style={{ background: ROOM_TINT[room.kind], boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .12)' }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{room.name}</span>
                  <span className="text-[12px] text-ink-3">{ROOM_KIND_LABEL[room.kind]}</span>
                  <span className="w-14 text-right font-mono text-[12px]">{area}㎡</span>
                  <span className="w-12 text-right text-[12px] text-ink-3">자리 {n}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <SectionTitle>도구</SectionTitle>
        <ul className="flex flex-col gap-1.5 text-[12.5px] leading-snug text-ink-2">
          {TOOLS.map((t) => (
            <li key={t.id} className="flex gap-2">
              <kbd className="grid h-5 min-w-5 shrink-0 place-items-center rounded bg-sunken px-1 font-mono text-[11px] text-ink-2">{t.key}</kbd>
              <span>
                <b className="font-semibold">{t.label}</b> — {t.hint}
              </span>
            </li>
          ))}
        </ul>
        <p className="pt-1 text-[12px] leading-relaxed text-ink-3">
          휠·두 손가락으로 확대, 빈 곳 끌기·Space+끌기로 이동, F 전체 보기. 고른 자리는 R / Shift+R로 15°씩 돌리고 방향키로 옮겨요. ⌘Z 되돌리기, ⇧⌘Z 다시 하기, Delete 삭제.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <SectionTitle>IoT 마커 테두리</SectionTitle>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-ink-2">
          {(Object.keys(TRANSPORT_RING) as Transport[]).map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <RingSwatch t={t} />
              {TRANSPORT_LABEL[t]}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <svg width="18" height="18" aria-hidden>
              <circle cx="9" cy="9" r="6.5" fill="var(--color-surface)" stroke="var(--color-ink-3)" strokeDasharray="3 2.5" strokeWidth="1.5" />
            </svg>
            제품 미정
          </li>
          <li className="flex items-center gap-1.5">
            <svg width="18" height="18" aria-hidden>
              <circle cx="9" cy="9" r="6.5" fill="var(--color-volt-soft)" stroke="var(--color-volt)" strokeWidth="1.5" />
              <circle cx="13.5" cy="13.5" r="2.4" fill="var(--color-ink)" />
            </svg>
            Matter 지원
          </li>
        </ul>
      </div>
    </div>
  )
}

function RingSwatch({ t }: { t: Transport }) {
  const r = TRANSPORT_RING[t]
  return (
    <svg width="18" height="18" aria-hidden>
      <circle cx="9" cy="9" r={r.double ? 5.5 : 6.5} fill="var(--color-volt-soft)" stroke="var(--color-volt)" strokeWidth={r.width} strokeDasharray={r.dash} />
      {r.double ? <circle cx="9" cy="9" r="8" fill="none" stroke="var(--color-volt)" strokeWidth="1" /> : null}
    </svg>
  )
}
