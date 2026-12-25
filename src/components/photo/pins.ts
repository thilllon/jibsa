import type { Id, PhotoAnchor, Spot } from '../../types.ts'

/** 자리 상태별 핀 색 (배경, 글자) */
export const STATUS_PIN: Record<Spot['status'], { bg: string; fg: string; ring: string }> = {
  idea: { bg: 'bg-surface', fg: 'text-ink', ring: 'ring-ink/40' },
  deciding: { bg: 'bg-oak', fg: 'text-ink', ring: 'ring-oak-ink/50' },
  decided: { bg: 'bg-volt', fg: 'text-white', ring: 'ring-volt-ink/60' },
  ordered: { bg: 'bg-blueprint', fg: 'text-white', ring: 'ring-blueprint/60' },
  installed: { bg: 'bg-leaf', fg: 'text-white', ring: 'ring-leaf/60' },
}

export interface PhotoPin {
  spot: Spot
  anchor: PhotoAnchor
  /** 1부터 */
  n: number
}

/** 이 사진에 찍힌 자리 핀들 (자리 하나가 같은 사진에 앵커 여러 개면 첫 번째만) */
export function pinsForPhoto(spots: Spot[], photoId: Id): PhotoPin[] {
  const out: PhotoPin[] = []
  for (const spot of spots) {
    const anchor = spot.anchors.find((a) => a.photoId === photoId)
    if (anchor) out.push({ spot, anchor, n: out.length + 1 })
  }
  return out
}

/** 입력 중인 곳에서는 단축키를 먹지 않게 */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)
}

export interface PopoverPlacement {
  left: number
  top: number
  /** 화면보다 키가 크면 이 높이로 자르고 안에서 스크롤 */
  maxHeight: number
}

/**
 * 핀 팝오버 위치 (position: fixed 기준). 점 오른쪽 아래로 펼치되,
 * 넘치면 반대쪽으로 뒤집고, 그래도 넘치면 화면 안으로 밀어 넣는다.
 */
export function placePopover(
  anchor: { x: number; y: number },
  size: { w: number; h: number },
  viewport: { w: number; h: number },
  gap = 14,
  margin = 8,
): PopoverPlacement {
  const maxHeight = Math.max(0, viewport.h - margin * 2)
  const h = Math.min(size.h, maxHeight)
  const w = Math.min(size.w, Math.max(0, viewport.w - margin * 2))
  let left = anchor.x + gap
  if (left + w > viewport.w - margin) left = anchor.x - gap - w
  let top = anchor.y - 8
  if (top + h > viewport.h - margin) top = anchor.y + 8 - h
  left = Math.min(Math.max(left, margin), Math.max(margin, viewport.w - margin - w))
  top = Math.min(Math.max(top, margin), Math.max(margin, viewport.h - margin - h))
  return { left, top, maxHeight }
}
