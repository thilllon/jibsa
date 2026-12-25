import { useMemo, useState } from 'react'
import type { Id, Mount, Product, Spot } from '../types.ts'
import { CATEGORY_INFO, MOUNT_LABEL, SPOT_STATUS_LABEL } from '../lib/labels.ts'
import { useAllProducts, useStore } from '../store.ts'
import { formatWon } from '../lib/util.ts'
import { navigate } from '../lib/router.ts'
import { Badge, Button, Field, Segmented, Select, Textarea } from './ui.tsx'
import { ProductPicker } from './ProductPicker.tsx'
import { ProductThumb } from './ProductThumb.tsx'
import { CloseButton } from './catalog/Modal.tsx'
import { NumberField } from './catalog/NumberField.tsx'
import { CategorySelect } from './catalog/ProductForm.tsx'
import { CandidateCards, CandidateTable, type CandidateActions } from './catalog/CandidateCompare.tsx'
import { PhotoAnchors } from './catalog/PhotoAnchors.tsx'
import { checkSpotFit, statusAfterAddCandidate, statusAfterChoose } from './catalog/logic.ts'
import { spotProductCost, spotUsesWholeSurface } from '../engine/bom.ts'

const STATUSES = Object.keys(SPOT_STATUS_LABEL) as Spot['status'][]

