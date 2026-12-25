import { Fragment, useMemo, useState } from 'react'
import type { Home, Spot, Trade } from '../../types.ts'
import { CATEGORY_INFO, ROOM_KIND_LABEL, SPOT_STATUS_LABEL, TRADE_LABEL } from '../../lib/labels.ts'
import { formatWon } from '../../lib/util.ts'
import { navigate } from '../../lib/router.ts'
import { useStore } from '../../store.ts'
import { Badge, cx } from '../ui.tsx'
import type { BomGroup, BomLine, UndecidedSpot } from '../../engine/bom.ts'
import { TRADE_ORDER } from '../../engine/schedule.ts'
import { GROUP_LABEL, GROUP_ORDER } from './theme.ts'

export type GroupBy = 'room' | 'category' | 'trade'
type SortKey = 'name' | 'qty' | 'unitPrice' | 'total'

const STATUS_TONE: Record<Spot['status'], 'neutral' | 'oak' | 'volt' | 'ink' | 'leaf'> = {
  idea: 'neutral',
  deciding: 'oak',
  decided: 'volt',
  ordered: 'ink',
  installed: 'leaf',
}

function StatusBadge({ line }: { line: BomLine }) {
  if (line.estimate) return <Badge tone="oak">추정</Badge>
  if (line.kind === 'finish') return <Badge tone="volt">마감 지정</Badge>
  if (line.status) return <Badge tone={STATUS_TONE[line.status]}>{SPOT_STATUS_LABEL[line.status]}</Badge>
  return null
}

interface Group {
  key: string
  label: string
  lines: BomLine[]
  subtotal: number
}

function roomLabel(home: Home, id?: string): string {
  if (!id) return '집 전체'
  const r = home.rooms.find((x) => x.id === id)
  return r ? r.name || ROOM_KIND_LABEL[r.kind] : '(지운 방)'
}

