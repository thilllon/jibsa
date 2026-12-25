import { useState } from 'react'
import { Button, Card, EmptyState, Field, Input, PageHeader, Segmented, Stat } from '../components/ui.tsx'
import { BarList } from '../components/budget/BarList.tsx'
import { BomTable, type GroupBy } from '../components/budget/BomTable.tsx'
import { BudgetBar } from '../components/budget/BudgetBar.tsx'
import { BudgetSim } from '../components/budget/BudgetSim.tsx'
import { PrintStyles } from '../components/budget/PrintStyles.tsx'
import { GROUP_COLOR, GROUP_LABEL, GROUP_ORDER } from '../components/budget/theme.ts'
import { downloadText, safeFileName } from '../components/budget/download.ts'
import { useEstimate } from '../components/budget/useEstimate.ts'
import { LABOR_RATES, toCsv } from '../engine/bom.ts'
import { ROOM_KIND_LABEL } from '../lib/labels.ts'
import { formatManwon, formatWon } from '../lib/util.ts'
import { navigate } from '../lib/router.ts'
import { useStore } from '../store.ts'

const ROOM_COLORS = ['#2f5d8a', '#e0a458', '#1fa39a', '#7a6a9a', '#c2462e', '#4f8a3c', '#8a5a17', '#6b8fb3']

export default function Budget() {
  const { home, bom, totals, undecided } = useEstimate()
  const updateSettings = useStore((s) => s.updateSettings)
  const select = useStore((s) => s.select)
  const [groupBy, setGroupBy] = useState<GroupBy>('room')

  const budget = home.settings.budget
  const expected = totals.total + totals.undecidedEstimate
  const diff = budget - expected

  const today = new Date().toISOString().slice(0, 10)
  const exportCsv = () => downloadText(`${safeFileName(home.name)}_견적_${today}.csv`, toCsv(bom, home), 'text/csv;charset=utf-8')

  if (bom.length === 0 && undecided.length === 0) {
    return (
      <div>
        <PageHeader title="견적" sub="자리별로 제품을 고르고 방마다 마감재를 정하면 여기에 견적서가 만들어져요." />
        <EmptyState title="아직 견적에 넣을 게 없어요" action={<Button variant="primary" onClick={() => navigate('/app/spots')}>자리별 제품 고르러 가기</Button>}>
          평면도에 자리를 만들고 후보 제품을 담아 보세요. 바닥·벽·천장 마감재를 정하면 면적으로 자재량을 계산하고, 철거·설비·청소 같은 시공비도 어림해 드려요.
        </EmptyState>
      </div>
    )
  }

  const groupItems = GROUP_ORDER.map((g) => ({ key: g, label: GROUP_LABEL[g], value: totals.byCategoryGroup[g], color: GROUP_COLOR[g] })).filter((i) => i.value > 0)

  const roomItems = [
    ...home.rooms.map((r, i) => ({
      key: r.id,
      label: r.name || ROOM_KIND_LABEL[r.kind],
      value: totals.byRoom[r.id] ?? 0,
      color: ROOM_COLORS[i % ROOM_COLORS.length],
      onClick: () => {
        select({ roomId: r.id })
        navigate('/app/spots')
      },
    })),
    { key: '_home', label: '집 전체 (철거·청소 등)', value: totals.byRoom[''] ?? 0, color: '#8b7d6b', onClick: undefined },
  ]
    .filter((i) => i.value > 0)
    .sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-4">
      <PrintStyles />
      <PageHeader
        title="견적"
        sub={`${home.name} · 고른 제품, 마감 면적, 시공비 추정을 합친 금액이에요.`}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Button onClick={exportCsv} aria-label="견적서 CSV 파일로 내려받기">
              <span aria-hidden>⬇</span> CSV
            </Button>
            <Button onClick={() => window.print()} aria-label="견적서 인쇄">
              <span aria-hidden>🖨</span> 인쇄
            </Button>
          </div>
        }
      />

      <Card className="print-break-avoid print-flat p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="확정 합계" value={formatManwon(totals.total)} sub={`${bom.length}줄 · 자리 ${totals.chosenCount}곳 결정`} />
          <Stat label="미정 어림" value={totals.undecidedCount ? `≈ ${formatManwon(totals.undecidedEstimate)}` : '없음'} sub={`미정 자리 ${totals.undecidedCount}곳`} />
          <Stat label="예상 총액" value={formatManwon(expected)} sub={formatWon(expected)} />
          <Stat
            label={budget > 0 ? (diff >= 0 ? '예산 남음' : '예산 초과') : '예산'}
            value={budget > 0 ? formatManwon(Math.abs(diff)) : '미설정'}
            tone={budget > 0 ? (diff >= 0 ? 'leaf' : 'brick') : undefined}
            sub={budget > 0 ? `예산 ${formatManwon(budget)}` : undefined}
          />
        </div>
        <BudgetBar className="mt-4" decided={totals.total} pending={totals.undecidedEstimate} budget={budget} />
        <div className="no-print mt-4 flex flex-wrap items-end gap-3">
          <Field label="예산 (만원)" className="w-40">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              value={budget ? Math.round(budget / 10_000) : ''}
              placeholder="5000"
              onChange={(e) => updateSettings({ budget: Math.max(0, Number(e.target.value) || 0) * 10_000 })}
            />
          </Field>
          <p className="pb-2 text-[12px] text-ink-3">부가세 포함 금액으로 적어 주세요.</p>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="print-break-avoid print-flat p-4">
          <h2 className="mb-3 font-semibold">항목별</h2>
          <BarList items={groupItems} total={totals.total} />
        </Card>
        <Card className="print-break-avoid print-flat p-4">
          <h2 className="mb-3 font-semibold">방별</h2>
          <BarList items={roomItems} total={totals.total} />
        </Card>
      </div>

      <div className="no-print">
        <BudgetSim decided={totals.total} undecided={undecided} budget={budget} />
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">견적서</h2>
          <Segmented<GroupBy>
            className="no-print"
            value={groupBy}
            onChange={setGroupBy}
            options={[
              { value: 'room', label: '방별' },
              { value: 'category', label: '항목별' },
              { value: 'trade', label: '공정별' },
            ]}
          />
        </div>
        <BomTable home={home} lines={bom} groupBy={groupBy} undecided={undecided} />
      </section>

      <details className="rounded-xl bg-surface p-4 text-[12.5px] leading-relaxed text-ink-2 shadow-card print-flat">
        <summary className="cursor-pointer font-semibold text-ink">계산 방법과 추정 단가</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>바닥재·천장재: 바닥 면적 × 로스 5%. 벽지·페인트·벽 타일: (둘레 × 천장고 − 문·창 면적) × 로스 10%. 몰딩: 둘레 × 5%.</li>
          <li>마감재 단가는 자재와 시공비를 합친 ㎡당 가격으로 봐요.</li>
          <li>
            시공비는 2026년 수도권 아파트 기준 대략값이에요: 철거 {formatWon(LABOR_RATES.demolitionPerM2)}/㎡, 전기 결선 {formatWon(LABOR_RATES.electricalPerDevice)}/개, 욕실 설비·방수{' '}
            {formatWon(LABOR_RATES.plumbingPerBathroom)}/곳, 주방 설비 {formatWon(LABOR_RATES.plumbingPerKitchen)}/곳, 입주 청소 {formatWon(LABOR_RATES.cleaningPerM2)}/㎡.
          </li>
          <li>실제 견적은 현장 상태와 업체에 따라 크게 달라요. 업체 견적과 비교하는 기준선으로 써 주세요.</li>
        </ul>
      </details>
    </div>
  )
}
