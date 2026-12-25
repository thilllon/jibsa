import { describe, expect, it } from 'vitest'
import type { Opening, Room, Vec2 } from '../../types.ts'
import { DEMO_ROOMS } from '../../data/demo.ts'
import { blockingSegments, buildWalls, EXTERIOR_THICKNESS, moveWithCollision, INTERIOR_THICKNESS, pieceTransform, polygonToShapePoints, splitWall, wallYaw, type WallOpening } from './walls.ts'
import { colorTempToKelvin, kelvinToHex, pickRealLights, sunState } from './lighting.ts'

function rect(id: string, x0: number, y0: number, x1: number, y1: number, ceilingHeight = 230): Room {
  const points: Vec2[] = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
  return { id, name: id, kind: 'bedroom', points, ceilingHeight, finishes: {} }
}

const totalLength = (ws: { length: number }[]) => ws.reduce((s, w) => s + w.length, 0)

describe('buildWalls', () => {
  it('방 하나는 외벽 네 개', () => {
    const walls = buildWalls([rect('a', 0, 0, 400, 300)])
    expect(walls).toHaveLength(4)
    expect(walls.every((w) => w.exterior && w.thickness === EXTERIOR_THICKNESS)).toBe(true)
    expect(totalLength(walls)).toBeCloseTo(1400)
  })

  it('이웃한 두 방의 공유 변은 내벽 하나로 합친다', () => {
    const walls = buildWalls([rect('a', 0, 0, 400, 300), rect('b', 400, 0, 700, 300)])
    const interior = walls.filter((w) => !w.exterior)
    expect(interior).toHaveLength(1)
    expect(interior[0].thickness).toBe(INTERIOR_THICKNESS)
    expect(interior[0].length).toBeCloseTo(300)
    expect(new Set([interior[0].front, interior[0].back])).toEqual(new Set(['a', 'b']))
    // 위·아래 외벽은 방마다 나뉜 채 이어진다: 둘레 = 2*700 + 2*300
    expect(totalLength(walls.filter((w) => w.exterior))).toBeCloseTo(2000)
  })

  it('부분만 겹치는 공유 변은 겹친 구간만 내벽', () => {
    // b는 a 오른쪽에 붙되 y 100~400 (a는 0~300)
    const walls = buildWalls([rect('a', 0, 0, 400, 300), rect('b', 400, 100, 700, 400)])
    const onX400 = walls.filter((w) => Math.abs(w.a.x - 400) < 0.01 && Math.abs(w.b.x - 400) < 0.01)
    expect(onX400.map((w) => [Math.min(w.a.y, w.b.y), Math.max(w.a.y, w.b.y), w.exterior])).toEqual([
      [0, 100, true],
      [100, 300, false],
      [300, 400, true],
    ])
  })

  it('외벽은 방 바깥쪽으로 밀린다', () => {
    const walls = buildWalls([rect('a', 0, 0, 400, 300)])
    for (const w of walls) {
      const { position } = pieceTransform(w, { start: 0, end: w.length, bottom: 0, top: 230 }, 1)
      const inside = position[0] > 0 && position[0] < 400 && position[2] > 0 && position[2] < 300
      expect(inside).toBe(false)
    }
  })

  it('높이는 양쪽 방 천장 중 높은 쪽', () => {
    const walls = buildWalls([rect('a', 0, 0, 400, 300, 240), rect('b', 400, 0, 700, 300, 220)])
    expect(walls.find((w) => !w.exterior)?.height).toBe(240)
  })

  it('데모 집: 내벽이 중복 없이 만들어진다', () => {
    const walls = buildWalls(DEMO_ROOMS)
    // 모든 방 변 길이 합 = 외벽 + 2 × 내벽
    const edgeSum = DEMO_ROOMS.reduce((s, r) => s + 2 * (r.points[1].x - r.points[0].x) + 2 * (r.points[2].y - r.points[1].y), 0)
    const ext = totalLength(walls.filter((w) => w.exterior))
    const int = totalLength(walls.filter((w) => !w.exterior))
    expect(ext + 2 * int).toBeCloseTo(edgeSum)
    // 바깥 둘레는 최소 외벽 (데모 도면 틈이 있으면 그만큼 더 길어진다)
    expect(ext).toBeGreaterThanOrEqual(2 * 1200 + 2 * 880 - 0.01)
    expect(int).toBeGreaterThan(0)
  })

  it('개구부를 해당 벽에 붙이고, 이웃 방이 같은 문을 또 그려도 하나만', () => {
    const rooms = [rect('a', 0, 0, 400, 300), rect('b', 400, 0, 700, 300)]
    const openings: Opening[] = [
      // a의 변 1: (400,0)→(400,300). 시작점에서 150cm = y 150
      { id: 'd1', kind: 'door', roomId: 'a', edgeIndex: 1, offset: 150, width: 90, height: 210, sill: 0 },
      // b의 변 3: (400,300)→(400,0). 시작점에서 150cm = y 150 (같은 문)
      { id: 'd2', kind: 'door', roomId: 'b', edgeIndex: 3, offset: 150, width: 90, height: 210, sill: 0 },
      // a의 변 0 (위쪽 외벽) 창문
      { id: 'w1', kind: 'window', roomId: 'a', edgeIndex: 0, offset: 200, width: 120, height: 120, sill: 90 },
    ]
    const walls = buildWalls(rooms, openings)
    const inner = walls.find((w) => !w.exterior)!
    expect(inner.openings).toHaveLength(1)
    expect(inner.openings[0].end - inner.openings[0].start).toBeCloseTo(90)
    const top = walls.find((w) => w.openings.some((o) => o.id === 'w1'))!
    const win = top.openings[0]
    expect(win.sill).toBe(90)
    expect(win.head).toBe(210)
    expect((win.start + win.end) / 2).toBeCloseTo(200)
  })

  it('점이 3개 미만인 방, 길이 0인 변은 무시', () => {
    const bad: Room = { id: 'x', name: 'x', kind: 'other', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], ceilingHeight: 230, finishes: {} }
    expect(buildWalls([bad])).toEqual([])
    const dup = rect('d', 0, 0, 100, 100)
    dup.points.splice(1, 0, { x: 0, y: 0 })
    expect(buildWalls([dup])).toHaveLength(4)
    expect(buildWalls([])).toEqual([])
  })

  it('대각선 벽도 처리', () => {
    const tri: Room = {
      id: 't',
      name: 't',
      kind: 'other',
      points: [
        { x: 0, y: 0 },
        { x: 300, y: 0 },
        { x: 0, y: 300 },
      ],
      ceilingHeight: 230,
      finishes: {},
    }
    const walls = buildWalls([tri])
    expect(walls).toHaveLength(3)
    expect(totalLength(walls)).toBeCloseTo(600 + 300 * Math.SQRT2)
  })
})

