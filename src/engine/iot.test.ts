import { describe, expect, it } from 'vitest'
import type { Automation, Home } from '../types.ts'
import {
  checkNetwork,
  describeAutomation,
  devicesOf,
  entitiesOf,
  entityFor,
  formatValue,
  inTimeRange,
  josa,
  meshSummary,
  validateAutomation,
} from './iot.ts'
import { basicHome, home, product, room, spot } from './iotFixture.test-util.ts'

const ids = (h: Home) => checkNetwork(h).map((i) => i.id)

describe('devicesOf', () => {
  it('iot 스펙이 있는 고른 제품만 기기가 된다', () => {
    const h = basicHome()
    h.spots.push({ ...spot('s_none', 'r_living', '소파', 'missing', 0, 0, 'sofa'), chosenProductId: undefined })
    expect(devicesOf(h).map((d) => d.spot.id)).not.toContain('s_none')
    expect(devicesOf(h)).toHaveLength(7)
  })

  it('한글 이름이면 방 종류 + 카테고리로 엔터티 id를 만들고 겹치면 번호를 붙인다', () => {
    const h = basicHome()
    h.spots.push(spot('s_light2', 'r_living', '보조 조명', 'p_light', 0, 0, 'lighting'))
    const e = devicesOf(h).map((d) => d.entityId)
    expect(e).toContain('light.hallway_lighting')
    expect(e).toContain('light.living_lighting')
    expect(e).toContain('light.living_lighting_2')
    expect(new Set(e).size).toBe(e.length)
  })

  it('영문 이름은 그대로 slug로 쓴다', () => {
    const h = basicHome()
    h.spots[0].name = 'Hall Motion'
    expect(devicesOf(h)[0].entityId).toBe('binary_sensor.hall_motion')
    h.spots[0].name = 'Thread 센서'
    expect(devicesOf(h)[0].entityId).toBe('binary_sensor.hallway_sensor')
  })

  it('복합 센서는 기능별 엔터티로 나뉜다', () => {
    const d = devicesOf(basicHome()).find((x) => x.spot.id === 's_co2')!
    expect(entityFor(d, 'co2')).toBe('sensor.living_sensor_co2')
    expect(entitiesOf(d)).toHaveLength(3)
    const m = devicesOf(basicHome()).find((x) => x.spot.id === 's_motion')!
    expect(entityFor(m, 'motion')).toBe(m.entityId)
    expect(entityFor(m, 'illuminance')).toBe('sensor.hallway_sensor_illuminance')
  })
})

