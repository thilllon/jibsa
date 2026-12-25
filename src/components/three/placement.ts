import type { Product, Spot, Vec2 } from '../../types.ts'
import { DEFAULT_DIMS } from './colors.ts'
import type { Wall } from './walls.ts'

/**
 * 자리 → 3D 배치 (순수 함수). 결과 단위는 m.
 * 모델 원점은 바닥면 가운데, 모델의 앞은 +z.
 * 벽 부착(mount: 'wall')이면 가장 가까운 벽면에 등을 붙이고 방 안쪽을 보게 돌린다.
 */

export interface Placement {
  position: [number, number, number]
  /** Y축 회전 rad */
  yaw: number
  /** m */
  w: number
  d: number
  h: number
  /** 벽에 붙였는가 */
  snapped: boolean
}

const SNAP_DIST = 80 // cm

export function spotDims(spot: Spot, product?: Product): { w: number; d: number; h: number } {
  const def = DEFAULT_DIMS[spot.category] ?? { w: 40, d: 40, h: 40 }
  const p = product?.dims
  const pick = (v: number | undefined, fallback: number) => (v && v > 0 ? v : fallback || 10)
  return { w: pick(p?.w, def.w), d: pick(p?.d, def.d), h: pick(p?.h, def.h) }
}

export function placeSpot(spot: Spot, product: Product | undefined, ceilingHeight: number, walls: Wall[]): Placement {
  const dims = spotDims(spot, product)
  const ceil = ceilingHeight || 230
  // 시계 방향(평면 y 아래) 회전 → Y축 회전은 부호 반대
  let yaw = (-(spot.rotation || 0) * Math.PI) / 180
  let px = spot.position.x
  let pz = spot.position.y
  let snapped = false

  if (spot.mount === 'wall' && walls.length) {
    const hit = nearestWall(spot.position, walls)
    if (hit && hit.dist < SNAP_DIST + dims.d) {
      const { foot, inward, wall } = hit
      const off = wall.thickness / 2 + dims.d / 2 + 0.2
      px = foot.x + inward.x * off
      pz = foot.y + inward.y * off
      // 로컬 +z가 inward를 보도록: (sin yaw, cos yaw) = inward
      yaw = Math.atan2(inward.x, inward.y)
      snapped = true
    }
  }

  let bottom = spot.elevation || 0
  if (spot.mount === 'ceiling') bottom = ceil - dims.h
  // 높이가 천장을 뚫지 않게
  if (spot.mount !== 'ceiling' && bottom + dims.h > ceil) bottom = Math.max(0, ceil - dims.h)

  return {
    position: [px * 0.01, bottom * 0.01, pz * 0.01],
    yaw,
    w: dims.w * 0.01,
    d: dims.d * 0.01,
    h: dims.h * 0.01,
    snapped,
  }
}

/** 가장 가까운 벽 중심선 위의 점과, 그 점에서 자리 쪽을 향하는 단위 법선 */
export function nearestWall(p: Vec2, walls: Wall[]): { wall: Wall; foot: Vec2; inward: Vec2; dist: number } | undefined {
  let best: { wall: Wall; foot: Vec2; inward: Vec2; dist: number } | undefined
  for (const w of walls) {
    const ax = w.a.x + w.normal.x * w.shift
    const ay = w.a.y + w.normal.y * w.shift
    const t = Math.max(0, Math.min(w.length, (p.x - ax) * w.dir.x + (p.y - ay) * w.dir.y))
    const foot = { x: ax + w.dir.x * t, y: ay + w.dir.y * t }
    const s = (p.x - foot.x) * w.normal.x + (p.y - foot.y) * w.normal.y
    const dist = Math.hypot(p.x - foot.x, p.y - foot.y) - w.thickness / 2
    // 벽 끝을 넘어선 점은 옆 벽에 맡긴다
    const along = (p.x - ax) * w.dir.x + (p.y - ay) * w.dir.y
    if (along < -5 || along > w.length + 5) continue
    if (!best || dist < best.dist) {
      // 자리가 정확히 벽 위면 앞쪽 방(front)을 안쪽으로 본다
      const sign = Math.abs(s) < 0.5 ? (w.front ? 1 : -1) : Math.sign(s)
      best = { wall: w, foot, inward: { x: w.normal.x * sign, y: w.normal.y * sign }, dist }
    }
  }
  return best
}