describe('splitWall', () => {
  const door: WallOpening = { id: 'd', kind: 'door', start: 100, end: 190, sill: 0, head: 210 }
  const win: WallOpening = { id: 'w', kind: 'window', start: 250, end: 370, sill: 90, head: 210 }

  it('개구부가 없으면 통벽 하나', () => {
    expect(splitWall(400, 230, [])).toEqual([{ start: 0, end: 400, bottom: 0, top: 230 }])
  })

  it('문: 양옆 통벽 + 위 인방', () => {
    expect(splitWall(400, 230, [door])).toEqual([
      { start: 0, end: 100, bottom: 0, top: 230 },
      { start: 100, end: 190, bottom: 210, top: 230 },
      { start: 190, end: 400, bottom: 0, top: 230 },
    ])
  })

  it('창: 창턱 아래와 위 조각', () => {
    const p = splitWall(400, 230, [win, door])
    expect(p).toContainEqual({ start: 250, end: 370, bottom: 0, top: 90 })
    expect(p).toContainEqual({ start: 250, end: 370, bottom: 210, top: 230 })
    expect(p).toContainEqual({ start: 190, end: 250, bottom: 0, top: 230 })
    expect(p).toContainEqual({ start: 370, end: 400, bottom: 0, top: 230 })
  })

  it('돌하우스 단면 높이로 자르면 높은 조각은 사라진다', () => {
    const p = splitWall(400, 230, [door, win], 110)
    expect(p.every((x) => x.top <= 110)).toBe(true)
    expect(p.some((x) => x.bottom >= 110)).toBe(false)
    expect(p).toContainEqual({ start: 250, end: 370, bottom: 0, top: 90 })
  })

  it('천장까지 닿는 문은 위 조각이 없고, 겹친 개구부도 깨지지 않는다', () => {
    const tall: WallOpening = { id: 't', kind: 'opening', start: 0, end: 120, sill: 0, head: 230 }
    const overlap: WallOpening = { id: 'o', kind: 'door', start: 100, end: 200, sill: 0, head: 210 }
    const p = splitWall(300, 230, [tall, overlap])
    expect(p).toEqual([
      { start: 120, end: 200, bottom: 210, top: 230 },
      { start: 200, end: 300, bottom: 0, top: 230 },
    ])
  })
})

