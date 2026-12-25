import type { Opening, Product, ProductCategory, Room, Spot, Vec2 } from '../../types.ts'
import { CATEGORY_INFO } from '../../lib/labels.ts'
import { bounds, dist, edge, pointInPolygon, polygonArea } from '../../lib/util.ts'

/**
 * 평면도 편집기의 순수 기하 함수. 화면(px)과 도면(cm) 좌표 변환, 스냅, 변 투영, 히트 테스트.
 * React·스토어에 의존하지 않아 vitest로 검증한다.
 */

// ───── 카메라 ─────

/** screen = plan * k + (x, y). k는 cm당 px */
export interface Camera {
  x: number
  y: number
  k: number
}

export const MIN_ZOOM = 0.08
export const MAX_ZOOM = 8

export function screenToPlan(cam: Camera, s: Vec2): Vec2 {
  return { x: (s.x - cam.x) / cam.k, y: (s.y - cam.y) / cam.k }
}

export function planToScreen(cam: Camera, p: Vec2): Vec2 {
  return { x: p.x * cam.k + cam.x, y: p.y * cam.k + cam.y }
}

/** 화면 점 anchor를 고정한 채 배율을 factor만큼 바꾼다 */
export function zoomAt(cam: Camera, anchor: Vec2, factor: number): Camera {
  const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.k * factor))
  const real = k / cam.k
  return { k, x: anchor.x - (anchor.x - cam.x) * real, y: anchor.y - (anchor.y - cam.y) * real }
}

/** 도면 영역 b가 화면(w×h)에 padding px 여백으로 꽉 차게 */
export function fitCamera(b: { minX: number; minY: number; maxX: number; maxY: number }, w: number, h: number, padding = 48): Camera {
  const bw = Math.max(1, b.maxX - b.minX)
  const bh = Math.max(1, b.maxY - b.minY)
  const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min((w - padding * 2) / bw, (h - padding * 2) / bh)))
  return { k, x: w / 2 - ((b.minX + b.maxX) / 2) * k, y: h / 2 - ((b.minY + b.maxY) / 2) * k }
}

export function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  // 배율은 로그 공간에서 보간해야 확대·축소 속도가 고르게 느껴진다
  const k = Math.exp(Math.log(a.k) + (Math.log(b.k) - Math.log(a.k)) * t)
  return { k, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

// ───── 스냅 ─────

export function snapValue(n: number, step: number): number {
  return Math.round(n / step) * step
}

export function snapPoint(p: Vec2, step: number): Vec2 {
  return { x: snapValue(p.x, step), y: snapValue(p.y, step) }
}

export interface SnapResult {
  point: Vec2
  kind: 'vertex' | 'edge' | 'grid' | 'none'
}

/**
 * 그리기용 스냅: 가까운 꼭짓점 → 가까운 변 → 격자 순.
 * tol은 도면 cm 단위(화면 px / k).
 */
export function snapToFeatures(p: Vec2, rooms: Room[], tol: number, grid: number, opts: { exclude?: { roomId: string; index: number } } = {}): SnapResult {
  let best: Vec2 | undefined
  let bestD = tol
  for (const r of rooms) {
    r.points.forEach((v, i) => {
      if (opts.exclude && opts.exclude.roomId === r.id && opts.exclude.index === i) return
      const d = dist(p, v)
      if (d <= bestD) {
        bestD = d
        best = v
      }
    })
  }
  if (best) return { point: { ...best }, kind: 'vertex' }

  let edgeBest: Vec2 | undefined
  bestD = tol
  for (const r of rooms) {
    for (let i = 0; i < r.points.length; i++) {
      if (opts.exclude && opts.exclude.roomId === r.id && (opts.exclude.index === i || opts.exclude.index === (i + 1) % r.points.length)) continue
      const pr = projectOnSegment(p, r.points[i], r.points[(i + 1) % r.points.length])
      if (pr.distance <= bestD) {
        bestD = pr.distance
        edgeBest = pr.point
      }
    }
  }
  if (edgeBest) return { point: roundPoint(edgeBest), kind: 'edge' }
  if (grid > 0) return { point: snapPoint(p, grid), kind: 'grid' }
  return { point: p, kind: 'none' }
}

function roundPoint(p: Vec2): Vec2 {
  return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }
}

