import { describe, expect, it } from 'vitest'
import type { Automation, Home, SimWorld } from '../types.ts'
import { daylightLux, initialWorld, MAX_DEPTH, step, syncWorld, type SimEvent } from './simulator.ts'
import { sunTimes } from './sun.ts'
import { basicHome } from './iotFixture.test-util.ts'

const OPTS = { lat: 37.5665, lng: 126.978, dateISO: '2026-06-21' }

function auto(partial: Partial<Automation> & Pick<Automation, 'trigger' | 'actions'>): Automation {
  return { id: partial.id ?? 'a', name: partial.name ?? '자동화', enabled: true, conditions: [], ...partial }
}

function run(home: Home, world: SimWorld, ...events: SimEvent[]) {
  let w = world
  const log = []
  for (const e of events) {
    const r = step(home, w, e, OPTS)
    w = r.world
    log.push(...r.log)
  }
  return { world: w, log }
}

const motionOn: SimEvent = { type: 'set', spotId: 's_motion', capability: 'motion', value: true }
const lightOn = (w: SimWorld, id = 's_light') => w.devices[id]?.onoff

describe('initialWorld', () => {
  it('기능별 기본값', () => {
    const w = initialWorld(basicHome(), 12 * 60)
    expect(w.devices.s_light).toMatchObject({ onoff: false, brightness: 100, colorTemp: 3000 })
    expect(w.devices.s_motion).toMatchObject({ motion: false })
    expect(w.devices.s_co2).toMatchObject({ co2: 600, temperature: 22, humidity: 45 })
    expect(w.devices.s_blind).toMatchObject({ cover: 0 })
    expect(w.devices.s_motion.illuminance).toBeGreaterThan(100)
    expect(initialWorld(basicHome(), 23 * 60).devices.s_motion.illuminance).toBeLessThan(20)
    expect(w.home).toBe(true)
  })

  it('기기가 없는 집도 깨지지 않는다', () => {
    const h = basicHome({ spots: [], automations: [] })
    const w = initialWorld(h, 0)
    expect(w.devices).toEqual({})
    expect(() => step(h, w, { type: 'tick', minutes: 1440 }, OPTS)).not.toThrow()
  })

  it('daylightLux는 낮에 밝고 밤에 어둡다', () => {
    expect(daylightLux(12 * 60 + 30)).toBeGreaterThan(daylightLux(8 * 60))
    expect(daylightLux(2 * 60)).toBe(5)
  })

  it('syncWorld는 새 기기를 채우고 기존 상태는 유지', () => {
    const h = basicHome()
    const w = initialWorld(h, 600)
    w.devices.s_light.onoff = true
    delete w.devices.s_blind
    w.devices.ghost = { onoff: true }
    const s = syncWorld(h, w)
    expect(s.devices.s_light.onoff).toBe(true)
    expect(s.devices.s_blind).toEqual({ cover: 0 })
    expect(s.devices.ghost).toBeUndefined()
  })
})

