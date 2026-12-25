import type { Id, Opening, OpeningKind, Room, Vec2 } from '../../types.ts'
import { pointInPolygon } from '../../lib/util.ts'

/**
 * 3D 벽 만들기용 순수 함수들 (cm 단위, 평면 좌표).
 * 1) 방마다 변을 모아 같은 직선 위에서 겹치는 변을 하나의 벽으로 합친다 (이웃 방 경계 = 벽 하나).
 * 2) 벽을 문·창 둘레로 잘라 조각(piece)으로 나눈다.
 */

export const INTERIOR_THICKNESS = 12
export const EXTERIOR_THICKNESS = 20

/** 같은 직선으로 볼 허용 오차 cm */
const EPS = 1.5
/** 이보다 짧은 벽 조각은 버린다 cm */
const MIN_LEN = 1

export interface WallOpening {
  id: Id
  kind: OpeningKind
  /** 벽 시작점(a)에서 개구부 양 끝까지 거리 cm */
  start: number
  end: number
  /** 창턱 높이 */
  sill: number
  /** 개구부 윗면 높이 */
  head: number
}

export interface Wall {
  id: string
  a: Vec2
  b: Vec2
  length: number
  /** a→b 단위 방향 */
  dir: Vec2
  /** 왼쪽 법선 (평면 y가 아래라 화면에서는 시계 방향 기준 오른쪽) = (-dir.y, dir.x) */
  normal: Vec2
  thickness: number
  height: number
  exterior: boolean
  /** normal 쪽 방 / 반대쪽 방 */
  front?: Id
  back?: Id
  /** 외벽이면 방 쪽 면이 방 경계에 맞도록 바깥으로 민 중심선 거리 (normal 방향 +) */
  shift: number
  /** 외벽 모서리를 메우려고 양 끝을 두께 절반만큼 늘릴지 (같은 직선에 이어지는 벽이 없을 때만) */
  extendStart: boolean
  extendEnd: boolean
  openings: WallOpening[]
}

interface Line {
  /** 정규화한 방향 (x>0, 또는 x≈0이면 y>0) */
  dir: Vec2
  /** 원점에서 직선까지 부호 있는 거리 (normal·p) */
  c: number
  items: { t0: number; t1: number; roomId: Id; side: 1 | -1 }[]
}

function canonicalDir(a: Vec2, b: Vec2): Vec2 | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < MIN_LEN) return null
  let d = { x: dx / len, y: dy / len }
  if (d.x < -1e-9 || (Math.abs(d.x) <= 1e-9 && d.y < 0)) d = { x: -d.x, y: -d.y }
  return d
}

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y
const leftNormal = (d: Vec2): Vec2 => ({ x: -d.y, y: d.x })

/**
 * 방들의 변을 벽으로 합친다.
 * 같은 직선 위의 변들을 1차원 구간으로 펼쳐, 끝점마다 잘라 기본 구간을 만들고
 * 같은 방 조합을 가진 이웃 구간끼리 다시 잇는다.
 */
