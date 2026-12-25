import { afterAll, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { Home, Product, Spot } from '../../types.ts'
import { createEmptyHome, useStore } from '../../store.ts'
import Budget from '../../screens/Budget.tsx'
import Schedule from '../../screens/Schedule.tsx'
import Overview from '../../screens/Overview.tsx'

/** 화면이 데이터 있음/없음 두 경우 모두 렌더링 중 터지지 않는지 (서버 렌더로 빠르게 확인) */

const p = (id: string, category: Product['category'], price: number, extra: Partial<Product> = {}): Product => ({
  id,
  name: id,
  category,
  price,
  dims: { w: 0, d: 0, h: 0 },
  color: '#888',
  tags: [],
  source: 'user',
  ...extra,
})

const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
]

function sampleHome(): Home {
  const h = createEmptyHome('테스트 집')
  h.areaM2 = 59
  h.products = [
    p('floor', 'flooring', 60_000, { priceUnit: 'm2' }),
    p('paper', 'wallpaper', 18_000, { priceUnit: 'm2' }),
    p('sofa', 'sofa', 1_500_000),
    p('sofa2', 'sofa', 2_500_000),
    p('toilet', 'toilet', 400_000),
    p('sw', 'switch', 30_000, {
      iot: { transports: ['zigbee'], matter: false, role: 'router', power: 'hardwired', needsNeutral: true, capabilities: ['onoff'], localControl: true },
    }),
  ]
  h.rooms = [
    { id: 'living', name: '거실', kind: 'living', points: rect(0, 0, 500, 400), ceilingHeight: 230, finishes: { floor: 'floor', walls: 'paper' } },
    { id: 'bath', name: '욕실', kind: 'bathroom', points: rect(500, 0, 700, 200), ceilingHeight: 220, finishes: {} },
  ]
  const sp = (id: string, roomId: string, category: Spot['category'], extra: Partial<Spot>): Spot => ({
    id,
    roomId,
    name: id,
    category,
    position: { x: 0, y: 0 },
    rotation: 0,
    elevation: 0,
    mount: 'floor',
    candidates: [],
    quantity: 1,
    anchors: [],
    status: 'decided',
    ...extra,
  })
  h.spots = [
    sp('sofa', 'living', 'sofa', { candidates: ['sofa', 'sofa2'], status: 'deciding' }),
    sp('toilet', 'bath', 'toilet', { chosenProductId: 'toilet' }),
    sp('switch', 'living', 'switch', { chosenProductId: 'sw', quantity: 3 }),
  ]
  h.settings.startDate = '2027-02-03'
  return h
}

describe('견적·공정·한눈에 화면', () => {
  const original = useStore.getState().home
  // 서버 렌더에서 zustand는 getInitialState()를 읽으므로 그쪽 home도 바꿔 둔다
  const setHome = (home: Home) => {
    useStore.setState({ home, ready: true })
    ;(useStore.getInitialState() as { home: Home }).home = home
  }
  afterAll(() => setHome(original))

  it('데이터가 있을 때', () => {
    setHome(sampleHome())
    expect(renderToString(<Budget />)).toContain('확정 합계')
    expect(renderToString(<Schedule />)).toContain('점검 항목')
    expect(renderToString(<Overview />)).toContain('다음에 할 일')
  })

  it('빈 집일 때', () => {
    setHome(createEmptyHome())
    expect(renderToString(<Budget />)).toContain('아직 견적에 넣을 게 없어요')
    expect(renderToString(<Schedule />)).toContain('아직 짤 공정이 없어요')
    expect(renderToString(<Overview />)).toContain('아직 방이 없어요')
  })
})
