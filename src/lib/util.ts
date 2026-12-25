import type { Vec2 } from '../types.ts'

/** 짧은 무작위 id (prefix_xxxxxxxx) */
export function uid(prefix = 'id'): string {
  const a = new Uint8Array(6)
  crypto.getRandomValues(a)
  return `${prefix}_${Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10)}`
}

const won = new Intl.NumberFormat('ko-KR')

/** 1234567 → "1,234,567원" */
export function formatWon(n: number): string {
  return `${won.format(Math.round(n))}원`
}

/** 12345678 → "1,235만원" (만원 단위 반올림) */
export function formatManwon(n: number): string {
  const man = Math.round(n / 10_000)
  return `${won.format(man)}만원`
}

/** 분 → "HH:MM" */
export function minuteToHHMM(m: number): string {
  const mm = ((Math.round(m) % 1440) + 1440) % 1440
  return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`
}

/** "HH:MM" → 분 */
export function hhmmToMinute(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/** 한글 이름도 받아 HA 엔터티 id에 쓸 수 있는 slug. 영숫자가 없으면 fallback */
export function slugify(s: string, fallback = 'item'): string {
  const out = s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return out || fallback
}

// ───── 기하 ─────

/** 다각형 넓이 cm² (부호 없는 값) */
export function polygonArea(points: Vec2[]): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

/** cm² → ㎡ (소수 1자리) */
export function cm2ToM2(a: number): number {
  return Math.round(a / 1000) / 10
}

/** 다각형 둘레 cm */
export function polygonPerimeter(points: Vec2[]): number {
  let s = 0
  for (let i = 0; i < points.length; i++) s += dist(points[i], points[(i + 1) % points.length])
  return s
}

export function polygonCentroid(points: Vec2[]): Vec2 {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const q = points[(i + 1) % points.length]
    const f = p.x * q.y - q.x * p.y
    a += f
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  if (Math.abs(a) < 1e-9) {
    const n = points.length || 1
    return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n }
  }
  return { x: cx / (3 * a), y: cy / (3 * a) }
}

export function pointInPolygon(p: Vec2, points: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]
    const b = points[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** 변 i의 시작·끝·길이·단위 방향 */
export function edge(points: Vec2[], i: number): { a: Vec2; b: Vec2; length: number; dir: Vec2 } {
  const a = points[i]
  const b = points[(i + 1) % points.length]
  const length = dist(a, b)
  return { a, b, length, dir: length ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : { x: 1, y: 0 } }
}

/** 변 i 위, 시작점에서 offset cm 떨어진 점 */
export function pointOnEdge(points: Vec2[], i: number, offset: number): Vec2 {
  const e = edge(points, i)
  return { x: e.a.x + e.dir.x * offset, y: e.a.y + e.dir.y * offset }
}

/** 축 정렬 경계 상자 */
export function bounds(points: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

export function snap(n: number, step: number): number {
  return Math.round(n / step) * step
}