/** Shift: 직전 점에서 수평·수직·45°로 제한 */
export function constrainAngle(from: Vec2, to: Vec2): Vec2 {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const ang = Math.atan2(dy, dx)
  const step = Math.PI / 4
  const a = Math.round(ang / step) * step
  // 방향 위로 투영해서 커서를 따라가는 느낌을 살린다
  const len = dx * Math.cos(a) + dy * Math.sin(a)
  const out = { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len }
  return roundPoint(out)
}

// ───── 선분·변 ─────

/** 점을 선분 ab에 투영. t는 0~1, along은 a에서 cm */
export function projectOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; t: number; along: number; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  const point = { x: a.x + dx * t, y: a.y + dy * t }
  return { point, t, along: Math.sqrt(len2) * t, distance: dist(p, point) }
}

export interface EdgeHit {
  roomId: string
  edgeIndex: number
  /** 변 시작점에서 투영점까지 cm */
  offset: number
  point: Vec2
  distance: number
  length: number
}

/** 가장 가까운 방의 변 (maxDist 안에서) */
export function nearestEdge(p: Vec2, rooms: Room[], maxDist = Infinity): EdgeHit | undefined {
  let best: EdgeHit | undefined
  for (const r of rooms) {
    for (let i = 0; i < r.points.length; i++) {
      const e = edge(r.points, i)
      const pr = projectOnSegment(p, e.a, e.b)
      if (pr.distance > maxDist) continue
      // 공용 벽에서 두 방이 같은 거리면, 점이 안쪽에 있는 방을 고른다
      const better =
        !best ||
        pr.distance < best.distance - 0.5 ||
        (Math.abs(pr.distance - best.distance) <= 0.5 && pointInPolygon(p, r.points) && !pointInPolygon(p, roomPointsById(rooms, best.roomId)))
      if (better) best = { roomId: r.id, edgeIndex: i, offset: pr.along, point: pr.point, distance: pr.distance, length: e.length }
    }
  }
  return best
}

function roomPointsById(rooms: Room[], id: string): Vec2[] {
  return rooms.find((r) => r.id === id)?.points ?? []
}

/** 개구부 중심 offset을 변 안쪽으로 (양 끝에서 width/2 + margin) */
export function clampOpeningOffset(offset: number, width: number, edgeLength: number, margin = 5): number {
  const lo = width / 2 + margin
  const hi = edgeLength - width / 2 - margin
  if (hi < lo) return edgeLength / 2
  return Math.min(hi, Math.max(lo, offset))
}

/** 부호 있는 넓이. 화면 좌표(y 아래)에서 양수 = 눈으로 보기에 시계 방향 */
export function signedArea(points: Vec2[]): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

/** 계약대로 시계 방향으로 맞춘다 */
export function toClockwise(points: Vec2[]): Vec2[] {
  return signedArea(points) < 0 ? [...points].reverse() : points
}

/** 변 i의 방 안쪽을 향하는 단위 법선 */
export function inwardNormal(points: Vec2[], i: number): Vec2 {
  const { dir } = edge(points, i)
  const s = signedArea(points) >= 0 ? 1 : -1
  return { x: -dir.y * s, y: dir.x * s }
}

/** 두 꼭짓점으로 만든 사각형 (시계 방향) */
export function rectFromCorners(a: Vec2, b: Vec2): Vec2[] {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
}

// ───── 벽 ─────

export interface WallSegment {
  a: Vec2
  b: Vec2
  exterior: boolean
}

/**
 * 모든 방의 변을 벽 조각으로. 다른 방의 변과 겹치는 구간은 내벽, 나머지는 외벽.
 * 공용 벽은 한 번만 낸다(먼저 나온 방 기준).
 */
