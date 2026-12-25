import { useMemo, useState } from 'react'
import type { Id, Product } from '../../types.ts'
import { CAPABILITY_LABEL, CATEGORY_INFO, HA_DOMAIN_LABEL, TRANSPORT_LABEL } from '../../lib/labels.ts'
import { useStore } from '../../store.ts'
import { navigate } from '../../lib/router.ts'
import { Badge, Button, Select } from '../ui.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { Modal } from './Modal.tsx'
import { POWER_LABEL, ROLE_LABEL } from './IotBadges.tsx'
import { StatusBadge } from './SpotCard.tsx'
import { formatDims, formatUnitPrice, safeHttpUrl, spotLabel, statusAfterAddCandidate } from './logic.ts'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2 border-t border-line-soft py-2 text-[13px]">
      <dt className="text-ink-3">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

/** 카탈로그의 제품 상세 서랍 */
export function ProductDetail({
  product,
  onClose,
  onEdit,
  onClone,
}: {
  product: Product
  onClose: () => void
  onEdit: () => void
  onClone: () => void
}) {
  const spots = useStore((s) => s.home.spots)
  const rooms = useStore((s) => s.home.rooms)
  const updateSpot = useStore((s) => s.updateSpot)
  const removeProduct = useStore((s) => s.removeProduct)
  const select = useStore((s) => s.select)
  const [target, setTarget] = useState<Id>('')
  const [added, setAdded] = useState('')
  const shopUrl = safeHttpUrl(product.url)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const info = CATEGORY_INFO[product.category]
  const roomOf = (id: Id) => rooms.find((r) => r.id === id)
  const usedIn = spots.filter((s) => s.chosenProductId === product.id || s.candidates.includes(product.id))
  const editable = product.source !== 'seed'

  // 같은 카테고리 자리를 위에
  const { same, other } = useMemo(() => {
    const free = spots.filter((s) => !s.candidates.includes(product.id) && s.chosenProductId !== product.id)
    return { same: free.filter((s) => s.category === product.category), other: free.filter((s) => s.category !== product.category) }
  }, [spots, product.id, product.category])

  function addTo() {
    const sp = spots.find((s) => s.id === target)
    if (!sp) return
    updateSpot(sp.id, { candidates: [...sp.candidates, product.id], status: statusAfterAddCandidate(sp.status) })
    setAdded(`${spotLabel(sp, roomOf(sp.roomId))}에 후보로 넣었어요.`)
    setTarget('')
  }

  function openSpot(id: Id) {
    const sp = spots.find((s) => s.id === id)
    select({ roomId: sp?.roomId, spotId: id })
    navigate('/app/spots')
  }

  const iot = product.iot

  return (
    <Modal
      placement="right"
      title={
        <span className="flex items-center gap-1.5">
          <span aria-hidden>{info?.emoji}</span>
          {info?.label ?? '제품'}
        </span>
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-4 p-4">
        <ProductThumb product={product} size="lg" />
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3">
            {product.brand ? <span>{product.brand}</span> : null}
            <Badge tone={product.source === 'seed' ? 'neutral' : product.source === 'ai' ? 'volt' : 'oak'}>
              {product.source === 'seed' ? '기본 카탈로그' : product.source === 'ai' ? 'AI 제안' : '내 제품'}
            </Badge>
          </div>
          <h3 className="text-[19px] leading-snug font-bold">{product.name}</h3>
          <p className="text-[18px] font-bold">{formatUnitPrice(product)}</p>
          {shopUrl ? (
            <a href={shopUrl} target="_blank" rel="noreferrer noopener" className="w-fit text-[13px] font-medium text-blueprint underline underline-offset-2">
              판매처에서 보기 ↗
            </a>
          ) : null}
        </div>

        <dl>
          <Row label="크기">{formatDims(product.dims)}</Row>
          <Row label="소재">{product.material || '—'}</Row>
          <Row label="색">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3.5 rounded-full ring-1 ring-line" style={{ background: product.color }} />
              <span className="font-mono text-[12px]">{product.color}</span>
            </span>
          </Row>
          {product.tags.length ? <Row label="태그">{product.tags.map((t) => `#${t}`).join(' ')}</Row> : null}
          {product.notes ? <Row label="메모">{product.notes}</Row> : null}
        </dl>

        {iot ? (
          <div className="rounded-xl bg-volt-soft/40 p-3">
            <p className="mb-1 text-[13px] font-bold text-volt-ink">IoT 스펙</p>
            <dl>
              <Row label="통신">{[iot.matter ? 'Matter' : '', ...iot.transports.map((t) => TRANSPORT_LABEL[t])].filter(Boolean).join(', ') || '—'}</Row>
              <Row label="역할">{ROLE_LABEL[iot.role]}</Row>
              {iot.provides?.length ? <Row label="제공하는 망">{iot.provides.map((t) => TRANSPORT_LABEL[t]).join(', ')}</Row> : null}
              <Row label="전원">
                {POWER_LABEL[iot.power]}
                {iot.needsNeutral ? <span className="ml-1.5 text-brick">· 중성선 필요</span> : null}
              </Row>
              <Row label="기능">{iot.capabilities.map((c) => CAPABILITY_LABEL[c]).join(', ') || '—'}</Row>
              <Row label="로컬 제어">{iot.localControl ? '가능 (클라우드 없이)' : '클라우드 필요'}</Row>
              {iot.haDomain ? (
                <Row label="Home Assistant">
                  <code className="font-mono text-[12px]">{iot.haDomain}</code> {HA_DOMAIN_LABEL[iot.haDomain]}
                </Row>
              ) : null}
            </dl>
          </div>
        ) : null}

        <section className="flex flex-col gap-2">
          <h4 className="text-[13px] font-bold text-ink-2">이 제품을 쓰는 자리 ({usedIn.length})</h4>
          {usedIn.length ? (
            <ul className="flex flex-col gap-1">
              {usedIn.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => openSpot(s.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-sunken">
                    <span className="min-w-0 flex-1 truncate">{spotLabel(s, roomOf(s.roomId))}</span>
                    <Badge tone={s.chosenProductId === product.id ? 'leaf' : 'neutral'}>{s.chosenProductId === product.id ? '결정' : '후보'}</Badge>
                    <StatusBadge status={s.status} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-ink-3">아직 어느 자리에도 넣지 않았어요.</p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h4 className="text-[13px] font-bold text-ink-2">자리에 후보로 추가</h4>
          {same.length + other.length ? (
            <div className="flex gap-1.5">
              <Select aria-label="후보로 넣을 자리" value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-0 flex-1">
                <option value="">자리 고르기…</option>
                {same.length ? (
                  <optgroup label={`${info?.label ?? ''} 자리`}>
                    {same.map((s) => (
                      <option key={s.id} value={s.id}>
                        {spotLabel(s, roomOf(s.roomId))}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {other.length ? (
                  <optgroup label="다른 자리">
                    {other.map((s) => (
                      <option key={s.id} value={s.id}>
                        {spotLabel(s, roomOf(s.roomId))} ({CATEGORY_INFO[s.category]?.label})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </Select>
              <Button variant="primary" onClick={addTo} disabled={!target}>
                추가
              </Button>
            </div>
          ) : (
            <p className="text-[12.5px] text-ink-3">
              {spots.length ? '모든 자리에 이미 들어가 있어요.' : rooms.length ? '자리를 먼저 만들어 주세요 (자리별 제품 화면).' : '방과 자리를 먼저 만들어 주세요.'}
            </p>
          )}
          {added ? (
            <p role="status" className="text-[12.5px] text-leaf">
              {added}
            </p>
          ) : null}
        </section>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-line-soft bg-surface px-4 py-3">
        {editable ? (
          confirmDelete ? (
            <>
              <span className="flex-1 text-[12.5px] text-brick" role="alert">
                {usedIn.length ? `${usedIn.length}개 자리에서도 빠져요. ` : ''}지울까요?
              </span>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                취소
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  removeProduct(product.id)
                  onClose()
                }}
              >
                삭제
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" className="text-brick!" onClick={() => setConfirmDelete(true)}>
                삭제
              </Button>
              <Button size="sm" variant="secondary" className="ml-auto" onClick={onClone}>
                복제
              </Button>
              <Button size="sm" variant="primary" onClick={onEdit}>
                수정
              </Button>
            </>
          )
        ) : (
          <>
            <span className="flex-1 text-[12px] text-ink-3">기본 카탈로그는 고칠 수 없어요</span>
            <Button size="sm" variant="primary" onClick={onClone}>
              복제해서 수정
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