describe('checkNetwork', () => {
  it('기기가 없으면 빈 배열', () => {
    expect(checkNetwork(home({ rooms: [room('k', '주방', 'kitchen', 0, 0, 1, 1)] }))).toEqual([])
  })

  it('Thread 기기만 있고 보더 라우터가 없으면 error', () => {
    const h = home({
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [product('p', 'sensor', { capabilities: ['motion'], transports: ['thread', 'ble'] })],
      spots: [spot('s', 'r', '센서', 'p', 0, 0)],
    })
    const issue = checkNetwork(h).find((i) => i.id === 'no-thread-provider')
    expect(issue?.level).toBe('error')
    expect(issue?.spotIds).toEqual(['s'])
  })

  it('보더 라우터가 있으면 Thread 경고가 없다', () => {
    expect(ids(basicHome())).not.toContain('no-thread-provider')
    expect(ids(basicHome())).not.toContain('no-zigbee-provider')
  })

  it('Wi-Fi 대안이 있는 기기는 허브가 없어도 된다', () => {
    const h = home({
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [product('p', 'lighting', { capabilities: ['onoff'], transports: ['zigbee', 'wifi'] })],
      spots: [spot('s', 'r', '조명', 'p', 0, 0, 'lighting')],
    })
    expect(ids(h)).not.toContain('no-zigbee-provider')
  })

  it('Zigbee 코디네이터·Z-Wave 컨트롤러 누락', () => {
    const h = home({
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [
        product('z', 'sensor', { capabilities: ['contact'], transports: ['zigbee'] }),
        product('w', 'sensor', { capabilities: ['contact'], transports: ['zwave'] }),
      ],
      spots: [spot('s1', 'r', 'a', 'z', 0, 0), spot('s2', 'r', 'b', 'w', 0, 0)],
    })
    expect(ids(h)).toEqual(expect.arrayContaining(['no-zigbee-provider', 'no-zwave-provider']))
  })

  it('Matter 기기만 있고 컨트롤러가 없으면 error, 스피커가 있으면 해결', () => {
    const base = {
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [
        product('m', 'outlet', { capabilities: ['onoff'], transports: ['wifi'], matter: true, power: 'mains' }),
        product('sp', 'speaker', { capabilities: ['media'], transports: ['wifi'], matter: true, power: 'mains' }),
      ],
    }
    const without = home({ ...base, spots: [spot('s1', 'r', '플러그', 'm', 0, 0, 'outlet')] })
    expect(ids(without)).toContain('no-matter-controller')
    const withSpeaker = home({ ...base, spots: [spot('s1', 'r', '플러그', 'm', 0, 0, 'outlet'), spot('s2', 'r', '스피커', 'sp', 0, 0, 'speaker')] })
    expect(ids(withSpeaker)).not.toContain('no-matter-controller')
  })

  it('Matter 브리지·코디네이터는 컨트롤러로 치지 않는다', () => {
    const h = home({
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [
        product('m', 'outlet', { capabilities: ['onoff'], transports: ['wifi'], matter: true, power: 'mains' }),
        product('hue', 'hub', { capabilities: [], transports: ['ethernet', 'zigbee'], matter: true, role: 'bridge', provides: ['zigbee'], power: 'mains' }),
        product('coord', 'hub', { capabilities: [], transports: ['zigbee'], matter: true, role: 'coordinator', provides: ['zigbee'], power: 'usb' }),
        product('ctrl', 'hub', { capabilities: [], transports: ['ethernet', 'thread'], matter: true, role: 'controller', provides: ['thread'], power: 'mains' }),
      ],
      spots: [spot('s1', 'r', '플러그', 'm', 0, 0, 'outlet'), spot('s2', 'r', '브리지', 'hue', 0, 0, 'hub'), spot('s3', 'r', '동글', 'coord', 0, 0, 'hub')],
    })
    const issue = checkNetwork(h).find((i) => i.id === 'no-matter-controller')
    expect(issue?.spotIds).toEqual(['s1', 's2', 's3'])
    h.spots.push(spot('s4', 'r', '허브', 'ctrl', 0, 0, 'hub'))
    expect(ids(h)).not.toContain('no-matter-controller')
  })

  it('유선 PoE 스위치는 Wi-Fi AP가 아니다', () => {
    const h = home({
      rooms: [room('a', '거실', 'living', 0, 0, 500, 500)],
      products: [
        product('plug', 'outlet', { capabilities: ['onoff'], transports: ['wifi'], power: 'mains' }),
        product('poe', 'network', { capabilities: [], transports: ['ethernet'], power: 'mains', role: 'router', provides: ['ethernet'] }),
      ],
      spots: [spot('sw', 'a', 'PoE 스위치', 'poe', 100, 100, 'network'), spot('p', 'a', '플러그', 'plug', 120, 120, 'outlet')],
    })
    expect(ids(h)).toContain('wifi-no-ap')
    expect(ids(h)).not.toContain('wifi-coverage-a')
  })

  it('중성선 필요 스위치 → warn 문구', () => {
    const h = basicHome()
    h.products.push(product('sw', 'switch', { capabilities: ['onoff'], needsNeutral: true, power: 'hardwired' }))
    h.spots.push(spot('s_sw', 'r_hall', '복도 스위치', 'sw', 0, 0, 'switch'))
    const issue = checkNetwork(h).find((i) => i.id === 'neutral-wire')!
    expect(issue.level).toBe('warn')
    expect(issue.detail).toContain('구축 아파트 스위치 박스엔 중성선이 없는 경우가 많아요')
  })

  it('배터리 기기 수를 알려준다', () => {
    const issue = checkNetwork(basicHome()).find((i) => i.id === 'battery-maintenance')!
    expect(issue.level).toBe('info')
    expect(issue.title).toContain('2대') // 모션 센서 + 버튼
  })

  it('AP 하나에 Wi-Fi 기기 30대 초과 → warn', () => {
    const h = home({
      rooms: [room('r', '거실', 'living', 0, 0, 500, 500)],
      products: [
        product('plug', 'outlet', { capabilities: ['onoff'], transports: ['wifi'], power: 'mains' }),
        product('ap', 'network', { capabilities: [], transports: ['wifi', 'ethernet'], power: 'mains', role: 'router', provides: ['wifi'] }),
      ],
      spots: [spot('ap', 'r', 'AP', 'ap', 250, 250, 'network'), ...Array.from({ length: 31 }, (_, i) => spot(`p${i}`, 'r', `플러그${i}`, 'plug', 250, 250, 'outlet'))],
    })
    expect(ids(h)).toContain('wifi-load')
    h.spots.pop()
    expect(ids(h)).not.toContain('wifi-load')
  })

  it('AP에서 8m 넘게 떨어진 방은 커버리지 warn', () => {
    const h = home({
      rooms: [room('a', '거실', 'living', 0, 0, 500, 500), room('b', '안방', 'bedroom', 900, 0, 1400, 500)],
      products: [
        product('plug', 'outlet', { capabilities: ['onoff'], transports: ['wifi'], power: 'mains' }),
        product('ap', 'network', { capabilities: [], transports: ['wifi'], power: 'mains', role: 'router', provides: ['wifi'] }),
      ],
      spots: [spot('ap', 'a', 'AP', 'ap', 100, 100, 'network'), spot('near', 'a', '가까운 플러그', 'plug', 300, 300, 'outlet'), spot('far', 'b', '먼 플러그', 'plug', 1300, 400, 'outlet')],
    })
    const cov = checkNetwork(h).filter((i) => i.id.startsWith('wifi-coverage'))
    expect(cov).toHaveLength(1)
    expect(cov[0].spotIds).toEqual(['far'])
  })

  it('AP가 아예 없으면 info로 안내', () => {
    expect(ids(basicHome())).toContain('wifi-no-ap')
  })

  it('클라우드 전용 기기 목록', () => {
    const h = basicHome()
    h.products.find((p) => p.id === 'p_co2')!.iot!.localControl = false
    const issue = checkNetwork(h).find((i) => i.id === 'cloud-only')!
    expect(issue.spotIds).toEqual(['s_co2'])
  })

  it('IR 전용 기기는 IR 블래스터가 필요', () => {
    const h = basicHome()
    h.products.push(product('ac', 'climate', { capabilities: ['thermostat'], transports: ['ir'], power: 'mains' }))
    h.spots.push(spot('s_ac', 'r_living', '에어컨', 'ac', 0, 0, 'climate'))
    expect(ids(h)).toContain('no-ir-blaster')
    h.products.push(product('ir', 'hub', { capabilities: [], transports: ['wifi'], provides: ['ir'], power: 'usb', role: 'bridge' }))
    h.spots.push(spot('s_ir', 'r_living', 'IR 허브', 'ir', 0, 0, 'hub'))
    expect(ids(h)).not.toContain('no-ir-blaster')
  })

  it('주방 연기 감지기·물 쓰는 곳 누수 센서', () => {
    const h = basicHome()
    h.rooms.push(room('k', '주방', 'kitchen', 500, 0, 800, 300), room('b', '욕실', 'bathroom', 800, 0, 1000, 200))
    expect(checkNetwork(h).find((i) => i.id === 'kitchen-smoke')?.level).toBe('warn')
    expect(checkNetwork(h).find((i) => i.id === 'wet-room-leak')?.detail).toContain('주방, 욕실')
    h.products.push(product('smoke', 'sensor', { capabilities: ['smoke'] }), product('leak', 'sensor', { capabilities: ['leak'] }))
    h.spots.push(spot('s1', 'k', '연기', 'smoke', 600, 100), spot('s2', 'k', '누수', 'leak', 600, 200), spot('s3', 'b', '누수', 'leak', 900, 100))
    expect(ids(h)).not.toContain('kitchen-smoke')
    expect(ids(h)).not.toContain('wet-room-leak')
  })

  it('현관 도어록만 있고 열림 센서가 없으면 info', () => {
    const h = basicHome()
    h.rooms.push(room('e', '현관', 'entrance', 500, 0, 700, 200))
    h.products.push(product('lock', 'lock', { capabilities: ['lock'], transports: ['zigbee'] }))
    h.spots.push(spot('s_lock', 'e', '도어록', 'lock', 600, 0, 'lock'))
    expect(ids(h)).toContain('entrance-contact-e')
    h.products.push(product('ct', 'sensor', { capabilities: ['contact'] }))
    h.spots.push(spot('s_ct', 'e', '문 센서', 'ct', 600, 0))
    expect(ids(h)).not.toContain('entrance-contact-e')
  })

  it('심각도 순서로 정렬된다', () => {
    const h = basicHome()
    h.spots = h.spots.filter((s) => s.id !== 's_hub')
    const lv = checkNetwork(h).map((i) => i.level)
    expect(lv[0]).toBe('error')
    expect([...lv].sort((a, b) => ['error', 'warn', 'info'].indexOf(a) - ['error', 'warn', 'info'].indexOf(b))).toEqual(lv)
  })
})