export function wallSegments(rooms: Room[], eps = 1): WallSegment[] {
  const out: WallSegment[] = []
  const emittedInterior: { a: Vec2; b: Vec2 }[] = []
  rooms.forEach((r, ri) => {
    for (let i = 0; i < r.points.length; i++) {
      const e = edge(r.points, i)
      if (e.length < eps) continue
      // 이 변 위에서 다른 방 변이 덮는 구간 [s, t] (cm)
      const covered: [number, number][] = []
      rooms.forEach((o, oi) => {
        if (oi === ri) return
        for (let j = 0; j < o.points.length; j++) {
          const f = edge(o.points, j)
          if (!collinear(e.a, e.b, f.a, f.b, eps)) continue
          const s1 = along(e, f.a)
          const s2 = along(e, f.b)
          const lo = Math.max(0, Math.min(s1, s2))
          const hi = Math.min(e.length, Math.max(s1, s2))
          if (hi - lo > eps) covered.push([lo, hi])
        }
      })
      const merged = mergeIntervals(covered)
      let cur = 0
      const pt = (s: number): Vec2 => ({ x: e.a.x + e.dir.x * s, y: e.a.y + e.dir.y * s })
      for (const [lo, hi] of merged) {
        if (lo - cur > eps) out.push({ a: pt(cur), b: pt(lo), exterior: true })
        const seg = { a: pt(lo), b: pt(hi) }
        if (!emittedInterior.some((x) => sameSegment(x, seg, eps))) {
          emittedInterior.push(seg)
          out.push({ ...seg, exterior: false })
        }
        cur = hi
      }
      if (e.length - cur > eps) out.push({ a: pt(cur), b: pt(e.length), exterior: true })
    }
  })
  return out
}

function along(e: { a: Vec2; dir: Vec2 }, p: Vec2): number {
  return (p.x - e.a.x) * e.dir.x + (p.y - e.a.y) * e.dir.y
}

function collinear(a: Vec2, b: Vec2, c: Vec2, d: Vec2, eps: number): boolean {
  const len = dist(a, b)
  if (!len) return false
  // c, d 둘 다 ab 직선 위에 있어야 한다
  const cross = (p: Vec2) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len
  return cross(c) <= eps && cross(d) <= eps
}

function mergeIntervals(xs: [number, number][]): [number, number][] {
  const s = [...xs].sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  for (const it of s) {
    const last = out[out.length - 1]
    if (last && it[0] <= last[1]) last[1] = Math.max(last[1], it[1])
    else out.push([it[0], it[1]])
  }
  return out
}

function sameSegment(p: { a: Vec2; b: Vec2 }, q: { a: Vec2; b: Vec2 }, eps: number): boolean {
  return (dist(p.a, q.a) <= eps && dist(p.b, q.b) <= eps) || (dist(p.a, q.b) <= eps && dist(p.b, q.a) <= eps)
}

// ───── 자리 풋프린트 ─────

/** 제품을 고르지 않은 자리의 기본 크기 (가로 × 깊이 cm) */
export const DEFAULT_FOOTPRINT: Partial<Record<ProductCategory, { w: number; d: number }>> = {
  sofa: { w: 220, d: 95 },
  table: { w: 160, d: 80 },
  chair: { w: 50, d: 52 },
  bed: { w: 160, d: 210 },
  storage: { w: 100, d: 45 },
  desk: { w: 140, d: 70 },
  shelf: { w: 80, d: 30 },
  rug: { w: 200, d: 140 },
  curtain: { w: 200, d: 15 },
  decor: { w: 40, d: 40 },
  'kitchen-cabinet': { w: 240, d: 60 },
  'built-in': { w: 180, d: 60 },
  sink: { w: 60, d: 48 },
  faucet: { w: 20, d: 20 },
  toilet: { w: 40, d: 70 },
  shower: { w: 90, d: 90 },
  appliance: { w: 70, d: 70 },
}

export type SpotShape = 'rect' | 'marker'

/** IoT 그룹이거나 고른 제품에 iot 스펙이 있으면 둥근 마커 */
export function isIotSpot(spot: Spot, product?: Product): boolean {
  return CATEGORY_INFO[spot.category].group === 'iot' || !!product?.iot
}

export function spotShape(spot: Spot, product?: Product): SpotShape {
  const group = CATEGORY_INFO[spot.category].group
  if (group === 'iot' || group === 'finish') return 'marker'
  // 가전처럼 가구 그룹이어도 치수 없는 IoT 기기는 마커로
  if (product?.iot && !(product.dims.w > 0 && product.dims.d > 0)) return 'marker'
  return 'rect'
}

/** 평면에 그릴 가로·깊이. 제품 치수가 있으면 그것, 없으면 기본값 */
export function footprintSize(spot: Spot, product?: Product): { w: number; d: number } {
  if (product && product.dims.w > 0 && product.dims.d > 0) return { w: product.dims.w, d: product.dims.d }
  return DEFAULT_FOOTPRINT[spot.category] ?? { w: 40, d: 40 }
}

