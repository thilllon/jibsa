import { describe, expect, it } from 'vitest'
import type { Opening, Room, Spot } from '../../types.ts'
import {
  angleFromHandle,
  clampOpeningOffset,
  constrainAngle,
  constrainToRooms,
  fitCamera,
  footprintCorners,
  footprintSize,
  formatLength,
  hitTest,
  homeBounds,
  inwardNormal,
  lerpCamera,
  nearestEdge,
  openingGeometry,
  planToScreen,
  pointInFootprint,
  projectOnSegment,
  rectFromCorners,
  roomAt,
  rotateHandlePos,
  screenToPlan,
  signedArea,
  snapPoint,
  snapToFeatures,
  spotShape,
  toClockwise,
  wallSegments,
  zoomAt,
  type HitScene,
} from './geometry.ts'

const rect = (id: string, x0: number, y0: number, x1: number, y1: number): Room => ({
  id,
  name: id,
  kind: 'other',
  points: rectFromCorners({ x: x0, y: y0 }, { x: x1, y: y1 }),
  ceilingHeight: 230,
  finishes: {},
})

const spot = (over: Partial<Spot> = {}): Spot => ({
  id: 's1',
  roomId: 'a',
  name: '소파',
  category: 'sofa',
  position: { x: 100, y: 100 },
  rotation: 0,
  elevation: 0,
  mount: 'floor',
  candidates: [],
  quantity: 1,
  anchors: [],
  status: 'idea',
  ...over,
})

const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('카메라', () => {
  it('화면↔도면 변환은 서로 역함수', () => {
    const cam = { x: 37, y: -12, k: 0.75 }
    const p = { x: 123.4, y: 567.8 }
    close(screenToPlan(cam, planToScreen(cam, p)), p)
  })

  it('zoomAt은 기준점을 고정한다', () => {
    const cam = { x: 10, y: 20, k: 0.5 }
    const anchor = { x: 300, y: 200 }
    const before = screenToPlan(cam, anchor)
    const next = zoomAt(cam, anchor, 1.7)
    expect(next.k).toBeCloseTo(0.85)
    close(screenToPlan(next, anchor), before)
  })

  it('zoomAt은 배율 한계를 지킨다', () => {
    expect(zoomAt({ x: 0, y: 0, k: 7 }, { x: 0, y: 0 }, 10).k).toBe(8)
    expect(zoomAt({ x: 0, y: 0, k: 0.1 }, { x: 0, y: 0 }, 0.01).k).toBe(0.08)
  })

  it('fitCamera는 영역 중심을 화면 중심에 둔다', () => {
    const cam = fitCamera({ minX: 0, minY: 0, maxX: 1200, maxY: 880 }, 1000, 800, 50)
    expect(cam.k).toBeCloseTo(Math.min(900 / 1200, 700 / 880))
    close(planToScreen(cam, { x: 600, y: 440 }), { x: 500, y: 400 })
  })

  it('lerpCamera 양 끝', () => {
    const a = { x: 0, y: 0, k: 0.5 }
    const b = { x: 100, y: 50, k: 2 }
    expect(lerpCamera(a, b, 0)).toEqual(a)
    const end = lerpCamera(a, b, 1)
    expect(end.k).toBeCloseTo(2)
    expect(end.x).toBe(100)
  })
})

describe('스냅', () => {
  const rooms = [rect('a', 0, 0, 300, 200)]

  it('격자 5cm', () => {
    expect(snapPoint({ x: 12.4, y: 17.6 }, 5)).toEqual({ x: 10, y: 20 })
  })

  it('가까운 꼭짓점이 먼저', () => {
    const r = snapToFeatures({ x: 296, y: 4 }, rooms, 10, 5)
    expect(r.kind).toBe('vertex')
    expect(r.point).toEqual({ x: 300, y: 0 })
  })

  it('꼭짓점이 멀면 변 위로', () => {
    const r = snapToFeatures({ x: 151, y: 6 }, rooms, 10, 5)
    expect(r.kind).toBe('edge')
    expect(r.point).toEqual({ x: 151, y: 0 })
  })

  it('아무것도 없으면 격자', () => {
    const r = snapToFeatures({ x: 151, y: 101 }, rooms, 10, 5)
    expect(r).toEqual({ point: { x: 150, y: 100 }, kind: 'grid' })
  })

  it('끌고 있는 꼭짓점 자신과 이웃 변은 제외', () => {
    const r = snapToFeatures({ x: 302, y: 3 }, rooms, 10, 5, { exclude: { roomId: 'a', index: 1 } })
    expect(r.kind).toBe('grid')
  })

  it('Shift 각도 제한', () => {
    close(constrainAngle({ x: 0, y: 0 }, { x: 100, y: 8 }), { x: 100, y: 0 })
    const d = constrainAngle({ x: 0, y: 0 }, { x: 100, y: 90 })
    expect(d.x).toBeCloseTo(d.y, 0)
  })
})