describe('step', () => {
  it('입력 world를 바꾸지 않는다 (순수)', () => {
    const h = basicHome()
    const w = initialWorld(h, 600)
    const snap = structuredClone(w)
    step(h, w, motionOn, OPTS)
    step(h, w, { type: 'tick', minutes: 30 }, OPTS)
    expect(w).toEqual(snap)
  })

  it('기기 트리거 eq: 모션 감지 → 조명 켜기', () => {
    const h = basicHome({
      automations: [auto({ trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true }, actions: [{ type: 'set', spotId: 's_light', capability: 'brightness', value: 30 }] })],
    })
    const r = run(h, initialWorld(h, 20 * 60), motionOn)
    expect(r.world.devices.s_light).toMatchObject({ brightness: 30, onoff: true })
    expect(r.log.some((l) => l.kind === 'trigger' && l.automationId === 'a')).toBe(true)
  })

  it('같은 값을 다시 넣으면 트리거하지 않는다 (상태 변화 기준)', () => {
    const h = basicHome({
      automations: [auto({ trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true }, actions: [{ type: 'notify', message: '움직임' }] })],
    })
    const r = run(h, initialWorld(h, 0), motionOn, motionOn)
    expect(r.log.filter((l) => l.kind === 'notify')).toHaveLength(1)
  })

  it("기기 트리거 'changed'와 gt/lt 경계 통과", () => {
    const h = basicHome({
      automations: [
        auto({ id: 'ch', trigger: { type: 'device', spotId: 's_blind', capability: 'cover', op: 'changed' }, actions: [{ type: 'notify', message: 'changed' }] }),
        auto({ id: 'gt', trigger: { type: 'device', spotId: 's_co2', capability: 'co2', op: 'gt', value: 1000 }, actions: [{ type: 'notify', message: 'gt' }] }),
      ],
    })
    const setCo2 = (v: number): SimEvent => ({ type: 'set', spotId: 's_co2', capability: 'co2', value: v })
    const r = run(h, initialWorld(h, 0), { type: 'set', spotId: 's_blind', capability: 'cover', value: 50 }, setCo2(900), setCo2(1100), setCo2(1200), setCo2(800), setCo2(1300))
    const msgs = r.log.filter((l) => l.kind === 'notify').map((l) => l.text)
    expect(msgs.filter((m) => m.includes('changed'))).toHaveLength(1)
    // 1100에서 한 번, 800으로 내려갔다가 1300에서 한 번
    expect(msgs.filter((m) => m.includes('gt'))).toHaveLength(2)
  })

  it('버튼은 같은 값이어도 매번 이벤트로 발동', () => {
    const h = basicHome({
      automations: [auto({ trigger: { type: 'device', spotId: 's_btn', capability: 'button', op: 'changed' }, actions: [{ type: 'notify', message: '눌림' }] })],
    })
    const press: SimEvent = { type: 'set', spotId: 's_btn', capability: 'button', value: 'single' }
    expect(run(h, initialWorld(h, 0), press, press).log.filter((l) => l.kind === 'notify')).toHaveLength(2)
  })

  it('시간 트리거는 tick이 HH:MM을 지날 때 한 번', () => {
    const h = basicHome({ automations: [auto({ trigger: { type: 'time', at: '07:00' }, actions: [{ type: 'set', spotId: 's_blind', capability: 'cover', value: 100 }] })] })
    const r = run(h, initialWorld(h, 6 * 60 + 50), { type: 'tick', minutes: 5 })
    expect(r.world.devices.s_blind.cover).toBe(0)
    const r2 = run(h, r.world, { type: 'tick', minutes: 10 })
    expect(r2.world.devices.s_blind.cover).toBe(100)
    expect(r2.world.minute).toBe(7 * 60 + 5)
    expect(r2.log.filter((l) => l.kind === 'trigger')).toHaveLength(1)
  })

  it('자정을 넘는 tick: 00:00 트리거와 시각 wrap', () => {
    const h = basicHome({ automations: [auto({ trigger: { type: 'time', at: '00:00' }, actions: [{ type: 'notify', message: '자정' }] })] })
    const r = run(h, initialWorld(h, 23 * 60 + 50), { type: 'tick', minutes: 20 })
    expect(r.world.minute).toBe(10)
    expect(r.log.filter((l) => l.kind === 'notify')).toHaveLength(1)
  })

  it('해 트리거: 일몰 30분 전', () => {
    const h = basicHome({ automations: [auto({ trigger: { type: 'sun', event: 'sunset', offsetMin: -30 }, actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: true }] })] })
    const target = Math.round(sunTimes(OPTS.lat, OPTS.lng, OPTS.dateISO).sunsetMin) - 30
    const before = run(h, initialWorld(h, target - 10), { type: 'tick', minutes: 9 })
    expect(lightOn(before.world, 's_living')).toBe(false)
    const after = run(h, before.world, { type: 'tick', minutes: 2 })
    expect(lightOn(after.world, 's_living')).toBe(true)
  })

  it('재실 트리거: 외출할 때만, 같은 상태 반복은 무시', () => {
    const h = basicHome({
      automations: [auto({ trigger: { type: 'presence', home: false }, actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: false }, { type: 'notify', message: '외출' }] })],
    })
    const w = initialWorld(h, 600)
    w.devices.s_living.onoff = true
    const r = run(h, w, { type: 'presence', home: false }, { type: 'presence', home: false }, { type: 'presence', home: true })
    expect(r.world.home).toBe(true)
    expect(lightOn(r.world, 's_living')).toBe(false)
    expect(r.log.filter((l) => l.kind === 'notify')).toHaveLength(1)
  })

  it('조건: 시간대(자정 넘김)·재실·기기 상태', () => {
    const h = basicHome({
      automations: [
        auto({
          trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
          conditions: [
            { type: 'time-range', from: '18:00', to: '06:00' },
            { type: 'presence', home: true },
            { type: 'device', spotId: 's_motion', capability: 'illuminance', op: 'lt', value: 50 },
          ],
          actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }],
        }),
      ],
    })
    // 새벽 2시, 집, 어두움 → 켜짐
    expect(lightOn(run(h, initialWorld(h, 120), motionOn).world)).toBe(true)
    // 낮 12시 → 시간대 밖
    const noon = run(h, initialWorld(h, 720), motionOn)
    expect(lightOn(noon.world)).toBe(false)
    expect(noon.log.some((l) => l.kind === 'skip' && l.text.includes('조건'))).toBe(true)
    // 외출 중 → 불충족
    const away = initialWorld(h, 120)
    away.home = false
    expect(lightOn(run(h, away, motionOn).world)).toBe(false)
    // 밝음 → 불충족
    const bright = initialWorld(h, 120)
    bright.devices.s_motion.illuminance = 300
    expect(lightOn(run(h, bright, motionOn).world)).toBe(false)
  })

  it('연쇄: 조명이 켜지면 다른 자동화가 이어서 실행', () => {
    const h = basicHome({
      automations: [
        auto({ id: 'a1', trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true }, actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }] }),
        auto({ id: 'a2', trigger: { type: 'device', spotId: 's_light', capability: 'onoff', op: 'eq', value: true }, actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: true }] }),
      ],
    })
    const r = run(h, initialWorld(h, 0), motionOn)
    expect(lightOn(r.world, 's_living')).toBe(true)
    expect(r.log.filter((l) => l.kind === 'trigger').map((l) => l.automationId)).toEqual(['a1', 'a2'])
  })

  it(`루프 방지: ${MAX_DEPTH}단계를 넘으면 skip`, () => {
    const h = basicHome({
      automations: [
        auto({ id: 'on', trigger: { type: 'device', spotId: 's_light', capability: 'onoff', op: 'eq', value: true }, actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: true }, { type: 'set', spotId: 's_light', capability: 'onoff', value: false }] }),
        auto({ id: 'off', trigger: { type: 'device', spotId: 's_light', capability: 'onoff', op: 'eq', value: false }, actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: false }, { type: 'set', spotId: 's_light', capability: 'onoff', value: true }] }),
      ],
    })
    const r = step(h, initialWorld(h, 0), { type: 'set', spotId: 's_light', capability: 'onoff', value: true }, OPTS)
    expect(r.log.filter((l) => l.kind === 'trigger')).toHaveLength(MAX_DEPTH)
    expect(r.log.some((l) => l.kind === 'skip' && l.text.includes('루프'))).toBe(true)
  })

  it('지연: delay 뒤 동작은 시간이 흐른 뒤 실행', () => {
    const h = basicHome({
      automations: [
        auto({
          trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
          actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }, { type: 'delay', seconds: 300 }, { type: 'set', spotId: 's_light', capability: 'onoff', value: false }],
        }),
      ],
    })
    const r = run(h, initialWorld(h, 0), motionOn)
    expect(lightOn(r.world)).toBe(true)
    expect(r.world.pending?.some((p) => p.kind === 'delay')).toBe(true)
    const r4 = run(h, r.world, { type: 'tick', minutes: 4 })
    expect(lightOn(r4.world)).toBe(true)
    const r5 = run(h, r4.world, { type: 'tick', minutes: 1 })
    expect(lightOn(r5.world)).toBe(false)
    expect(r5.world.pending?.some((p) => p.kind === 'delay')).toBe(false)
  })

  it('지연 중 다시 트리거되면 이전 실행을 취소한다 (HA mode: restart와 같음)', () => {
    const h = basicHome({
      automations: [
        auto({
          id: 'a_hall',
          trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
          actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }, { type: 'delay', seconds: 90 }, { type: 'set', spotId: 's_light', capability: 'onoff', value: false }],
        }),
      ],
    })
    const motionOff: SimEvent = { type: 'set', spotId: 's_motion', capability: 'motion', value: false }
    // 23:00 감지 → 23:01 해제 후 다시 감지
    const r1 = run(h, initialWorld(h, 23 * 60), motionOn, { type: 'tick', minutes: 1 }, motionOff, motionOn)
    expect(r1.world.pending?.filter((p) => p.kind === 'delay')).toHaveLength(1)
    expect(r1.log.some((l) => l.text.includes('이전 실행을 취소'))).toBe(true)
    // 23:02: 첫 실행이 살아 있었다면 여기서 꺼졌을 것
    const r2 = run(h, r1.world, { type: 'tick', minutes: 1 })
    expect(lightOn(r2.world)).toBe(true)
    // 두 번째 실행의 90초가 지나면 꺼진다
    const r3 = run(h, r2.world, { type: 'tick', minutes: 1 })
    expect(lightOn(r3.world)).toBe(false)
  })

  it('조건에 막힌 재트리거는 기다리던 실행을 취소하지 않는다', () => {
    const h = basicHome({
      automations: [
        auto({
          trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
          conditions: [{ type: 'presence', home: true }],
          actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: true }, { type: 'delay', seconds: 120 }, { type: 'set', spotId: 's_light', capability: 'onoff', value: false }],
        }),
      ],
    })
    const r = run(h, initialWorld(h, 0), motionOn, { type: 'set', spotId: 's_motion', capability: 'motion', value: false }, { type: 'presence', home: false }, motionOn)
    expect(r.world.pending?.filter((p) => p.kind === 'delay')).toHaveLength(1)
  })

  it('모션 센서는 2분 뒤 자동 해제되고, 해제가 트리거가 된다', () => {
    const h = basicHome({
      automations: [auto({ trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: false }, actions: [{ type: 'set', spotId: 's_light', capability: 'onoff', value: false }] })],
    })
    const w = initialWorld(h, 0)
    w.devices.s_light.onoff = true
    const r = run(h, w, motionOn, { type: 'tick', minutes: 1 })
    expect(r.world.devices.s_motion.motion).toBe(true)
    // 다시 감지하면 타이머가 새로 시작
    const r2 = run(h, r.world, motionOn, { type: 'set', spotId: 's_motion', capability: 'motion', value: true }, { type: 'tick', minutes: 1 })
    expect(r2.world.devices.s_motion.motion).toBe(true)
    const r3 = run(h, r2.world, { type: 'tick', minutes: 1 })
    expect(r3.world.devices.s_motion.motion).toBe(false)
    expect(lightOn(r3.world)).toBe(false)
  })

  it('장면 이벤트와 장면 동작', () => {
    const h = basicHome({
      scenes: [{ id: 'movie', name: '영화', states: [{ spotId: 's_living', capability: 'brightness', value: 20 }, { spotId: 's_blind', capability: 'cover', value: 0 }] }],
      automations: [auto({ trigger: { type: 'time', at: '21:00' }, actions: [{ type: 'scene', sceneId: 'movie' }] })],
    })
    const r = run(h, initialWorld(h, 600), { type: 'scene', sceneId: 'movie' })
    expect(r.world.devices.s_living).toMatchObject({ brightness: 20, onoff: true })
    const r2 = run(h, initialWorld(h, 20 * 60 + 59), { type: 'tick', minutes: 1 })
    expect(r2.world.devices.s_living.brightness).toBe(20)
  })

  it('수동 실행은 조건을 건너뛰고, 비활성 자동화는 트리거되지 않는다', () => {
    const h = basicHome({
      automations: [
        auto({ id: 'm', trigger: { type: 'manual' }, conditions: [{ type: 'presence', home: false }], actions: [{ type: 'notify', message: '수동' }] }),
        auto({ id: 'off', enabled: false, trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true }, actions: [{ type: 'notify', message: '꺼짐' }] }),
      ],
    })
    const r = run(h, initialWorld(h, 0), { type: 'manual', automationId: 'm' }, motionOn, { type: 'manual', automationId: 'nope' })
    const notes = r.log.filter((l) => l.kind === 'notify').map((l) => l.text)
    expect(notes).toEqual(['📱 수동'])
    expect(r.log.at(-1)?.kind).toBe('skip')
  })

  it('결정적: 같은 입력이면 같은 결과', () => {
    const h = basicHome({ automations: [auto({ trigger: { type: 'time', at: '07:00' }, actions: [{ type: 'notify', message: 'x' }] })] })
    const a = run(h, initialWorld(h, 0), { type: 'tick', minutes: 1440 })
    const b = run(h, initialWorld(h, 0), { type: 'tick', minutes: 1440 })
    expect(a).toEqual(b)
    expect(a.world.minute).toBe(0)
  })
})

describe('syncWorld 참조 유지', () => {
  it('바뀐 게 없으면 같은 객체', () => {
    const h = basicHome()
    const w = initialWorld(h, 0)
    expect(syncWorld(h, w)).toBe(w)
    h.spots.pop()
    expect(syncWorld(h, w)).not.toBe(w)
  })
})