export function rotate(p: Vec2, deg: number, origin: Vec2 = { x: 0, y: 0 }): Vec2 {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  const x = p.x - origin.x
  const y = p.y - origin.y
  return { x: origin.x + x * c - y * s, y: origin.y + x * s + y * c }
}

/** 중심 c, 크기 w×d, 시계 방향 회전 deg인 사각형 네 꼭짓점 (시계 방향) */
export function footprintCorners(c: Vec2, w: number, d: number, deg: number): Vec2[] {
  const hw = w / 2
  const hd = d / 2
  return [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ].map((p) => {
    const q = rotate(p, deg)
    return { x: q.x + c.x, y: q.y + c.y }
  })
}

export function pointInFootprint(p: Vec2, c: Vec2, w: number, d: number, deg: number): boolean {
  const local = rotate(p, -deg, c)
  return Math.abs(local.x - c.x) <= w / 2 && Math.abs(local.y - c.y) <= d / 2
}

export function normalizeDeg(deg: number): number {
  const d = ((deg % 360) + 360) % 360
  return Math.round(d * 100) / 100
}

/** 중심에서 점 p를 향한 각도 → 회전값 (0° = 위쪽 핸들) */
export function angleFromHandle(c: Vec2, p: Vec2): number {
  return normalizeDeg((Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90)
}

// ───── 방 ─────

/** 점을 품은 방. 겹치면 넓이가 작은 방(안쪽 방)을 우선 */
export function roomAt(p: Vec2, rooms: Room[]): Room | undefined {
  let best: Room | undefined
  let bestA = Infinity
  for (const r of rooms) {
    if (r.points.length < 3 || !pointInPolygon(p, r.points)) continue
    const a = polygonArea(r.points)
    if (a < bestA) {
      bestA = a
      best = r
    }
  }
  return best
}

/** 다각형 경계에서 가장 가까운 점 */
export function nearestPointOnPolygon(p: Vec2, points: Vec2[]): Vec2 {
  let best = points[0] ?? p
  let bestD = Infinity
  for (let i = 0; i < points.length; i++) {
    const pr = projectOnSegment(p, points[i], points[(i + 1) % points.length])
    if (pr.distance < bestD) {
      bestD = pr.distance
      best = pr.point
    }
  }
  return best
}

/**
 * 끌어 놓은 자리의 방 결정: 어느 방 안이면 그 방(지금 방 우선), 밖이면 지금 방 경계 안쪽으로 당긴다.
 */
export function constrainToRooms(p: Vec2, rooms: Room[], currentRoomId: string): { roomId: string; point: Vec2 } {
  const current = rooms.find((r) => r.id === currentRoomId)
  if (current && pointInPolygon(p, current.points)) return { roomId: current.id, point: p }
  const other = roomAt(p, rooms)
  if (other) return { roomId: other.id, point: p }
  if (!current || current.points.length < 3) return { roomId: currentRoomId, point: p }
  const q = nearestPointOnPolygon(p, current.points)
  // 경계 위에서 안쪽으로 1cm 들인다
  const c = centroidOf(current.points)
  const v = { x: c.x - q.x, y: c.y - q.y }
  const len = Math.hypot(v.x, v.y) || 1
  return { roomId: current.id, point: roundPoint({ x: q.x + (v.x / len) * 1, y: q.y + (v.y / len) * 1 }) }
}

function centroidOf(points: Vec2[]): Vec2 {
  const n = points.length || 1
  return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n }
}

export function translatePoints(points: Vec2[], dx: number, dy: number): Vec2[] {
  return points.map((p) => ({ x: p.x + dx, y: p.y + dy }))
}

/** 집 전체 경계 (방 + 자리). 비었으면 undefined */
export function homeBounds(rooms: Room[], spots: Spot[] = []): ReturnType<typeof bounds> | undefined {
  const pts: Vec2[] = rooms.flatMap((r) => r.points)
  for (const s of spots) pts.push(s.position)
  if (!pts.length) return undefined
  return bounds(pts)
}

// ───── 히트 테스트 ─────

export type HitTarget =
  | { type: 'rotate'; spotId: string }
  | { type: 'vertex'; roomId: string; index: number }
  | { type: 'spot'; spotId: string }
  | { type: 'opening'; openingId: string }
  | { type: 'room'; roomId: string }