function Section({ title, children, extra }: { title: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-line-soft px-4 py-3.5">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-[13px] font-bold text-ink-2">{title}</h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

/**
 * 자리 하나의 상세 패널: 이름·카테고리·위치·상태, 후보 제품 비교, 고르기, 사진 앵커 목록.
 * 평면도·3D·사진·자리 보드 화면이 모두 이 패널을 띄운다. 340px 폭 사이드바에서도 동작한다.
 */
export function SpotInspector({ spotId, onClose }: { spotId: Id; onClose?: () => void }) {
  const spot = useStore((s) => s.home.spots.find((x) => x.id === spotId))
  const spots = useStore((s) => s.home.spots)
  const home = useStore((s) => s.home)
  const room = useStore((s) => s.home.rooms.find((r) => r.id === spot?.roomId))
  const updateSpot = useStore((s) => s.updateSpot)
  const removeSpot = useStore((s) => s.removeSpot)
  const products = useAllProducts()
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])

  const [picking, setPicking] = useState(false)
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [confirmDelete, setConfirmDelete] = useState(false)
  // 다른 자리로 바뀌면 삭제 확인·고르기 창은 닫는다
  const [forId, setForId] = useState(spotId)
  if (forId !== spotId) {
    setForId(spotId)
    setConfirmDelete(false)
    setPicking(false)
  }

  const fit = useMemo(() => {
    if (!spot) return null
    return checkSpotFit({
      spot,
      product: byId.get(spot.chosenProductId ?? ''),
      room,
      others: spots.filter((o) => o.roomId === spot.roomId).map((o) => ({ spot: o, product: byId.get(o.chosenProductId ?? '') })),
    })
  }, [spot, spots, room, byId])

  if (!spot) {
    return (
      <div className="flex items-start justify-between gap-2 p-4">
        <p className="text-sm text-ink-3">이 자리를 찾을 수 없어요. 지워졌을 수 있어요.</p>
        {onClose ? <CloseButton onClick={onClose} /> : null}
      </div>
    )
  }

  const info = CATEGORY_INFO[spot.category]
  const chosen = byId.get(spot.chosenProductId ?? '')
  // 고른 제품이 후보 목록 밖에 있어도 같이 보여 준다
  const candidateIds = [...new Set([...(spot.chosenProductId ? [spot.chosenProductId] : []), ...spot.candidates])]
  const candidates = candidateIds.map((id) => byId.get(id)).filter((p): p is Product => !!p)
  const missing = candidateIds.length - candidates.length
  const overlapNames = fit?.overlaps.map((id) => spots.find((s) => s.id === id)?.name ?? '자리') ?? []

  const set = (patch: Partial<Spot>) => updateSpot(spot.id, patch)

  const actions: CandidateActions = {
    onChoose: (pid) => set({ chosenProductId: pid, status: statusAfterChoose(spot.status), candidates: spot.candidates.includes(pid) ? spot.candidates : [...spot.candidates, pid] }),
    onUnchoose: () => set({ chosenProductId: undefined, status: spot.status === 'decided' ? 'deciding' : spot.status }),
    onRemove: (pid) =>
      set({
        candidates: spot.candidates.filter((c) => c !== pid),
        ...(spot.chosenProductId === pid ? { chosenProductId: undefined, status: spot.status === 'decided' ? 'deciding' : spot.status } : {}),
      }),
    onOpen: (pid) => navigate(`/app/catalog?product=${encodeURIComponent(pid)}`),
  }

  function addCandidate(pid: Id) {
    setPicking(false)
    if (spot!.candidates.includes(pid)) return
    set({ candidates: [...spot!.candidates, pid], status: statusAfterAddCandidate(spot!.status) })
  }

  return (
    <div className="flex flex-col pb-4" aria-label={`자리: ${spot.name}`}>
      {/* 헤더 */}
      <div className="flex items-start gap-2 px-4 pt-3.5 pb-3">
        <span className="mt-0.5 text-[26px] leading-none" aria-hidden>
          {info?.emoji ?? '📦'}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[12px] text-ink-3">
            {info?.label ?? spot.category} · {room?.name ?? '방 없음'}
          </span>
          <input
            aria-label="자리 이름"
            value={spot.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder={info?.label}
            className="-mx-1 w-full min-w-0 rounded-md bg-transparent px-1 text-[17px] font-bold outline-none hover:bg-sunken focus:bg-surface focus:shadow-[inset_0_0_0_2px_var(--color-volt)]"
          />
          <Select aria-label="상태" value={spot.status} onChange={(e) => set({ status: e.target.value as Spot['status'] })} className="h-8! w-fit text-[13px]!">
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {SPOT_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        {onClose ? <CloseButton onClick={onClose} label="자리 패널 닫기" /> : null}
      </div>

      {/* 고른 제품 요약 + 맞춤 경고 */}
      <div className="flex flex-col gap-2 px-4 pb-3">
        {chosen ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-leaf-soft/60 p-2">
            <ProductThumb product={chosen} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{chosen.name}</p>
              <p className="text-[12px] text-ink-2">
                {(() => {
                  const c = spotProductCost(home, chosen, spot)
                  if (chosen.priceUnit === 'm2' || chosen.priceUnit === 'm') return `${formatWon(c.cost)} (${c.qty}${c.unit}${c.detail ? ` · ${c.detail}` : ''})`
                  return `${formatWon(c.cost)}${spot.quantity !== 1 ? ` (×${spot.quantity})` : ''}`
                })()}
              </p>
            </div>
            <Badge tone="leaf">결정</Badge>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line px-3 py-2 text-[12.5px] text-ink-3">
            {candidates.length ? `후보 ${candidates.length}개 중에서 아직 고르지 않았어요.` : '아직 후보가 없어요. 아래에서 후보를 추가해 보세요.'}
          </p>
        )}
        {fit && (fit.outOfRoom || fit.overlaps.length) ? (
          <div role="status" className="rounded-xl bg-brick-soft px-3 py-2 text-[12.5px] leading-relaxed text-brick">
            <p className="font-bold">⚠ 자리에 안 맞을 수 있어요</p>
            {fit.outOfRoom ? <p>제품 크기({chosen?.dims.w}×{chosen?.dims.d}cm)가 방 경계를 넘어요. 위치·회전을 조정하세요.</p> : null}
            {overlapNames.length ? <p>{overlapNames.join(', ')}와(과) 바닥 면적이 겹쳐요.</p> : null}
          </div>
        ) : null}
      </div>

      {/* 후보 비교 */}
      <Section
        title={`후보 비교${candidates.length ? ` (${candidates.length})` : ''}`}
        extra={
          candidates.length > 1 ? (
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'cards', label: '카드' },
                { value: 'table', label: '표' },
              ]}
            />
          ) : null
        }
      >
        {candidates.length ? (
          view === 'table' && candidates.length > 1 ? (
            <CandidateTable spot={spot} products={candidates} actions={actions} />
          ) : (
            <CandidateCards spot={spot} products={candidates} actions={actions} />
          )
        ) : null}
        {missing > 0 ? <p className="text-[12px] text-ink-3">지워진 제품 {missing}개는 표시하지 않아요.</p> : null}
        <Button variant="secondary" onClick={() => setPicking(true)}>
          + 후보 추가
        </Button>
      </Section>

      {/* 빠른 설정 */}
      <Section title="설정">
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="카테고리" className="col-span-2">
            <CategorySelect value={spot.category} onChange={(c) => set({ category: c })} />
          </Field>
          <Field
            label={chosen?.priceUnit === 'm2' ? '면적 (㎡)' : '수량'}
            hint={
              chosen?.priceUnit === 'm2'
                ? spotUsesWholeSurface(chosen, spot)
                  ? '1이면 설치 면 전체로 계산해요'
                  : '적은 ㎡로 계산해요'
                : undefined
            }
          >
            <NumberField value={spot.quantity} min={0} step="any" onCommit={(n) => set({ quantity: n })} />
          </Field>
          <Field label="부착">
            <Select value={spot.mount} onChange={(e) => set({ mount: e.target.value as Mount })}>
              {(Object.keys(MOUNT_LABEL) as Mount[]).map((m) => (
                <option key={m} value={m}>
                  {MOUNT_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="바닥에서 높이(cm)">
            <NumberField value={spot.elevation} min={0} max={1000} onCommit={(n) => set({ elevation: n })} />
          </Field>
          <Field label="회전(°)">
            <div className="flex gap-1">
              <NumberField className="w-full min-w-0" value={spot.rotation} min={-360} max={360} onCommit={(n) => set({ rotation: n })} />
              <button
                type="button"
                aria-label="90도 돌리기"
                title="90도 돌리기"
                onClick={() => set({ rotation: (spot.rotation + 90) % 360 })}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-sunken"
              >
                ↻
              </button>
            </div>
          </Field>
          <Field label="메모" className="col-span-2">
            <Textarea rows={2} value={spot.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} placeholder="치수 실측, 배선 위치, 시공 주의점…" />
          </Field>
        </div>
        <p className="text-[11.5px] text-ink-3">
          위치 ({Math.round(spot.position.x)}, {Math.round(spot.position.y)})cm — 평면도에서 끌어서 옮길 수 있어요.
        </p>
      </Section>

      {/* 사진 */}
      <Section title={`사진${spot.anchors.length ? ` (${spot.anchors.length})` : ''}`}>
        <PhotoAnchors spot={spot} />
      </Section>

      {/* 삭제 */}
      <div className="border-t border-line-soft px-4 pt-3.5">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-brick-soft p-2.5" role="alert">
            <span className="flex-1 text-[13px] text-brick">이 자리를 지울까요? 자동화·장면에서도 빠져요.</span>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                removeSpot(spot.id)
                onClose?.()
              }}
            >
              삭제
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} autoFocus>
              취소
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="text-brick!" onClick={() => setConfirmDelete(true)}>
            자리 삭제
          </Button>
        )}
      </div>

      {picking ? <ProductPicker category={spot.category} selectedIds={candidateIds} onPick={addCandidate} onClose={() => setPicking(false)} /> : null}
    </div>
  )
}
