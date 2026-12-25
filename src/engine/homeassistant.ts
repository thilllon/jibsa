import type { Action, Automation, Capability, Condition, Home, Id, Scene, StateValue, Transport, Trigger } from '../types.ts'
import { describeAutomation, devicesOf, entitiesOf, entityFor, type DeviceInfo } from './iot.ts'
import { CAPABILITY_LABEL, TRANSPORT_LABEL } from '../lib/labels.ts'
import { minuteToHHMM, slugify } from '../lib/util.ts'

/**
 * Home Assistant 내보내기 (2024.10+ 문법: triggers/conditions/actions, trigger:/action: 키).
 * 의존성 없이 쓰려고 작은 YAML 출력기를 직접 둔다.
 */

// ───── YAML 출력기 ─────

export type Yaml = string | number | boolean | null | Yaml[] | { [k: string]: Yaml }

const RESERVED = /^(true|false|yes|no|on|off|y|n|null|~)$/i
const PLAIN = /^[A-Za-z_][A-Za-z0-9_./-]*$/

/** 문자열 스칼라. 한글·콜론·예약어("on"/"off")는 큰따옴표로 감싼다 (JSON 문자열 = 유효한 YAML 큰따옴표 문자열) */
export function yamlString(s: string): string {
  if (PLAIN.test(s) && !RESERVED.test(s)) return s
  // JSON은 NEL·LS·PS를 그대로 두지만 YAML은 줄바꿈으로 읽으므로 이스케이프한다
  return JSON.stringify(s).replace(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

/** YAML이 줄바꿈으로 보는 문자 (CR·LF·NEL·LS·PS) */
const YAML_BREAKS = /[\r\n\u0085\u2028\u2029]+/g

/** `# …` 주석 한 줄에 넣을 텍스트. 줄바꿈 문자가 남으면 주석이 끝나고 뒤 내용이 YAML로 읽힌다 */
export function yamlComment(s: string): string {
  return s.replace(YAML_BREAKS, ' ')
}

function scalar(v: Exclude<Yaml, Yaml[] | { [k: string]: Yaml }>): string {
  if (v === null) return 'null'
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '0'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return yamlString(v)
}

function isMap(v: Yaml): v is { [k: string]: Yaml } {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function lines(v: Yaml, indent: number): string[] {
  const pad = ' '.repeat(indent)
  if (Array.isArray(v)) {
    if (!v.length) return [`${pad}[]`]
    const out: string[] = []
    for (const item of v) {
      if (isMap(item) && Object.keys(item).length) {
        const inner = lines(item, indent + 2)
        out.push(`${pad}- ${inner[0].slice(indent + 2)}`, ...inner.slice(1))
      } else if (Array.isArray(item) && item.length) {
        out.push(`${pad}-`, ...lines(item, indent + 2))
      } else {
        out.push(`${pad}- ${inlineEmpty(item)}`)
      }
    }
    return out
  }
  if (isMap(v)) {
    const keys = Object.keys(v)
    if (!keys.length) return [`${pad}{}`]
    const out: string[] = []
    for (const k of keys) {
      const val = v[k]
      const key = yamlString(k)
      if ((Array.isArray(val) && val.length) || (isMap(val) && Object.keys(val).length)) {
        out.push(`${pad}${key}:`, ...lines(val, indent + 2))
      } else {
        out.push(`${pad}${key}: ${inlineEmpty(val)}`)
      }
    }
    return out
  }
  return [`${pad}${scalar(v)}`]
}

function inlineEmpty(v: Yaml): string {
  if (Array.isArray(v)) return '[]'
  if (isMap(v)) return '{}'
  return scalar(v)
}

export function toYaml(v: Yaml): string {
  return lines(v, 0).join('\n') + '\n'
}

// ───── 매핑 ─────

/** person.owner는 자리표시자 — 실제 사람 엔터티로 바꿔야 한다 */
export const PERSON_PLACEHOLDER = 'person.owner'

const ONOFF_CAPS = new Set<Capability>(['onoff', 'fan', 'media', 'motion', 'occupancy', 'contact', 'leak', 'smoke'])
/** 엔터티 상태가 아니라 속성(attribute)에 담기는 값 */
const ATTRIBUTE: Partial<Record<Capability, string>> = {
  brightness: 'brightness',
  colorTemp: 'color_temp_kelvin',
  cover: 'current_position',
  thermostat: 'temperature',
}

function duration(totalSec: number): string {
  const s = Math.max(0, Math.round(Math.abs(totalSec)))
  const hh = String(Math.floor(s / 3600)).padStart(2, '0')
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${totalSec < 0 ? '-' : ''}${hh}:${mm}:${ss}`
}

function attrValue(cap: Capability, v: StateValue | undefined): number {
  // HA 조명 brightness 속성은 0~255
  return cap === 'brightness' ? Math.round(Number(v) * 2.55) : Number(v)
}

function stateText(cap: Capability, v: StateValue | undefined): string {
  if (cap === 'lock') return v ? 'locked' : 'unlocked'
  if (ONOFF_CAPS.has(cap)) return v ? 'on' : 'off'
  return String(v ?? '')
}

/**
 * 참/거짓 기능이 HA 상태 문자열로 어떻게 보이는가. 없는 쪽(undefined)은 "그 밖의 아무 상태".
 * climate는 켜지면 cool/heat 같은 HVAC 모드, vacuum은 cleaning, media_player 재생은 playing이 된다.
 */
interface BoolStates {
  on?: string
  off?: string
}

function boolStates(domain: string, cap: Capability): BoolStates | undefined {
  if (cap === 'lock') return { on: 'locked', off: 'unlocked' }
  if (cap === 'vacuum') return { on: 'cleaning' }
  if (domain === 'climate' && (cap === 'onoff' || cap === 'fan')) return { off: 'off' }
  if (domain === 'media_player') return cap === 'media' ? { on: 'playing' } : cap === 'onoff' ? { off: 'off' } : undefined
  if (ONOFF_CAPS.has(cap)) return { on: 'on', off: 'off' }
  return undefined
}

/** HA가 기기를 아직 모를 때 상태. "꺼짐에서 벗어남" 트리거가 이 값으로 바뀔 때 울리지 않게 한다 */
const NOT_READY = ['unavailable', 'unknown']

/** climate 엔터티를 켤 때 쓸 HVAC 모드. 제품 이름·태그로 냉방/난방을 고른다 */
function hvacMode(d: DeviceInfo | undefined): string {
  const text = d ? `${d.product.name} ${d.product.tags.join(' ')}` : ''
  if (/에어컨|냉방|cool/i.test(text)) return 'cool'
  if (/난방|보일러|heat/i.test(text)) return 'heat'
  // 냉난방을 알 수 없는 기기: 모든 기기가 auto를 지원하지는 않으니 HA에서 확인 필요
  return 'auto'
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.padEnd(6, '0').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

interface Ctx {
  home: Home
  bySpot: Map<Id, DeviceInfo>
  scenes: Map<Id, Scene>
}

function ent(ctx: Ctx, spotId: Id, cap: Capability): string {
  const d = ctx.bySpot.get(spotId)
  return d ? entityFor(d, cap) : `sensor.unknown_${slugify(spotId)}`
}

function triggerYaml(ctx: Ctx, t: Trigger, a: Automation): Yaml {
  switch (t.type) {
    case 'time':
      return { trigger: 'time', at: `${t.at}:00` }
    case 'sun':
      return t.offsetMin ? { trigger: 'sun', event: t.event, offset: duration(t.offsetMin * 60) } : { trigger: 'sun', event: t.event }
    case 'presence':
      return { trigger: 'state', entity_id: PERSON_PLACEHOLDER, to: t.home ? 'home' : 'not_home' }
    case 'manual':
      return { trigger: 'event', event_type: `jibsa_run_${slugify(a.id, 'automation')}` }
    case 'device': {
      const entity_id = ent(ctx, t.spotId, t.capability)
      const attribute = ATTRIBUTE[t.capability]
      if (t.op === 'changed') return attribute ? { trigger: 'state', entity_id, attribute } : { trigger: 'state', entity_id, to: null }
      if (t.op === 'gt' || t.op === 'lt') {
        const bound = t.op === 'gt' ? 'above' : 'below'
        return { trigger: 'numeric_state', entity_id, ...(attribute ? { attribute } : {}), [bound]: attrValue(t.capability, t.value) }
      }
      if (attribute) {
        const v = attrValue(t.capability, t.value)
        return t.op === 'eq' ? { trigger: 'state', entity_id, attribute, to: v } : { trigger: 'state', entity_id, attribute, from: v }
      }
      const bs = boolStates(domainOf(entity_id), t.capability)
      if (bs && typeof t.value === 'boolean' && !(bs.on && bs.off)) {
        const want = t.op === 'eq' ? t.value : !t.value
        if (want) return bs.on ? { trigger: 'state', entity_id, to: bs.on } : { trigger: 'state', entity_id, from: bs.off ?? 'off', not_to: NOT_READY }
        return bs.off ? { trigger: 'state', entity_id, to: bs.off } : { trigger: 'state', entity_id, from: bs.on ?? 'on' }
      }
      const s = bs && typeof t.value === 'boolean' ? ((t.value ? bs.on : bs.off) ?? stateText(t.capability, t.value)) : stateText(t.capability, t.value)
      return t.op === 'eq' ? { trigger: 'state', entity_id, to: s } : { trigger: 'state', entity_id, from: s }
    }
  }
}

function conditionYaml(ctx: Ctx, c: Condition): Yaml {
  switch (c.type) {
    case 'time-range':
      // HA time 조건은 after > before면 자정을 넘는 범위로 처리한다
      return { condition: 'time', after: `${c.from}:00`, before: `${c.to}:00` }
    case 'presence':
      return { condition: 'state', entity_id: PERSON_PLACEHOLDER, state: c.home ? 'home' : 'not_home' }
    case 'device': {
      const entity_id = ent(ctx, c.spotId, c.capability)
      const attribute = ATTRIBUTE[c.capability]
      if (c.op === 'gt' || c.op === 'lt') {
        return { condition: 'numeric_state', entity_id, ...(attribute ? { attribute } : {}), [c.op === 'gt' ? 'above' : 'below']: attrValue(c.capability, c.value) }
      }
      if (attribute) {
        const base: Yaml = { condition: 'state', entity_id, attribute, state: attrValue(c.capability, c.value) }
        return c.op === 'eq' ? base : { condition: 'not', conditions: [base] }
      }
      const bs = boolStates(domainOf(entity_id), c.capability)
      if (bs && typeof c.value === 'boolean' && !(bs.on && bs.off)) {
        const want = c.op === 'eq' ? c.value : !c.value
        const known = want ? bs.on : bs.off
        if (known) return { condition: 'state', entity_id, state: known }
        return { condition: 'not', conditions: [{ condition: 'state', entity_id, state: (want ? bs.off : bs.on) ?? 'off' }] }
      }
      const s = bs && typeof c.value === 'boolean' ? ((c.value ? bs.on : bs.off) ?? stateText(c.capability, c.value)) : stateText(c.capability, c.value)
      const base: Yaml = { condition: 'state', entity_id, state: s }
      return c.op === 'eq' ? base : { condition: 'not', conditions: [base] }
    }
  }
}

function domainOf(entityId: string): string {
  return entityId.split('.')[0]
}

const NO_TURN_ON = new Set(['sensor', 'binary_sensor', 'button', 'camera', 'event'])

/** set 동작 → HA 서비스 호출. 센서 값처럼 HA에서 바꿀 수 없는 건 logbook 기록으로 남긴다 */
function setActionYaml(ctx: Ctx, spotId: Id, cap: Capability, v: StateValue): Yaml {
  const entity_id = ent(ctx, spotId, cap)
  const target = { entity_id }
  const domain = domainOf(entity_id)
  const toggleDomain = NO_TURN_ON.has(domain) ? 'homeassistant' : domain
  switch (cap) {
    case 'onoff':
    case 'fan':
    case 'media':
      return { action: `${toggleDomain}.${v ? 'turn_on' : 'turn_off'}`, target }
    case 'brightness':
      return Number(v) > 0 ? { action: 'light.turn_on', target, data: { brightness_pct: Number(v) } } : { action: 'light.turn_off', target }
    case 'colorTemp':
      return { action: 'light.turn_on', target, data: { color_temp_kelvin: Number(v) } }
    case 'color':
      return { action: 'light.turn_on', target, data: { rgb_color: hexToRgb(String(v)) } }
    case 'cover':
      return { action: 'cover.set_cover_position', target, data: { position: Number(v) } }
    case 'lock':
      return { action: v ? 'lock.lock' : 'lock.unlock', target }
    case 'thermostat':
      return { action: 'climate.set_temperature', target, data: { temperature: Number(v) } }
    case 'vacuum':
      return { action: v ? 'vacuum.start' : 'vacuum.return_to_base', target }
    default:
      return { action: 'logbook.log', data: { name: '집사', message: `시뮬레이터 전용 동작: ${entity_id} ${CAPABILITY_LABEL[cap]} = ${String(v)}`, entity_id } }
  }
}

function actionYaml(ctx: Ctx, x: Action): Yaml {
  switch (x.type) {
    case 'set':
      return setActionYaml(ctx, x.spotId, x.capability, x.value)
    case 'scene': {
      const sc = ctx.scenes.get(x.sceneId)
      // 장면 엔터티 id는 HA가 이름에서 만들기 때문에, 참조 대신 scene.apply로 상태를 직접 넣는다
      return { action: 'scene.apply', data: { entities: sc ? sceneEntities(ctx, sc) : {} } }
    }
    case 'notify':
      return { action: 'notify.notify', data: { title: '집사', message: x.message } }
    case 'delay':
      return { delay: duration(x.seconds) }
  }
}

function sceneEntities(ctx: Ctx, sc: Scene): { [k: string]: Yaml } {
  const out: Record<string, Record<string, Yaml>> = {}
  for (const s of sc.states) {
    const id = ent(ctx, s.spotId, s.capability)
    const domain = domainOf(id)
    const e = (out[id] ??= {})
    const v = s.value
    switch (s.capability) {
      case 'onoff':
      case 'fan':
      case 'media':
        if (domain === 'climate') {
          // climate 상태는 HVAC 모드라 'on'은 무시된다. 바람(fan) 끄기는 본체를 끄는 게 아니라서 건드리지 않는다
          if (s.capability === 'onoff') e.state = v ? hvacMode(ctx.bySpot.get(s.spotId)) : 'off'
          else if (v) e.state ??= hvacMode(ctx.bySpot.get(s.spotId))
        } else if (domain === 'media_player' && s.capability === 'media') {
          e.state = v ? 'playing' : 'off'
        } else {
          e.state = v ? 'on' : 'off'
        }
        break
      case 'brightness':
        e.state = Number(v) > 0 ? 'on' : 'off'
        if (Number(v) > 0) e.brightness = attrValue('brightness', v)
        break
      case 'colorTemp':
        e.state ??= 'on'
        e.color_temp_kelvin = Number(v)
        break
      case 'color':
        e.state ??= 'on'
        e.rgb_color = hexToRgb(String(v))
        break
      case 'cover':
        e.state = Number(v) > 0 ? 'open' : 'closed'
        e.current_position = Number(v)
        break
      case 'lock':
        e.state = v ? 'locked' : 'unlocked'
        break
      case 'thermostat':
        // 장면에는 state가 꼭 있어야 한다. 에어컨에 heat를 넣으면 난방으로 바뀌므로 기기에 맞는 모드를 쓴다
        e.state ??= hvacMode(ctx.bySpot.get(s.spotId))
        e.temperature = Number(v)
        break
      case 'vacuum':
        e.state = v ? 'cleaning' : 'docked'
        break
      default:
        break
    }
  }
  for (const k of Object.keys(out)) if (!Object.keys(out[k]).length) delete out[k]
  return out
}

function automationYaml(ctx: Ctx, a: Automation): Yaml {
  const hasDelay = a.actions.some((x) => x.type === 'delay')
  return {
    id: `jibsa_${slugify(a.id, 'automation')}`,
    alias: a.name || '이름 없는 자동화',
    description: describeAutomation(ctx.home, a),
    // 지연이 있는 자동화(모션 조명 등)는 다시 트리거되면 타이머를 새로 시작하는 restart가 자연스럽다
    mode: hasDelay ? 'restart' : 'single',
    ...(a.enabled ? {} : { initial_state: false }),
    triggers: [triggerYaml(ctx, a.trigger, a)],
    conditions: a.conditions.map((c) => conditionYaml(ctx, c)),
    actions: a.actions.map((x) => actionYaml(ctx, x)),
  }
}

// ───── 기기 표 ─────

const POWER_LABEL: Record<string, string> = { mains: '상시 전원', hardwired: '매립 배선', battery: '배터리', usb: 'USB', poe: 'PoE' }

export const PAIRING_HINT: Record<Transport, string> = {
  thread: 'Matter QR 코드로 Thread 보더 라우터가 있는 컨트롤러에서 추가',
  zigbee: 'ZHA 또는 Zigbee2MQTT에서 페어링 모드 켠 뒤 기기 리셋 버튼 길게',
  zwave: 'Z-Wave JS에서 포함(inclusion), 보안 키 S2 권장',
  wifi: '제조사 앱으로 2.4GHz Wi-Fi 연결 → HA 통합 추가 (IoT용 SSID 분리 권장)',
  ble: '블루투스 프록시(ESPHome) 근처에 두고 자동 검색',
  ir: 'IR 블래스터에서 리모컨 신호 학습',
  ethernet: '공유기에서 DHCP 고정 IP 할당 후 통합 추가',
  rf433: 'RF 브리지에서 신호 학습',
}

function md(s: string): string {
  return s.replace(/\|/g, '\\|').replace(YAML_BREAKS, ' ')
}

function devicesMarkdown(home: Home, devices: DeviceInfo[]): string {
  const out = [
    `# ${md(home.name)} — IoT 기기 목록`,
    '',
    `기기 ${devices.length}대. 엔터티 id는 집사가 제안한 이름이에요. HA에 추가한 뒤 설정 → 엔터티에서 이 이름으로 바꾸면 자동화가 그대로 맞아요.`,
    '',
    '| 엔터티 | 방 | 자리 | 제품 | 통신 | Matter | 전원 | 로컬 | 설정 메모 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const d of devices) {
    const product = [d.product.brand, d.product.name].filter(Boolean).join(' ')
    const notes = [
      ...d.iot.transports.map((t) => PAIRING_HINT[t]),
      d.iot.matter ? 'Matter 지원: 여러 컨트롤러에 동시 등록 가능' : '',
      d.iot.needsNeutral ? '중성선 필요' : '',
      d.iot.localControl ? '' : '클라우드 통합 필요',
    ].filter(Boolean)
    out.push(
      `| ${entitiesOf(d).map((e) => `\`${e}\``).join('<br>')} | ${md(d.room?.name ?? '—')} | ${md(d.spot.name)} | ${md(product)} | ${d.iot.transports.map((t) => TRANSPORT_LABEL[t]).join(', ') || '—'} | ${d.iot.matter ? '예' : '—'} | ${POWER_LABEL[d.iot.power] ?? d.iot.power} | ${d.iot.localControl ? '예' : '클라우드'} | ${md([...new Set(notes)].join(' · '))} |`,
    )
  }
  out.push(
    '',
    '## 자리표시자',
    '',
    `- \`${PERSON_PLACEHOLDER}\`: 재실(집에 있음/외출) 트리거·조건에 쓰는 사람 엔터티. 실제 \`person.<이름>\`으로 바꾸세요.`,
    '- `notify.notify`: 기본 알림 서비스. 휴대폰 앱 알림을 쓰려면 `notify.mobile_app_<기기>`로 바꾸세요.',
    '',
  )
  return out.join('\n')
}

// ───── 내보내기 ─────

export interface HaExport {
  automationsYaml: string
  scenesYaml: string
  devicesMarkdown: string
}

export function exportHomeAssistant(home: Home, now = new Date()): HaExport {
  const devices = devicesOf(home)
  const ctx: Ctx = { home, bySpot: new Map(devices.map((d) => [d.spot.id, d])), scenes: new Map(home.scenes.map((s) => [s.id, s])) }
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${minuteToHHMM(now.getHours() * 60 + now.getMinutes())}`

  const autoHeader = [
    `# 집사(jibsa)에서 내보낸 Home Assistant 자동화 — ${stamp}`,
    '# configuration.yaml 의 automation: !include automations.yaml 로 불러오세요 (HA 2024.10 이상 문법).',
    `# ${PERSON_PLACEHOLDER} 는 자리표시자예요. 실제 person 엔터티로 바꾸세요.`,
    '',
  ].join('\n')
  const autoBody = home.automations.length
    ? home.automations.map((a) => `# ${yamlComment(describeAutomation(home, a))}\n${toYaml([automationYaml(ctx, a)])}`).join('\n')
    : '[]\n'

  const sceneHeader = [`# 집사(jibsa)에서 내보낸 장면 — ${stamp}`, '# configuration.yaml 의 scene: !include scenes.yaml 로 불러오세요.', ''].join('\n')
  const sceneBody = home.scenes.length
    ? toYaml(home.scenes.map((s) => ({ id: `jibsa_scene_${slugify(s.id, 'scene')}`, name: s.name || '이름 없는 장면', entities: sceneEntities(ctx, s) })))
    : '[]\n'

  return { automationsYaml: autoHeader + autoBody, scenesYaml: sceneHeader + sceneBody, devicesMarkdown: devicesMarkdown(home, devices) }
}