export function buildWalls(rooms: Room[], openings: Opening[] = []): Wall[] {
  const lines: Line[] = []

  for (const room of rooms) {
    const pts = room.points
    if (pts.length < 3) continue
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const d = canonicalDir(a, b)
      if (!d) continue
      const n = leftNormal(d)
      const c = dot(n, a)
      let line = lines.find((l) => Math.abs(dot(l.dir, d)) > 0.9995 && Math.abs(l.c - c) < EPS)
      if (!line) {
        line = { dir: d, c, items: [] }
        lines.push(line)
      }
      const ta = dot(line.dir, a)
      const tb = dot(line.dir, b)
      // 방이 이 변의 normal 쪽에 있는가: 변 가운데에서 normal로 살짝 들어간 점이 방 안이면 +1
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const ln = leftNormal(line.dir)
      const probe = { x: mid.x + ln.x * 2, y: mid.y + ln.y * 2 }
      const side: 1 | -1 = pointInPolygon(probe, pts) ? 1 : -1
      line.items.push({ t0: Math.min(ta, tb), t1: Math.max(ta, tb), roomId: room.id, side })
    }
  }

  const ceilingOf = new Map(rooms.map((r) => [r.id, r.ceilingHeight || 230]))
  const walls: Wall[] = []

  for (const line of lines) {
    const cuts = Array.from(new Set(line.items.flatMap((it) => [it.t0, it.t1]))).sort((p, q) => p - q)
    // 기본 구간마다 덮는 방 조합
    type Seg = { t0: number; t1: number; front?: Id; back?: Id; key: string }
    const segs: Seg[] = []
    for (let k = 0; k < cuts.length - 1; k++) {
      const t0 = cuts[k]
      const t1 = cuts[k + 1]
      if (t1 - t0 < MIN_LEN) continue
      const m = (t0 + t1) / 2
      let front: Id | undefined
      let back: Id | undefined
      for (const it of line.items) {
        if (it.t0 - 0.01 <= m && m <= it.t1 + 0.01) {
          if (it.side === 1) front ??= it.roomId
          else back ??= it.roomId
        }
      }
      if (!front && !back) continue
      const key = `${front ?? ''}|${back ?? ''}`
      const prev = segs[segs.length - 1]
      if (prev && prev.key === key && Math.abs(prev.t1 - t0) < 0.01) prev.t1 = t1
      else segs.push({ t0, t1, front, back, key })
    }

    const n = leftNormal(line.dir)
    segs.forEach((s, k) => {
      const a = { x: line.dir.x * s.t0 + n.x * line.c, y: line.dir.y * s.t0 + n.y * line.c }
      const b = { x: line.dir.x * s.t1 + n.x * line.c, y: line.dir.y * s.t1 + n.y * line.c }
      const exterior = !(s.front && s.back)
      const thickness = exterior ? EXTERIOR_THICKNESS : INTERIOR_THICKNESS
      const height = Math.max(s.front ? ceilingOf.get(s.front)! : 0, s.back ? ceilingOf.get(s.back)! : 0)
      // 외벽은 방 바깥쪽으로 두께 절반만큼 밀어, 방 안 치수가 도면과 같게
      const shift = exterior ? (s.front ? -thickness / 2 : thickness / 2) : 0
      walls.push({
        id: `w${walls.length}`,
        a: round(a),
        b: round(b),
        length: s.t1 - s.t0,
        dir: line.dir,
        normal: n,
        thickness,
        height,
        exterior,
        front: s.front,
        back: s.back,
        shift,
        extendStart: exterior && !(k > 0 && Math.abs(segs[k - 1].t1 - s.t0) < 0.01),
        extendEnd: exterior && !(k < segs.length - 1 && Math.abs(segs[k + 1].t0 - s.t1) < 0.01),
        openings: [],
      })
    })
  }

  attachOpenings(walls, rooms, openings)
  return walls
}

function round(p: Vec2): Vec2 {
  return { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }
}

/** 개구부를 그것이 놓인 벽에 붙인다. 이웃 방이 같은 문을 따로 그렸으면 하나만 남긴다. */
export function attachOpenings(walls: Wall[], rooms: Room[], openings: Opening[]): void {
  const roomById = new Map(rooms.map((r) => [r.id, r]))
  for (const o of openings) {
    const room = roomById.get(o.roomId)
    if (!room || room.points.length < 3) continue
    const i = ((o.edgeIndex % room.points.length) + room.points.length) % room.points.length
    const pa = room.points[i]
    const pb = room.points[(i + 1) % room.points.length]
    const len = Math.hypot(pb.x - pa.x, pb.y - pa.y)
    if (len < MIN_LEN) continue
    const center = { x: pa.x + ((pb.x - pa.x) / len) * o.offset, y: pa.y + ((pb.y - pa.y) / len) * o.offset }

    for (const w of walls) {
      const rel = { x: center.x - w.a.x, y: center.y - w.a.y }
      if (Math.abs(dot(rel, w.normal)) > EPS) continue
      if (Math.abs(dot(w.dir, { x: pb.x - pa.x, y: pb.y - pa.y })) / len < 0.999) continue
      const t = dot(rel, w.dir)
      if (t < -0.5 || t > w.length + 0.5) continue
      const half = Math.max(1, o.width) / 2
      const op: WallOpening = {
        id: o.id,
        kind: o.kind,
        start: Math.max(0, t - half),
        end: Math.min(w.length, t + half),
        sill: Math.max(0, o.kind === 'window' ? o.sill : 0),
        head: 0,
      }
      op.head = Math.min(w.height, op.sill + Math.max(1, o.height))
      const dup = w.openings.some((x) => Math.abs((x.start + x.end) / 2 - t) < 5 && Math.abs(x.end - x.start - (op.end - op.start)) < 5)
      if (!dup && op.end - op.start >= MIN_LEN) w.openings.push(op)
      break
    }
  }
  for (const w of walls) w.openings.sort((p, q) => p.start - q.start)
}

/** 벽 조각: 벽 시작점에서 [start, end] 구간, 높이 [bottom, top] cm */
export interface WallPiece {
  start: number
  end: number
  bottom: number
  top: number
}

/**
 * 벽을 개구부 둘레로 자른다. 개구부 사이는 통벽, 창 아래(창턱)와 문·창 위(인방)는 따로 조각.
 * maxHeight를 주면 그 높이에서 잘라낸다(돌하우스 단면 보기).
 */
