import { describe, expect, it } from 'vitest'
import type { Automation, Home } from '../types.ts'
import { exportHomeAssistant, toYaml, yamlString, type Yaml } from './homeassistant.ts'
import { basicHome, product, spot } from './iotFixture.test-util.ts'

/**
 * 출력기가 쓰는 부분 집합만 읽는 최소 YAML 리더 (블록 맵·시퀀스, 큰따옴표 문자열, 스칼라).
 * 들여쓰기가 어긋나거나 모르는 문법이면 예외를 던진다 → 구조 검사로 쓴다.
 */
function parseYaml(text: string): Yaml {
  const rows = text
    .split('\n')
    .filter((l) => l.trim() && !l.trimStart().startsWith('#'))
    .map((l) => {
      if (l.includes('\t')) throw new Error('탭 문자')
      const indent = l.length - l.trimStart().length
      if (indent % 2) throw new Error(`홀수 들여쓰기: ${l}`)
      return { indent, text: l.trim() }
    })
  let i = 0

  function scalar(s: string): Yaml {
    if (s.startsWith('"')) return JSON.parse(s)
    if (s === 'null') return null
    if (s === 'true' || s === 'false') return s === 'true'
    if (s === '[]') return []
    if (s === '{}') return {}
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
    if (/^(on|off|yes|no)$/i.test(s) || /[:#]\s|^[{[&*!|>'%@`]/.test(s)) throw new Error(`따옴표가 필요한 값: ${s}`)
    return s
  }

  function splitKey(s: string): [string, string] | null {
    if (s.startsWith('"')) {
      let j = 1
      while (j < s.length && s[j] !== '"') j += s[j] === '\\' ? 2 : 1
      const key = JSON.parse(s.slice(0, j + 1))
      const rest = s.slice(j + 1)
      if (!rest.startsWith(':')) return null
      return [key, rest.slice(1).trim()]
    }
    const m = /^([A-Za-z_][A-Za-z0-9_./-]*):(?:\s+(.*))?$/.exec(s)
    return m ? [m[1], m[2] ?? ''] : null
  }

  function block(indent: number): Yaml {
    const first = rows[i]
    if (first.indent !== indent) throw new Error(`들여쓰기 ${first.indent} ≠ ${indent}: ${first.text}`)
    if (first.text === '-' || first.text.startsWith('- ')) {
      const out: Yaml[] = []
      while (i < rows.length && rows[i].indent === indent && (rows[i].text === '-' || rows[i].text.startsWith('- '))) {
        const content = rows[i].text === '-' ? '' : rows[i].text.slice(2)
        if (!content) {
          i++
          out.push(block(indent + 2))
        } else if (splitKey(content)) {
          rows[i] = { indent: indent + 2, text: content }
          out.push(block(indent + 2))
        } else {
          i++
          out.push(scalar(content))
        }
      }
      return out
    }
    const out: { [k: string]: Yaml } = {}
    while (i < rows.length && rows[i].indent === indent) {
      const kv = splitKey(rows[i].text)
      if (!kv) throw new Error(`맵 줄이 아님: ${rows[i].text}`)
      i++
      const [k, v] = kv
      if (k in out) throw new Error(`중복 키: ${k}`)
      out[k] = v ? scalar(v) : block(indent + 2)
    }
    if (i < rows.length && rows[i].indent > indent) throw new Error(`예상치 못한 들여쓰기: ${rows[i].text}`)
    return out
  }

  if (!rows.length) return null
  if (rows.length === 1 && !splitKey(rows[0].text) && !rows[0].text.startsWith('- ')) return scalar(rows[0].text)
  const v = block(0)
  if (i < rows.length) throw new Error(`남은 줄: ${rows[i].text}`)
  return v
}

describe('toYaml', () => {
  it('왕복 변환이 같다 (한글·콜론·예약어·빈 컬렉션)', () => {
    const v: Yaml = {
      alias: '복도: 야간 조명',
      to: 'on',
      plain: 'light.turn_on',
      num: 30,
      neg: -1.5,
      flag: false,
      none: null,
      emptyList: [],
      emptyMap: {},
      '한글 키': '값 # 주석 아님',
      list: [{ trigger: 'state', entity_id: 'binary_sensor.x', to: 'off' }, 'scalar', [1, 2], { nested: { deep: ['a', "b'c", '"q"'] } }],
    }
    expect(parseYaml(toYaml(v))).toEqual(v)
  })

  it('따옴표 규칙', () => {
    expect(yamlString('light.turn_on')).toBe('light.turn_on')
    expect(yamlString('on')).toBe('"on"')
    expect(yamlString('No')).toBe('"No"')
    expect(yamlString('07:00:00')).toBe('"07:00:00"')
    expect(yamlString('거실')).toBe('"거실"')
    expect(yamlString('123')).toBe('"123"')
  })
})

function fullHome(): Home {
  const autos: Automation[] = [
    {
      id: 'a_hall',
      name: '복도 야간등',
      enabled: true,
      trigger: { type: 'device', spotId: 's_motion', capability: 'motion', op: 'eq', value: true },
      conditions: [{ type: 'time-range', from: '18:00', to: '06:00' }, { type: 'presence', home: true }],
      actions: [{ type: 'set', spotId: 's_light', capability: 'brightness', value: 30 }, { type: 'delay', seconds: 120 }, { type: 'set', spotId: 's_light', capability: 'onoff', value: false }],
    },
    {
      id: 'a_sunset',
      name: '해 지면 블라인드',
      enabled: false,
      trigger: { type: 'sun', event: 'sunset', offsetMin: -30 },
      conditions: [{ type: 'device', spotId: 's_co2', capability: 'co2', op: 'lt', value: 1000 }],
      actions: [{ type: 'set', spotId: 's_blind', capability: 'cover', value: 0 }, { type: 'scene', sceneId: 'sc_movie' }],
    },
    {
      id: 'a_co2',
      name: 'CO₂ 알림: 환기',
      enabled: true,
      trigger: { type: 'device', spotId: 's_co2', capability: 'co2', op: 'gt', value: 1000 },
      conditions: [{ type: 'device', spotId: 's_living', capability: 'onoff', op: 'neq', value: true }],
      actions: [{ type: 'notify', message: '환기하세요: CO₂ 높음' }],
    },
    { id: 'a_morning', name: '아침', enabled: true, trigger: { type: 'time', at: '07:00' }, conditions: [], actions: [{ type: 'set', spotId: 's_living', capability: 'colorTemp', value: 5000 }] },
    { id: 'a_away', name: '외출', enabled: true, trigger: { type: 'presence', home: false }, conditions: [], actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: false }] },
    { id: 'a_manual', name: '수동', enabled: true, trigger: { type: 'manual' }, conditions: [], actions: [{ type: 'set', spotId: 's_motion', capability: 'motion', value: true }] },
    { id: 'a_btn', name: '버튼', enabled: true, trigger: { type: 'device', spotId: 's_btn', capability: 'button', op: 'changed' }, conditions: [], actions: [{ type: 'set', spotId: 's_living', capability: 'onoff', value: true }] },
  ]
  return basicHome({
    automations: autos,
    scenes: [
      {
        id: 'sc_movie',
        name: '영화 보기',
        states: [
          { spotId: 's_living', capability: 'brightness', value: 20 },
          { spotId: 's_living', capability: 'colorTemp', value: 2700 },
          { spotId: 's_blind', capability: 'cover', value: 0 },
        ],
      },
      { id: 'sc_empty', name: '빈 장면', states: [] },
    ],
  })
}

