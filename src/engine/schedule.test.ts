import { describe, expect, it } from 'vitest'
import type { Home, Product, Room, Spot } from '../types.ts'
import { createEmptyHome } from '../store.ts'
import { buildBom } from './bom.ts'
import { KR_HOLIDAYS, TRADE_ORDER, addDays, buildSchedule, foldIcsLine, isOffDay, scheduleSpan, taskDates, toIcs, weekday, workdays } from './schedule.ts'

function product(id: string, category: Product['category'], price: number, extra: Partial<Product> = {}): Product {
  return { id, name: id, category, price, dims: { w: 0, d: 0, h: 0 }, color: '#ccc', tags: [], source: 'user', ...extra }
}

function room(id: string, kind: Room['kind'], w: number, d: number, finishes: Room['finishes'] = {}): Room {
  return {
    id,
    name: id,
    kind,
    points: [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: d },
      { x: 0, y: d },
    ],
    ceilingHeight: 230,
    finishes,
  }
}

function spot(id: string, roomId: string, chosen: string, extra: Partial<Spot> = {}): Spot {
  return {
    id,
    roomId,
    name: id,
    category: 'decor',
    position: { x: 0, y: 0 },
    rotation: 0,
    elevation: 0,
    mount: 'floor',
    candidates: [chosen],
    chosenProductId: chosen,
    quantity: 1,
    anchors: [],
    status: 'decided',
    ...extra,
  }
}

function fullHome(): Home {
  const h = createEmptyHome('테스트')
  h.products = [
    product('floor', 'flooring', 50_000, { priceUnit: 'm2' }),
    product('paper', 'wallpaper', 20_000, { priceUnit: 'm2' }),
    product('ceil', 'ceiling', 30_000, { priceUnit: 'm2' }),
    product('paint', 'paint', 15_000, { priceUnit: 'm2' }),
    product('sofa', 'sofa', 1_000_000),
    product('toilet', 'toilet', 500_000),
    product('sink', 'kitchen-cabinet', 5_000_000),
    product('sw', 'switch', 30_000, {
      iot: { transports: ['zigbee'], matter: false, role: 'router', power: 'hardwired', needsNeutral: true, capabilities: ['onoff'], localControl: true },
    }),
    product('sensor', 'sensor', 20_000, {
      iot: { transports: ['zigbee'], matter: false, role: 'endpoint', power: 'battery', capabilities: ['motion'], localControl: true },
    }),
  ]
  h.rooms = [
    room('living', 'living', 600, 400, { floor: 'floor', walls: 'paper', ceiling: 'ceil' }),
    room('bed', 'bedroom', 400, 300, { floor: 'floor', walls: 'paint' }),
    room('bath', 'bathroom', 200, 200),
    room('kitchen', 'kitchen', 300, 300),
  ]
  h.spots = [
    spot('s1', 'living', 'sofa'),
    spot('s2', 'bath', 'toilet'),
    spot('s3', 'kitchen', 'sink'),
    spot('s4', 'living', 'sw', { quantity: 4 }),
    spot('s5', 'living', 'sensor'),
  ]
  return h
}