describe('meshSummary', () => {
  it('상시 전원 기기는 라우터, 배터리는 말단', () => {
    const z = meshSummary(basicHome()).find((m) => m.transport === 'zigbee')!
    // 허브 1(제공), 조명 2(hardwired), 블라인드 1(mains) = 라우터 3, 모션·버튼 = 말단 2
    expect(z).toMatchObject({ providers: 1, routers: 3, endpoints: 2, total: 6 })
    expect(meshSummary(basicHome()).find((m) => m.transport === 'zwave')).toBeUndefined()
  })
})

describe('describeAutomation', () => {
  const h = basicHome()
  it('모션 + 시간대 조건 + 밝기', () => {
    const a: Automation = {
      id: 'a',
      name: '복도 야간등',
      enabled: true,
      trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
      conditions: [{ type: 'time-range', from: '18:00', to: '06:00' }],
      actions: [{ type: 'set', spotId: 's_light', capability: 'brightness', value: 30 }],
    }
    expect(describeAutomation(h, a)).toBe('복도 모션 센서가 감지하면(18:00~06:00) → 복도 조명 켜기 30%')
  })

  it('일몰·외출·지연·알림·장면', () => {
    const h2 = { ...h, scenes: [{ id: 'sc', name: '영화', states: [] }] }
    const a: Automation = {
      id: 'b',
      name: 'x',
      enabled: true,
      trigger: { type: 'sun', event: 'sunset', offsetMin: -30 },
      conditions: [{ type: 'presence', home: false }],
      actions: [
        { type: 'set', spotId: 's_blind', capability: 'cover', value: 0 },
        { type: 'delay', seconds: 300 },
        { type: 'notify', message: '블라인드를 닫았어요' },
        { type: 'scene', sceneId: 'sc' },
      ],
    }
    expect(describeAutomation(h2, a)).toBe("일몰 30분 전에(외출 중일 때) → 거실 블라인드 닫기, 5분 기다리기, 알림 \"블라인드를 닫았어요\", 장면 '영화'")
  })

  it('수치 트리거와 방 이름 보강', () => {
    const a: Automation = {
      id: 'c',
      name: 'x',
      enabled: true,
      trigger: { type: 'device', spotId: 's_co2', capability: 'co2', op: 'gt', value: 1000 },
      conditions: [],
      actions: [{ type: 'notify', message: '환기하세요' }],
    }
    expect(describeAutomation(h, a)).toBe('거실 공기 센서 CO₂ 1,000ppm 넘으면 → 알림 "환기하세요"')
    expect(describeAutomation(h, { ...a, trigger: { type: 'time', at: '07:00' }, actions: [] })).toBe('매일 07:00에 → 동작 없음')
  })
})