export interface HitScene {
  rooms: Room[]
  openings: Opening[]
  /** 보이는 자리만, 그리는 순서대로 (뒤가 위) */
  spots: { spot: Spot; shape: SpotShape; w: number; d: number }[]
  selectedRoomId?: string
  selectedSpotId?: string
  /** cm. 화면 px 기준 허용 오차를 k로 나눈 값 */
  tol: number
  /** 마커 반지름 cm */
  markerRadius: number
  /** 회전 핸들 거리(자리 앞면에서) cm */
  rotateHandleGap: number
}

/** 우선순위: 선택된 자리 회전 핸들 → 선택된 방 꼭짓점 → 자리(위에서부터) → 문·창 → 방(작은 것 우선) */
export function hitTest(p: Vec2, scene: HitScene): HitTarget | undefined {
  const sel = scene.spots.find((s) => s.spot.id === scene.selectedSpotId)
  if (sel && sel.shape === 'rect') {
    const h = rotateHandlePos(sel.spot.position, sel.d, sel.spot.rotation, scene.rotateHandleGap)
    if (dist(p, h) <= scene.tol * 1.2) return { type: 'rotate', spotId: sel.spot.id }
  }
  const selRoom = scene.rooms.find((r) => r.id === scene.selectedRoomId)
  if (selRoom) {
    for (let i = 0; i < selRoom.points.length; i++) {
      if (dist(p, selRoom.points[i]) <= scene.tol) return { type: 'vertex', roomId: selRoom.id, index: i }
    }
  }
  for (let i = scene.spots.length - 1; i >= 0; i--) {
    const s = scene.spots[i]
    if (s.shape === 'marker') {
      if (dist(p, s.spot.position) <= scene.markerRadius + scene.tol * 0.3) return { type: 'spot', spotId: s.spot.id }
    } else if (pointInFootprint(p, s.spot.position, s.w, s.d, s.spot.rotation)) {
      return { type: 'spot', spotId: s.spot.id }
    }
  }
  for (const o of scene.openings) {
    const r = scene.rooms.find((x) => x.id === o.roomId)
    if (!r || o.edgeIndex >= r.points.length) continue
    const e = edge(r.points, o.edgeIndex)
    const a = { x: e.a.x + e.dir.x * (o.offset - o.width / 2), y: e.a.y + e.dir.y * (o.offset - o.width / 2) }
    const b = { x: e.a.x + e.dir.x * (o.offset + o.width / 2), y: e.a.y + e.dir.y * (o.offset + o.width / 2) }
    if (projectOnSegment(p, a, b).distance <= Math.max(scene.tol, 8)) return { type: 'opening', openingId: o.id }
  }
  const room = roomAt(p, scene.rooms)
  if (room) return { type: 'room', roomId: room.id }
  return undefined
}

/** 회전 핸들 위치: 자리의 위쪽(로컬 -y) 면에서 gap만큼 바깥 */
export function rotateHandlePos(c: Vec2, d: number, deg: number, gap: number): Vec2 {
  const q = rotate({ x: 0, y: -(d / 2 + gap) }, deg)
  return { x: c.x + q.x, y: c.y + q.y }
}

/** 개구부의 양 끝점과 방향 (그리기·히트 테스트용) */
export function openingGeometry(o: Opening, room: Room | undefined) {
  if (!room || o.edgeIndex >= room.points.length || room.points.length < 2) return undefined
  const e = edge(room.points, o.edgeIndex)
  const n = inwardNormal(room.points, o.edgeIndex)
  const center = { x: e.a.x + e.dir.x * o.offset, y: e.a.y + e.dir.y * o.offset }
  const a = { x: center.x - (e.dir.x * o.width) / 2, y: center.y - (e.dir.y * o.width) / 2 }
  const b = { x: center.x + (e.dir.x * o.width) / 2, y: center.y + (e.dir.y * o.width) / 2 }
  return { a, b, center, dir: e.dir, normal: n, edgeLength: e.length }
}

/** 점 p가 다각형 꼭짓점들과 겹치지 않는 단순 다각형인지 (최소 3점, 넓이 > 0) */
export function isValidPolygon(points: Vec2[], minArea = 100): boolean {
  return points.length >= 3 && Math.abs(signedArea(points)) >= minArea
}

/** cm → "3.2m" / "85cm" */
export function formatLength(cm: number): string {
  const r = Math.round(cm)
  if (Math.abs(r) >= 100) return `${(r / 100).toFixed(2).replace(/\.?0+$/, '')}m`
  return `${r}cm`
}