describe('buildSchedule', () => {
  it('한국 리모델링 순서를 지킨다', () => {
    const h = fullHome()
    h.products.push(product('light', 'lighting', 100_000))
    h.spots.push(spot('s6', 'living', 'light'))
    const tasks = buildSchedule(h)
    expect(tasks.map((t) => t.id)).toEqual([
      't_demolition',
      't_plumbing',
      't_electrical',
      't_carpentry',
      't_tile',
      't_paint',
      't_wallpaper',
      't_flooring',
      't_electrical_finish',
      't_kitchen',
      't_furniture',
      't_iot',
      't_cleaning',
    ])
    // 전기 마감 외에는 TRADE_ORDER 순서
    const order = tasks.filter((t) => t.id !== 't_electrical_finish').map((t) => TRADE_ORDER.indexOf(t.trade))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('의존 관계: 순환 없음, 앞 공정이 끝난 뒤 시작', () => {
    const tasks = buildSchedule(fullHome())
    const byId = new Map(tasks.map((t) => [t.id, t]))
    for (const t of tasks) {
      for (const d of t.dependsOn) {
        const dep = byId.get(d)!
        expect(dep).toBeDefined()
        expect(t.startDay).toBeGreaterThanOrEqual(dep.startDay + dep.days)
      }
      expect(t.days).toBeGreaterThanOrEqual(1)
    }
    // 위상 정렬로 순환 검사
    const seen = new Set<string>()
    const visiting = new Set<string>()
    const visit = (id: string) => {
      expect(visiting.has(id)).toBe(false)
      if (seen.has(id)) return
      visiting.add(id)
      for (const d of byId.get(id)!.dependsOn) visit(d)
      visiting.delete(id)
      seen.add(id)
    }
    tasks.forEach((t) => visit(t.id))
  })

  it('필요 없는 공정은 뺀다', () => {
    const h = fullHome()
    h.rooms = h.rooms.filter((r) => r.kind === 'living').map((r) => ({ ...r, finishes: {} }))
    h.spots = [spot('s1', 'living', 'sofa')]
    const trades = buildSchedule(h).map((t) => t.trade)
    expect(trades).toEqual(['furniture', 'cleaning'])
    expect(trades).not.toContain('tile')
  })

  it('IoT 결선이 있으면 전기 체크리스트에 중성선 항목', () => {
    const el = buildSchedule(fullHome()).find((t) => t.trade === 'electrical')!
    expect(el.checklist).toContain('스위치 박스 중성선 인입 확인')
    expect(el.name).toContain('IoT')
  })

  it('조명·스위치·콘센트 제품은 도배·바닥 뒤 전기 마감에, 결선 인건비는 목공 전 배선에', () => {
    const tasks = buildSchedule(fullHome())
    const rough = tasks.find((t) => t.id === 't_electrical')!
    const finish = tasks.find((t) => t.id === 't_electrical_finish')!
    const idx = (id: string) => tasks.findIndex((t) => t.id === id)
    expect(idx('t_electrical')).toBeLessThan(idx('t_carpentry'))
    expect(idx('t_electrical_finish')).toBeGreaterThan(idx('t_wallpaper'))
    expect(idx('t_electrical_finish')).toBeGreaterThan(idx('t_flooring'))
    expect(finish.spotIds).toEqual(['s4'])
    expect(finish.trade).toBe('electrical')
    expect(rough.spotIds).toEqual([])
  })

  it('전기 기간은 결선 기기를 두 번 세지 않는다', () => {
    const h = fullHome()
    // 중성선 스마트 스위치 12개 → 결선 12개 → 1 + 1 = 2일 (예전: 제품 12 + 인건비 12 = 24 → 3일)
    h.spots = h.spots.map((s) => (s.id === 's4' ? { ...s, quantity: 12 } : s))
    // 꽂아 쓰는 조명은 전기 배선 기간에 넣지 않는다
    h.products.push(product('lamp', 'lighting', 100_000))
    h.spots.push(spot('s6', 'living', 'lamp', { quantity: 10 }))
    const tasks = buildSchedule(h)
    expect(tasks.find((t) => t.id === 't_electrical')!.days).toBe(2)
    expect(tasks.find((t) => t.id === 't_electrical_finish')!.days).toBe(2) // 22개 / 20
  })

  it('목공 전 배관이 필요한 시스템 에어컨은 설비 공정에 들어간다', () => {
    const h = fullHome()
    h.products.push(product('sysac', 'climate', 1_500_000, { tags: ['시스템에어컨', '천장매립', '목공전'] }))
    h.spots.push(spot('s7', 'bed', 'sysac'))
    const tasks = buildSchedule(h)
    const plumbing = tasks.find((t) => t.trade === 'plumbing')!
    expect(plumbing.spotIds).toContain('s7')
    expect(tasks.indexOf(plumbing)).toBeLessThan(tasks.findIndex((t) => t.trade === 'carpentry'))
    expect(plumbing.checklist.some((c) => c.includes('에어컨'))).toBe(true)
    expect(tasks.find((t) => t.trade === 'iot')?.spotIds ?? []).not.toContain('s7')
  })

  it('공정 비용 합 = BOM 합', () => {
    const h = fullHome()
    const bom = buildBom(h)
    const tasks = buildSchedule(h, { bom })
    expect(tasks.reduce((s, t) => s + t.cost, 0)).toBe(bom.reduce((s, l) => s + l.total, 0))
  })

  it('빈 집은 빈 공정표', () => {
    expect(buildSchedule(createEmptyHome())).toEqual([])
    expect(scheduleSpan([])).toBe(0)
  })

  it('면적이 크면 기간이 늘어난다', () => {
    const small = buildSchedule(fullHome()).find((t) => t.trade === 'wallpaper')!.days
    const big = fullHome()
    big.rooms[0] = room('living', 'living', 2000, 1000, { floor: 'floor', walls: 'paper', ceiling: 'ceil' })
    expect(buildSchedule(big).find((t) => t.trade === 'wallpaper')!.days).toBeGreaterThan(small)
  })
})

describe('workdays', () => {
  it('일요일을 건너뛴다', () => {
    // 2027-03-06 토, 03-07 일, 03-08 월
    expect(workdays('2027-03-06', 2)).toEqual(['2027-03-06', '2027-03-08'])
  })

  it('공휴일·대체공휴일을 건너뛴다', () => {
    // 2026-09-24~26 추석, 27 일요일
    expect(workdays('2026-09-23', 2)).toEqual(['2026-09-23', '2026-09-28'])
    // 2027 설: 02-06~08 + 02-09 대체, 02-07 일요일
    expect(workdays('2027-02-05', 2)).toEqual(['2027-02-05', '2027-02-10'])
    expect(isOffDay('2026-03-02')).toBe(true)
  })

  it('제헌절·노동절 공휴일과 2027 대체공휴일', () => {
    expect(isOffDay('2026-07-17')).toBe(true)
    expect(isOffDay('2026-05-01')).toBe(true)
    // 2027-07-17 토 → 19 월 대체
    expect(isOffDay('2027-07-19')).toBe(true)
    // 17 토(제헌절)·18 일·19 대체공휴일을 건너뛴다
    expect(workdays('2027-07-16', 2)).toEqual(['2027-07-16', '2027-07-20'])
    // 2027-05-01 토 → 03 월 대체
    expect(isOffDay('2027-05-03')).toBe(true)
    // 대체공휴일은 모두 월~금이고, 원래 휴일이 토·일이거나 다른 공휴일과 겹친다
    for (const [d, name] of Object.entries(KR_HOLIDAYS)) {
      if (name.startsWith('대체공휴일')) expect([1, 2, 3, 4, 5]).toContain(weekday(d))
    }
  })

  it('시작일이 쉬는 날이면 다음 작업일부터', () => {
    expect(workdays('2027-03-01', 1)).toEqual(['2027-03-02'])
  })

  it('addDays는 월·연도 경계를 넘는다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('taskDates', () => {
    const tasks = buildSchedule(fullHome())
    const d = taskDates(tasks, '2027-03-02')
    expect(d[tasks[0].id].start).toBe('2027-03-02')
    for (const t of tasks) expect(isOffDay(d[t.id].start)).toBe(false)
  })
})

describe('ics', () => {
  it('종일 일정과 CRLF', () => {
    const tasks = buildSchedule(fullHome())
    const ics = toIcs(tasks, '2027-03-02', '우리집', new Date('2027-01-01T00:00:00Z'))
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('DTSTART;VALUE=DATE:20270302')
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBe(tasks.length)
  })

  it('긴 줄은 75바이트로 접는다', () => {
    const folded = foldIcsLine('SUMMARY:' + '가'.repeat(60))
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75)
  })
})