describe('validateAutomation', () => {
  const h = basicHome()
  const ok: Automation = {
    id: 'a',
    name: '복도',
    enabled: true,
    trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
    conditions: [],
    actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }],
  }
  it('정상이면 빈 배열', () => expect(validateAutomation(h, ok)).toEqual([]))
  it('없는 기능·빈 이름·잘못된 시각·빈 동작', () => {
    const errs = validateAutomation(h, {
      ...ok,
      name: ' ',
      trigger: { type: 'device', spotId: 's_light', capability: 'motion', op: 'eq', value: true },
      conditions: [{ type: 'time-range', from: '25:00', to: '06:00' }],
      actions: [],
    })
    expect(errs).toHaveLength(4)
  })
})

describe('helpers', () => {
  it('josa', () => {
    expect(josa('센서', '이', '가')).toBe('가')
    expect(josa('조명', '이', '가')).toBe('이')
    expect(josa('1', '이', '가')).toBe('이')
  })
  it('inTimeRange는 자정을 넘는 범위를 지원', () => {
    expect(inTimeRange(23 * 60, '18:00', '06:00')).toBe(true)
    expect(inTimeRange(3 * 60, '18:00', '06:00')).toBe(true)
    expect(inTimeRange(12 * 60, '18:00', '06:00')).toBe(false)
    expect(inTimeRange(6 * 60, '18:00', '06:00')).toBe(false)
    expect(inTimeRange(9 * 60, '08:00', '10:00')).toBe(true)
  })
  it('formatValue', () => {
    expect(formatValue('onoff', true)).toBe('켜짐')
    expect(formatValue('lock', false)).toBe('열림')
    expect(formatValue('co2', 1200)).toBe('1,200ppm')
    expect(formatValue('brightness', undefined)).toBe('—')
  })
})