export function BomTable({ home, lines, groupBy, undecided }: { home: Home; lines: BomLine[]; groupBy: GroupBy; undecided: UndecidedSpot[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'total', dir: -1 })
  const select = useStore((s) => s.select)

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, BomLine[]>()
    const keyOf = (l: BomLine) => (groupBy === 'room' ? (l.roomId ?? '') : groupBy === 'category' ? l.group : l.trade)
    for (const l of lines) {
      const k = keyOf(l)
      map.set(k, [...(map.get(k) ?? []), l])
    }
    const order =
      groupBy === 'room'
        ? [...home.rooms.map((r) => r.id), '']
        : groupBy === 'category'
          ? (GROUP_ORDER as string[])
          : (TRADE_ORDER as string[])
    const labelOf = (k: string) =>
      groupBy === 'room' ? roomLabel(home, k || undefined) : groupBy === 'category' ? GROUP_LABEL[k as BomGroup] : TRADE_LABEL[k as Trade]
    const cmp = (a: BomLine, b: BomLine) => {
      const va = a[sort.key]
      const vb = b[sort.key]
      return (typeof va === 'string' ? va.localeCompare(vb as string, 'ko') : (va as number) - (vb as number)) * sort.dir
    }
    // 지운 방을 가리키는 줄이 있어도 빠지지 않게 order에 없는 키를 뒤에 붙인다
    const keys = [...order.filter((k) => map.has(k)), ...[...map.keys()].filter((k) => !order.includes(k))]
    return keys.map((k) => {
      const ls = [...(map.get(k) ?? [])].sort(cmp)
      return { key: k, label: labelOf(k), lines: ls, subtotal: ls.reduce((s, l) => s + l.total, 0) }
    })
  }, [lines, groupBy, home, sort])

  const total = lines.reduce((s, l) => s + l.total, 0)
  const undecidedTotal = undecided.reduce((s, u) => s + u.median, 0)

  const openSpot = (spotId?: string, roomId?: string) => {
    select({ roomId, spotId })
    navigate('/app/spots')
  }

  const th = (key: SortKey | null, label: string, align: 'left' | 'right' = 'left') => {
    const active = key && sort.key === key
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
        className={cx('sticky top-0 z-10 bg-sunken px-3 py-2 text-[12px] font-semibold text-ink-2 whitespace-nowrap', align === 'right' && 'text-right')}
      >
        {key ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-ink"
            onClick={() => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'name' ? 1 : -1 }))}
          >
            {label}
            <span aria-hidden className={cx('text-[10px]', !active && 'opacity-30')}>
              {active && sort.dir === 1 ? '▲' : '▼'}
            </span>
          </button>
        ) : (
          label
        )}
      </th>
    )
  }

  return (
    <div className="print-overflow-visible max-h-[70vh] overflow-auto rounded-xl bg-surface shadow-card print-flat">
      <table className="w-full min-w-[640px] border-collapse text-[13px]">
        <thead>
          <tr>
            {th('name', '품목')}
            {groupBy !== 'room' ? th(null, '방') : th(null, '공정')}
            {th('qty', '수량', 'right')}
            {th('unitPrice', '단가', 'right')}
            {th('total', '금액', 'right')}
            {th(null, '상태')}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.key || '_home'}>
              <tr className="border-t border-line bg-paper/60">
                <th scope="rowgroup" colSpan={4} className="px-3 py-1.5 text-left text-[12.5px] font-semibold">
                  {g.label} <span className="font-normal text-ink-3">· {g.lines.length}줄</span>
                </th>
                <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatWon(g.subtotal)}</td>
                <td />
              </tr>
              {g.lines.map((l) => (
                <tr key={l.key} className="border-t border-line-soft align-top hover:bg-paper/50">
                  <td className="px-3 py-2">
                    <div className="flex items-start gap-1.5">
                      <span aria-hidden className="text-[14px] leading-5">
                        {l.category === 'labor' ? '🛠️' : CATEGORY_INFO[l.category].emoji}
                      </span>
                      <div className="min-w-0">
                        {l.spotId ? (
                          <button type="button" className="text-left font-medium hover:underline" onClick={() => openSpot(l.spotId, l.roomId)}>
                            {l.name}
                          </button>
                        ) : (
                          <span className="font-medium">{l.name}</span>
                        )}
                        {l.detail ? <div className="text-[11.5px] text-ink-3">{l.detail}</div> : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-ink-2">{groupBy !== 'room' ? roomLabel(home, l.roomId) : TRADE_LABEL[l.trade]}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                    {l.qty.toLocaleString('ko-KR')}
                    <span className="ml-0.5 text-ink-3">{l.unit}</span>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums text-ink-2">{formatWon(l.unitPrice)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap font-medium tabular-nums">{formatWon(l.total)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge line={l} />
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
          {undecided.length > 0 && (
            <>
              <tr className="border-t border-line bg-oak-soft/50">
                <th scope="rowgroup" colSpan={4} className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-oak-ink">
                  아직 안 고른 자리 {undecided.length}곳 <span className="font-normal">· 후보 중앙값으로 어림</span>
                </th>
                <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-oak-ink">≈ {formatWon(undecidedTotal)}</td>
                <td />
              </tr>
              {undecided.map((u) => (
                <tr key={u.spot.id} className="border-t border-line-soft text-ink-2">
                  <td className="px-3 py-2">
                    <button type="button" className="text-left hover:underline" onClick={() => openSpot(u.spot.id, u.spot.roomId)}>
                      <span aria-hidden className="mr-1.5">
                        {CATEGORY_INFO[u.spot.category].emoji}
                      </span>
                      {u.spot.name}
                    </button>
                    <div className="text-[11.5px] text-ink-3">
                      {u.candidateCount ? `후보 ${u.candidateCount}개 · ${formatWon(u.min)} ~ ${formatWon(u.max)}` : '후보 없음'}
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{roomLabel(home, u.spot.roomId)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {u.spot.quantity}
                    <span className="ml-0.5 text-ink-3">개</span>
                  </td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-right tabular-nums">{u.candidateCount ? `≈ ${formatWon(u.median)}` : '—'}</td>
                  <td className="px-3 py-2">
                    <Badge tone={STATUS_TONE[u.spot.status]}>{SPOT_STATUS_LABEL[u.spot.status]}</Badge>
                  </td>
                </tr>
              ))}
            </>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink/70">
            <th scope="row" colSpan={4} className="px-3 py-2.5 text-left">
              확정 합계
            </th>
            <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatWon(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