export function splitWall(length: number, height: number, openings: WallOpening[], maxHeight = Infinity): WallPiece[] {
  const top = Math.min(height, maxHeight)
  if (length < MIN_LEN || top <= 0) return []
  const pieces: WallPiece[] = []
  const push = (start: number, end: number, bottom: number, t: number) => {
    const tt = Math.min(t, top)
    if (end - start >= MIN_LEN && tt - bottom >= 0.5) pieces.push({ start, end, bottom, top: tt })
  }
  const ops = [...openings].sort((p, q) => p.start - q.start)
  let cursor = 0
  for (const o of ops) {
    const s = Math.max(cursor, Math.max(0, o.start))
    const e = Math.min(length, o.end)
    if (e - s < MIN_LEN) continue
    push(cursor, s, 0, height)
    if (o.sill > 0) push(s, e, 0, o.sill)
    if (o.head < height) push(s, e, o.head, height)
    cursor = e
  }
  push(cursor, length, 0, height)
  return pieces
}

/**
 * 평면 다각형 → THREE.Shape용 점 (m 단위).
 * ShapeGeometry는 XY 평면이라 X축으로 -90° 돌려 바닥에 눕힌다. 그때 shape의 y가 -z가 되므로 y를 뒤집어 둔다.
 */
export function polygonToShapePoints(points: Vec2[], scale = 0.01): Vec2[] {
  return points.map((p) => ({ x: p.x * scale, y: -p.y * scale }))
}

/** 벽 조각의 3D 중심·크기 (m). 회전은 wallYaw(w) */
export function pieceTransform(w: Wall, p: WallPiece, scale = 0.01): { position: [number, number, number]; size: [number, number, number] } {
  const mid = (p.start + p.end) / 2
  const cx = w.a.x + w.dir.x * mid + w.normal.x * w.shift
  const cy = w.a.y + w.dir.y * mid + w.normal.y * w.shift
  // 외벽 모서리가 비지 않게 끝 조각을 두께 절반씩 늘린다
  const left = w.extendStart && p.start <= 0.01 ? w.thickness / 2 : 0
  const right = w.extendEnd && p.end >= w.length - 0.01 ? w.thickness / 2 : 0
  const len = p.end - p.start + left + right
  const ox = (right - left) / 2
  return {
    position: [(cx + w.dir.x * ox) * scale, ((p.bottom + p.top) / 2) * scale, (cy + w.dir.y * ox) * scale],
    size: [len * scale, (p.top - p.bottom) * scale, w.thickness * scale],
  }
}

/** 벽 로컬 x축(a→b)을 평면 dir에 맞추는 Y축 회전 (rad). 평면 y → 3D z */
export function wallYaw(w: Pick<Wall, 'dir'>): number {
  return -Math.atan2(w.dir.y, w.dir.x)
}

// ───── 걸어 다니기 충돌 ─────

/** 몸을 막는 벽 선분 (cm, 평면). 반지름 = 벽 두께 절반 */
export interface BlockSeg {
  a: Vec2
  b: Vec2
  r: number
}

/** 바닥에서 시작하는 조각만 막는다(문 위 인방은 지나갈 수 있음) */
export function blockingSegments(walls: Wall[], blockBelow = 150): BlockSeg[] {
  const out: BlockSeg[] = []
  for (const w of walls) {
    for (const p of splitWall(w.length, w.height, w.openings)) {
      if (p.bottom >= blockBelow) continue
      const ox = w.normal.x * w.shift
      const oy = w.normal.y * w.shift
      out.push({
        a: { x: w.a.x + w.dir.x * p.start + ox, y: w.a.y + w.dir.y * p.start + oy },
        b: { x: w.a.x + w.dir.x * p.end + ox, y: w.a.y + w.dir.y * p.end + oy },
        r: w.thickness / 2,
      })
    }
  }
  return out
}

function distToSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const l2 = vx * vx + vy * vy
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t))
}

export function collides(p: Vec2, segs: BlockSeg[], radius: number): boolean {
  return segs.some((s) => distToSeg(p, s.a, s.b) < s.r + radius)
}

/** 벽에 막히면 축 하나씩 미끄러지듯 움직인다. 한 번에 멀리 가도 벽을 뚫지 않게 잘게 나눠 걷는다 */
export function moveWithCollision(from: Vec2, to: Vec2, segs: BlockSeg[], radius = 22): Vec2 {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 8))
  let p = from
  for (let i = 1; i <= steps; i++) {
    const goal = { x: p.x + (to.x - from.x) / steps, y: p.y + (to.y - from.y) / steps }
    p = stepWithCollision(p, goal, segs, radius)
  }
  return p
}

function stepWithCollision(from: Vec2, to: Vec2, segs: BlockSeg[], radius: number): Vec2 {
  // 이미 벽 안에 끼어 있으면(순간이동 직후 등) 그냥 움직이게 둔다
  if (collides(from, segs, radius)) return to
  if (!collides(to, segs, radius)) return to
  const xOnly = { x: to.x, y: from.y }
  if (!collides(xOnly, segs, radius)) return xOnly
  const yOnly = { x: from.x, y: to.y }
  if (!collides(yOnly, segs, radius)) return yOnly
  return from
}