describe('변 투영', () => {
  it('선분 밖 점은 끝점으로', () => {
    const r = projectOnSegment({ x: -50, y: 10 }, { x: 0, y: 0 }, { x: 100, y: 0 })
    expect(r.t).toBe(0)
    expect(r.point).toEqual({ x: 0, y: 0 })
    expect(r.distance).toBeCloseTo(Math.hypot(50, 10))
  })

  it('가까운 변과 offset', () => {
    const rooms = [rect('a', 0, 0, 300, 200)]
    const hit = nearestEdge({ x: 120, y: 195 }, rooms, 30)!
    expect(hit.roomId).toBe('a')
    expect(hit.edgeIndex).toBe(2) // (300,200) → (0,200)
    expect(hit.offset).toBeCloseTo(180)
    expect(hit.length).toBe(300)
    expect(nearestEdge({ x: 150, y: 100 }, rooms, 30)).toBeUndefined()
  })

  it('공용 벽에서는 점이 들어 있는 방을 고른다', () => {
    const rooms = [rect('a', 0, 0, 300, 200), rect('b', 300, 0, 500, 200)]
    expect(nearestEdge({ x: 302, y: 100 }, rooms, 30)!.roomId).toBe('b')
    expect(nearestEdge({ x: 298, y: 100 }, rooms, 30)!.roomId).toBe('a')
  })

  it('개구부 offset을 변 안으로', () => {
    expect(clampOpeningOffset(10, 90, 300)).toBe(50)
    expect(clampOpeningOffset(290, 90, 300)).toBe(250)
    expect(clampOpeningOffset(150, 90, 300)).toBe(150)
    expect(clampOpeningOffset(10, 90, 60)).toBe(30)
  })
})

describe('다각형', () => {
  it('시계 방향 판정과 뒤집기', () => {
    const cw = rectFromCorners({ x: 0, y: 0 }, { x: 10, y: 10 })
    expect(signedArea(cw)).toBeGreaterThan(0)
    const ccw = [...cw].reverse()
    expect(signedArea(ccw)).toBeLessThan(0)
    expect(signedArea(toClockwise(ccw))).toBeGreaterThan(0)
  })

  it('안쪽 법선', () => {
    const pts = rectFromCorners({ x: 0, y: 0 }, { x: 100, y: 100 })
    close(inwardNormal(pts, 0), { x: 0, y: 1 })
    close(inwardNormal(pts, 1), { x: -1, y: 0 })
    // 반시계로 그려도 안쪽은 안쪽
    close(inwardNormal([...pts].reverse(), 0), { x: 0, y: -1 })
  })

  it('roomAt은 작은 방을 우선', () => {
    const rooms = [rect('big', 0, 0, 1000, 1000), rect('small', 100, 100, 200, 200)]
    expect(roomAt({ x: 150, y: 150 }, rooms)?.id).toBe('small')
    expect(roomAt({ x: 500, y: 500 }, rooms)?.id).toBe('big')
    expect(roomAt({ x: 2000, y: 0 }, rooms)).toBeUndefined()
  })

  it('homeBounds', () => {
    expect(homeBounds([])).toBeUndefined()
    expect(homeBounds([rect('a', 0, 0, 300, 200)])).toEqual({ minX: 0, minY: 0, maxX: 300, maxY: 200 })
  })
})

describe('벽', () => {
  it('외벽과 공용 내벽을 나눈다', () => {
    const segs = wallSegments([rect('a', 0, 0, 300, 200), rect('b', 300, 0, 500, 200)])
    const interior = segs.filter((s) => !s.exterior)
    expect(interior).toHaveLength(1)
    expect(Math.min(interior[0].a.x, interior[0].b.x)).toBe(300)
    // 외벽 길이 합 = 바깥 둘레
    const extLen = segs.filter((s) => s.exterior).reduce((sum, s) => sum + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0)
    expect(extLen).toBeCloseTo(2 * 500 + 2 * 200)
  })

  it('부분적으로 겹치는 벽은 쪼갠다', () => {
    // a의 아래 변(0~300) 중 100~200만 b와 맞닿음
    const segs = wallSegments([rect('a', 0, 0, 300, 200), rect('b', 100, 200, 200, 300)])
    const onBottom = segs.filter((s) => s.a.y === 200 && s.b.y === 200)
    expect(onBottom.filter((s) => s.exterior)).toHaveLength(2)
    expect(onBottom.filter((s) => !s.exterior)).toHaveLength(1)
  })
})