describe('기하 보조', () => {
  it('polygonToShapePoints: cm → m, y 뒤집기', () => {
    expect(polygonToShapePoints([{ x: 100, y: 200 }])).toEqual([{ x: 1, y: -2 }])
  })

  it('wallYaw: 로컬 x축이 평면 방향을 따른다', () => {
    for (const dir of [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: Math.SQRT1_2, y: Math.SQRT1_2 },
    ]) {
      const a = wallYaw({ dir })
      // Y축 회전으로 (1,0,0) → (cos a, 0, -sin a)
      expect(Math.cos(a)).toBeCloseTo(dir.x)
      expect(-Math.sin(a)).toBeCloseTo(dir.y)
    }
  })
})

describe('조명 계산', () => {
  it('해: 정오는 높고 밝다, 자정은 어둡다', () => {
    const noon = sunState(12 * 60 + 15)
    expect(noon.daylight).toBeGreaterThan(0.9)
    expect(noon.dir[1]).toBeGreaterThan(0.7)
    expect(noon.dir[2]).toBeGreaterThan(0) // 남쪽
    const night = sunState(0)
    expect(night.daylight).toBe(0)
    expect(sunState(7 * 60).dir[0]).toBeGreaterThan(0) // 아침엔 동쪽
    expect(sunState(17 * 60).dir[0]).toBeLessThan(0) // 저녁엔 서쪽
  })

  it('색온도: mired와 K 둘 다 받는다', () => {
    expect(colorTempToKelvin(370)).toBeCloseTo(2702.7, 0)
    expect(colorTempToKelvin(4000)).toBe(4000)
    expect(colorTempToKelvin(undefined)).toBe(3000)
    expect(colorTempToKelvin(true)).toBe(3000)
    expect(kelvinToHex(2700)).toMatch(/^#ff[0-9a-f]{4}$/)
    expect(kelvinToHex(6500)).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('점광원 상한: 꺼진 것 제외, 가까운 것 우선', () => {
    const lamps = Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, pos: [i, 2, 0] as [number, number, number], level: i === 3 ? 0 : 1 }))
    const picked = pickRealLights(lamps, [0, 2, 0], 5)
    expect(picked.size).toBe(5)
    expect(picked.has('l3')).toBe(false)
    expect([...picked].sort()).toEqual(['l0', 'l1', 'l2', 'l4', 'l5'])
  })
})

describe('걷기 충돌', () => {
  const rooms = [rect('a', 0, 0, 400, 300), rect('b', 400, 0, 700, 300)]
  const door: Opening = { id: 'd', kind: 'door', roomId: 'a', edgeIndex: 1, offset: 150, width: 90, height: 210, sill: 0 }

  it('벽은 막고 문은 통과한다', () => {
    const segs = blockingSegments(buildWalls(rooms, [door]))
    // 문 높이(y=150)로 벽을 건너면 통과
    expect(moveWithCollision({ x: 360, y: 150 }, { x: 440, y: 150 }, segs)).toEqual({ x: 440, y: 150 })
    // 문 없는 곳(y=50)은 막힌다
    const stopped = moveWithCollision({ x: 360, y: 50 }, { x: 440, y: 50 }, segs)
    expect(stopped.x).toBeLessThan(400 - 6 - 22 + 0.01)
    expect(stopped.x).toBeGreaterThanOrEqual(360)
  })

  it('벽을 비스듬히 밀면 벽을 따라 미끄러진다', () => {
    const segs = blockingSegments(buildWalls(rooms))
    const p = moveWithCollision({ x: 370, y: 100 }, { x: 390, y: 120 }, segs)
    expect(p).toEqual({ x: 370, y: 120 })
  })
})