describe('exportHomeAssistant', () => {
  const out = exportHomeAssistant(fullHome(), new Date(2026, 11, 19, 9, 5))
  const autos = parseYaml(out.automationsYaml) as Record<string, Yaml>[]

  it('automations.yaml 구조: 모든 자동화에 id/alias/triggers/actions', () => {
    expect(Array.isArray(autos)).toBe(true)
    expect(autos).toHaveLength(7)
    for (const a of autos) {
      expect(typeof a.id).toBe('string')
      expect(typeof a.alias).toBe('string')
      expect(Array.isArray(a.triggers) && a.triggers.length).toBeTruthy()
      expect(Array.isArray(a.actions) && a.actions.length).toBeTruthy()
      expect(Array.isArray(a.conditions)).toBe(true)
    }
  })

  it('트리거·조건·동작 매핑', () => {
    const [hall, sunset, co2, morning, away, manual, btn] = autos
    expect(hall.triggers).toEqual([{ trigger: 'state', entity_id: 'binary_sensor.hallway_sensor', to: 'on' }])
    expect(hall.conditions).toEqual([
      { condition: 'time', after: '18:00:00', before: '06:00:00' },
      { condition: 'state', entity_id: 'person.owner', state: 'home' },
    ])
    expect(hall.actions).toEqual([
      { action: 'light.turn_on', target: { entity_id: 'light.hallway_lighting' }, data: { brightness_pct: 30 } },
      { delay: '00:02:00' },
      { action: 'light.turn_off', target: { entity_id: 'light.hallway_lighting' } },
    ])
    expect(hall.mode).toBe('restart')
    expect(hall.description).toContain('복도 모션 센서가 감지하면')

    expect(sunset.triggers).toEqual([{ trigger: 'sun', event: 'sunset', offset: '-00:30:00' }])
    expect(sunset.initial_state).toBe(false)
    expect((sunset.actions as Yaml[])[0]).toEqual({ action: 'cover.set_cover_position', target: { entity_id: 'cover.living_blind' }, data: { position: 0 } })
    expect((sunset.actions as Record<string, Yaml>[])[1].action).toBe('scene.apply')
    expect((sunset.conditions as Yaml[])[0]).toEqual({ condition: 'numeric_state', entity_id: 'sensor.living_sensor_co2', below: 1000 })

    expect(co2.triggers).toEqual([{ trigger: 'numeric_state', entity_id: 'sensor.living_sensor_co2', above: 1000 }])
    expect(co2.conditions).toEqual([{ condition: 'not', conditions: [{ condition: 'state', entity_id: 'light.living_lighting', state: 'on' }] }])
    expect(co2.actions).toEqual([{ action: 'notify.notify', data: { title: '집사', message: '환기하세요: CO₂ 높음' } }])

    expect(morning.triggers).toEqual([{ trigger: 'time', at: '07:00:00' }])
    expect((morning.actions as Record<string, Yaml>[])[0].data).toEqual({ color_temp_kelvin: 5000 })
    expect(away.triggers).toEqual([{ trigger: 'state', entity_id: 'person.owner', to: 'not_home' }])
    expect(manual.triggers).toEqual([{ trigger: 'event', event_type: 'jibsa_run_a_manual' }])
    expect((manual.actions as Record<string, Yaml>[])[0].action).toBe('logbook.log')
    expect(btn.triggers).toEqual([{ trigger: 'state', entity_id: 'event.living_switch', to: null }])
  })

  it('자리표시자 주석과 원문 요약 주석', () => {
    expect(out.automationsYaml).toMatch(/^# .*person\.owner/m)
    expect(out.automationsYaml).toContain('# 복도 모션 센서가 감지하면')
    expect(out.automationsYaml).not.toMatch(/\t/)
  })

  it('scenes.yaml', () => {
    const scenes = parseYaml(out.scenesYaml) as Record<string, Yaml>[]
    expect(scenes).toHaveLength(2)
    expect(scenes[0]).toEqual({
      id: 'jibsa_scene_sc_movie',
      name: '영화 보기',
      entities: {
        'light.living_lighting': { state: 'on', brightness: 51, color_temp_kelvin: 2700 },
        'cover.living_blind': { state: 'closed', current_position: 0 },
      },
    })
    expect(scenes[1].entities).toEqual({})
  })

  it('기기 표 마크다운', () => {
    const lines = out.devicesMarkdown.split('\n').filter((l) => l.startsWith('| '))
    // 머리글 + 구분선 + 기기 7대
    expect(lines).toHaveLength(9)
    const cols = lines[0].split(' | ').length
    for (const l of lines) expect(l.replace(/\\\|/g, '').split(' | ').length).toBe(cols)
    expect(out.devicesMarkdown).toContain('`sensor.living_sensor_co2`')
    expect(out.devicesMarkdown).toContain('Zigbee2MQTT')
  })

  it('빈 집도 유효한 YAML', () => {
    const empty = exportHomeAssistant(basicHome({ spots: [], automations: [], scenes: [] }))
    expect(parseYaml(empty.automationsYaml)).toEqual([])
    expect(parseYaml(empty.scenesYaml)).toEqual([])
    expect(empty.devicesMarkdown).toContain('기기 0대')
  })
})

describe('도메인별 상태 매핑', () => {
  function domainHome(): Home {
    const h = basicHome()
    h.products.push(
      product('p_ac', 'climate', { capabilities: ['onoff', 'thermostat', 'temperature', 'fan'], haDomain: 'climate', transports: ['wifi'], power: 'mains' }, '스탠드 에어컨'),
      product('p_boiler', 'climate', { capabilities: ['onoff', 'thermostat', 'temperature'], haDomain: 'climate', transports: ['wifi'], power: 'hardwired' }, '각방 보일러 온도조절기'),
      product('p_vac', 'robot', { capabilities: ['vacuum'], haDomain: 'vacuum', transports: ['wifi'], power: 'mains' }),
      product('p_spk', 'speaker', { capabilities: ['media'], haDomain: 'media_player', transports: ['wifi'], power: 'mains' }),
    )
    h.spots.push(
      spot('s_ac', 'r_living', '거실 에어컨', 'p_ac', 0, 0, 'climate'),
      spot('s_boiler', 'r_hall', '복도 난방', 'p_boiler', 0, 0, 'climate'),
      spot('s_vac', 'r_living', '로봇청소기', 'p_vac', 0, 0, 'robot'),
      spot('s_spk', 'r_living', '스피커', 'p_spk', 0, 0, 'speaker'),
    )
    return h
  }
  const auto = (id: string, trigger: Automation['trigger'], conditions: Automation['conditions'] = []): Automation => ({
    id,
    name: id,
    enabled: true,
    trigger,
    conditions,
    actions: [{ type: 'notify', message: 'x' }],
  })

  it('vacuum·climate·media_player 트리거와 조건은 실제 HA 상태를 쓴다', () => {
    const h = domainHome()
    h.automations = [
      auto('vac_on', { type: 'device', spotId: 's_vac', capability: 'vacuum', op: 'eq', value: true }, [
        { type: 'device', spotId: 's_vac', capability: 'vacuum', op: 'eq', value: false },
      ]),
      auto('ac_on', { type: 'device', spotId: 's_ac', capability: 'onoff', op: 'eq', value: true }, [
        { type: 'device', spotId: 's_ac', capability: 'onoff', op: 'eq', value: true },
      ]),
      auto('ac_off', { type: 'device', spotId: 's_ac', capability: 'onoff', op: 'eq', value: false }, [
        { type: 'device', spotId: 's_ac', capability: 'onoff', op: 'neq', value: true },
      ]),
      auto('spk', { type: 'device', spotId: 's_spk', capability: 'media', op: 'eq', value: true }, [
        { type: 'device', spotId: 's_spk', capability: 'media', op: 'eq', value: false },
      ]),
    ]
    const [vac, acOn, acOff, spk] = parseYaml(exportHomeAssistant(h).automationsYaml) as Record<string, Yaml>[]
    expect(vac.triggers).toEqual([{ trigger: 'state', entity_id: 'vacuum.living_robot', to: 'cleaning' }])
    expect(vac.conditions).toEqual([{ condition: 'not', conditions: [{ condition: 'state', entity_id: 'vacuum.living_robot', state: 'cleaning' }] }])
    expect(acOn.triggers).toEqual([{ trigger: 'state', entity_id: 'climate.living_climate', from: 'off', not_to: ['unavailable', 'unknown'] }])
    expect(acOn.conditions).toEqual([{ condition: 'not', conditions: [{ condition: 'state', entity_id: 'climate.living_climate', state: 'off' }] }])
    expect(acOff.triggers).toEqual([{ trigger: 'state', entity_id: 'climate.living_climate', to: 'off' }])
    expect(acOff.conditions).toEqual([{ condition: 'state', entity_id: 'climate.living_climate', state: 'off' }])
    expect(spk.triggers).toEqual([{ trigger: 'state', entity_id: 'media_player.living_speaker', to: 'playing' }])
    expect(spk.conditions).toEqual([{ condition: 'not', conditions: [{ condition: 'state', entity_id: 'media_player.living_speaker', state: 'playing' }] }])
  })

  it('climate 장면은 기기에 맞는 HVAC 모드를 쓰고 on/heat를 지어내지 않는다', () => {
    const h = domainHome()
    h.scenes = [
      { id: 'cool', name: '냉방', states: [{ spotId: 's_ac', capability: 'thermostat', value: 24 }] },
      { id: 'acon', name: '에어컨 켜기', states: [{ spotId: 's_ac', capability: 'onoff', value: true }] },
      { id: 'warm', name: '난방', states: [{ spotId: 's_boiler', capability: 'thermostat', value: 22 }, { spotId: 's_boiler', capability: 'onoff', value: true }] },
      { id: 'off', name: '끄기', states: [{ spotId: 's_ac', capability: 'thermostat', value: 26 }, { spotId: 's_ac', capability: 'onoff', value: false }] },
    ]
    const scenes = parseYaml(exportHomeAssistant(h).scenesYaml) as Record<string, Yaml>[]
    expect(scenes.map((s) => s.entities)).toEqual([
      { 'climate.living_climate': { state: 'cool', temperature: 24 } },
      { 'climate.living_climate': { state: 'cool' } },
      { 'climate.hallway_climate': { state: 'heat', temperature: 22 } },
      { 'climate.living_climate': { state: 'off', temperature: 26 } },
    ])
  })
})

describe('줄바꿈 문자 주입', () => {
  it('자동화 요약 주석에 CR·NEL·LS·PS가 들어가도 주석 밖으로 새지 않는다', () => {
    const h = basicHome()
    const evil = 'hi\r- id: evil\u2028- id: evil2\u0085- id: evil3\u2029  alias: x'
    h.automations = [{ id: 'a', name: '알림', enabled: true, trigger: { type: 'manual' }, conditions: [], actions: [{ type: 'notify', message: evil }] }]
    const yaml = exportHomeAssistant(h).automationsYaml
    // YAML 줄바꿈으로 쪼갰을 때 '- id: evil'로 시작하는 줄이 없어야 한다
    const rows = yaml.split(/\r\n|[\r\n\u0085\u2028\u2029]/)
    expect(rows.some((r) => /^\s*- id: evil/.test(r))).toBe(false)
    expect(yaml).not.toMatch(/[\r\u0085\u2028\u2029]/)
    const autos = parseYaml(yaml) as Record<string, Yaml>[]
    expect(autos).toHaveLength(1)
    expect((autos[0].actions as Record<string, Record<string, Yaml>>[])[0].data.message).toBe(evil)
  })

  it('yamlString은 NEL·LS·PS를 이스케이프한다', () => {
    expect(yamlString('a\u2028b')).toBe('"a\\u2028b"')
    expect(JSON.parse(yamlString('a\u0085b\u2029c'))).toBe('a\u0085b\u2029c')
  })

  it('기기 표 마크다운 칸에 CR·LS가 있어도 한 줄', () => {
    const h = basicHome()
    h.spots[0].name = '복도\r센서\u2028이름'
    const md = exportHomeAssistant(h).devicesMarkdown
    expect(md).not.toMatch(/[\r\u0085\u2028\u2029]/)
  })
})