describe('자리 풋프린트', () => {
  it('회전 0°의 꼭짓점', () => {
    expect(footprintCorners({ x: 100, y: 100 }, 40, 20, 0)).toEqual([
      { x: 80, y: 90 },
      { x: 120, y: 90 },
      { x: 120, y: 110 },
      { x: 80, y: 110 },
    ])
  })

  it('90° 회전하면 가로·세로가 바뀐다', () => {
    const c = footprintCorners({ x: 0, y: 0 }, 40, 20, 90)
    const xs = c.map((p) => p.x)
    const ys = c.map((p) => p.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(20)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(40)
  })

  it('회전된 사각형 안팎 판정', () => {
    expect(pointInFootprint({ x: 0, y: 18 }, { x: 0, y: 0 }, 40, 20, 90)).toBe(true)
    expect(pointInFootprint({ x: 18, y: 0 }, { x: 0, y: 0 }, 40, 20, 90)).toBe(false)
  })

  it('제품 치수가 없으면 기본 크기', () => {
    expect(footprintSize(spot())).toEqual({ w: 220, d: 95 })
    expect(
      footprintSize(spot(), { id: 'p', name: 'x', category: 'sofa', price: 0, dims: { w: 180, d: 80, h: 70 }, color: '#000', tags: [], source: 'seed' }),
    ).toEqual({ w: 180, d: 80 })
    expect(spotShape(spot({ category: 'lighting' }))).toBe('marker')
    expect(spotShape(spot())).toBe('rect')
  })

  it('회전 핸들 각도', () => {
    const c = { x: 0, y: 0 }
    expect(angleFromHandle(c, { x: 0, y: -10 })).toBe(0)
    expect(angleFromHandle(c, { x: 10, y: 0 })).toBe(90)
    expect(angleFromHandle(c, { x: -10, y: 0 })).toBe(270)
    close(rotateHandlePos(c, 20, 90, 10), { x: 20, y: 0 })
  })
})

describe('자리 끌어 놓기', () => {
  const rooms = [rect('a', 0, 0, 300, 200), rect('b', 300, 0, 500, 200)]

  it('다른 방에 놓으면 방이 바뀐다', () => {
    expect(constrainToRooms({ x: 400, y: 100 }, rooms, 'a')).toEqual({ roomId: 'b', point: { x: 400, y: 100 } })
  })

  it('밖에 놓으면 지금 방 안쪽으로 당긴다', () => {
    const r = constrainToRooms({ x: 150, y: -40 }, rooms, 'a')
    expect(r.roomId).toBe('a')
    expect(r.point.x).toBeCloseTo(150, 0)
    expect(r.point.y).toBeGreaterThan(0)
    expect(r.point.y).toBeLessThan(2)
  })
})

describe('히트 테스트', () => {
  const rooms = [rect('a', 0, 0, 300, 200)]
  const openings: Opening[] = [{ id: 'o1', kind: 'door', roomId: 'a', edgeIndex: 0, offset: 150, width: 90, height: 210, sill: 0 }]
  const base: HitScene = {
    rooms,
    openings,
    spots: [{ spot: spot(), shape: 'rect', w: 100, d: 50 }],
    tol: 6,
    markerRadius: 10,
    rotateHandleGap: 20,
  }

  it('우선순위', () => {
    expect(hitTest({ x: 100, y: 100 }, base)).toEqual({ type: 'spot', spotId: 's1' })
    expect(hitTest({ x: 150, y: 2 }, base)).toEqual({ type: 'opening', openingId: 'o1' })
    expect(hitTest({ x: 250, y: 150 }, base)).toEqual({ type: 'room', roomId: 'a' })
    expect(hitTest({ x: 999, y: 999 }, base)).toBeUndefined()
  })

  it('선택된 방의 꼭짓점과 자리의 회전 핸들', () => {
    expect(hitTest({ x: 298, y: 198 }, { ...base, selectedRoomId: 'a' })).toEqual({ type: 'vertex', roomId: 'a', index: 2 })
    // 자리 앞면(y=75)에서 20cm 위 = y 55
    expect(hitTest({ x: 100, y: 55 }, { ...base, selectedSpotId: 's1' })).toEqual({ type: 'rotate', spotId: 's1' })
  })

  it('마커 자리는 원으로 판정', () => {
    const scene = { ...base, spots: [{ spot: spot({ category: 'sensor', position: { x: 50, y: 50 } }), shape: 'marker' as const, w: 0, d: 0 }] }
    expect(hitTest({ x: 58, y: 50 }, scene)).toEqual({ type: 'spot', spotId: 's1' })
    expect(hitTest({ x: 70, y: 50 }, scene)?.type).toBe('room')
  })

  it('개구부 기하', () => {
    const g = openingGeometry(openings[0], rooms[0])!
    expect(g.a).toEqual({ x: 105, y: 0 })
    expect(g.b).toEqual({ x: 195, y: 0 })
    close(g.normal, { x: 0, y: 1 })
    expect(openingGeometry({ ...openings[0], edgeIndex: 9 }, rooms[0])).toBeUndefined()
  })
})

describe('formatLength', () => {
  it('m와 cm', () => {
    expect(formatLength(85)).toBe('85cm')
    expect(formatLength(320)).toBe('3.2m')
    expect(formatLength(300)).toBe('3m')
    expect(formatLength(1234)).toBe('12.34m')
  })
})
