import { describe, expect, it } from 'vitest'
import type { Home, SimWorld } from './types.ts'
import { createEmptyHome } from './store.ts'
import { createDemoHome } from './data/demo.ts'
import { buildBom, bomTotals, toCsv } from './engine/bom.ts'
import { buildSchedule, taskDates, toIcs } from './engine/schedule.ts'
import { checkNetwork, devicesOf, meshSummary, validateAutomation } from './engine/iot.ts'
import { exportHomeAssistant } from './engine/homeassistant.ts'
import { initialWorld, step, syncWorld } from './engine/simulator.ts'

// 모든 순수 엔진을 데모 집과 빈 집에 한 번씩 돌려, 모듈 사이 계약이 맞는지 본다
const homes: [string, () => Home][] = [
  ['데모 집', createDemoHome],
  ['빈 집', createEmptyHome],
]

describe.each(homes)('엔진 통합 스모크: %s', (_name, make) => {
  it('BOM·공정표', () => {
    const home = make()
    const bom = buildBom(home)
    const totals = bomTotals(bom, home)
    expect(Number.isFinite(totals.total)).toBe(true)
    expect(toCsv(bom, home).startsWith('﻿')).toBe(true)
    const tasks = buildSchedule(home)
    const dates = taskDates(tasks, '2027-03-02')
    expect(Object.keys(dates)).toHaveLength(tasks.length)
    expect(toIcs(tasks, '2027-03-02', home.name, new Date(0))).toContain('BEGIN:VCALENDAR')
    if (home.spots.length) {
      expect(bom.length).toBeGreaterThan(0)
      expect(tasks.length).toBeGreaterThan(0)
    }
  })

  it('IoT 점검·HA 내보내기', () => {
    const home = make()
    const devices = devicesOf(home)
    expect(Array.isArray(checkNetwork(home, devices))).toBe(true)
    meshSummary(home, devices)
    for (const a of home.automations) validateAutomation(home, a)
    const ha = exportHomeAssistant(home, new Date(0))
    expect(typeof ha.automationsYaml).toBe('string')
    if (home.automations.length) expect(ha.automationsYaml.length).toBeGreaterThan(0)
    if (home.spots.length) expect(devices.length).toBeGreaterThan(0)
    // 데모는 오류 수준 문제가 없어야 한다
    if (home.spots.length) expect(checkNetwork(home, devices).filter((i) => i.level === 'error')).toEqual([])
  })

  it('시뮬레이터 24시간', () => {
    const home = make()
    const opts = { lat: home.settings.lat, lng: home.settings.lng, dateISO: '2026-12-21' }
    let world: SimWorld = syncWorld(home, initialWorld(home, 0))
    let logs = 0
    for (let i = 0; i < 24 * 4; i++) {
      const r = step(home, world, { type: 'tick', minutes: 15 }, opts)
      world = r.world
      logs += r.log.length
    }
    for (const s of home.scenes) world = step(home, world, { type: 'scene', sceneId: s.id }, opts).world
    for (const a of home.automations) world = step(home, world, { type: 'manual', automationId: a.id }, opts).world
    world = step(home, world, { type: 'presence', home: false }, opts).world
    expect(world.minute % (24 * 60)).toBe(0)
    if (home.automations.length) expect(logs).toBeGreaterThan(0)
  })
})
