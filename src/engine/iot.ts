import type {
  Action,
  Automation,
  Capability,
  CompareOp,
  Condition,
  HaDomain,
  Home,
  Id,
  IotSpec,
  Product,
  Room,
  RoomKind,
  Spot,
  StateValue,
  Transport,
  Trigger,
} from '../types.ts'
import { SEED_PRODUCTS } from '../data/catalog.ts'
import { CAPABILITY_LABEL, TRANSPORT_LABEL } from '../lib/labels.ts'
import { dist, hhmmToMinute, slugify } from '../lib/util.ts'

/**
 * IoT 엔진 (순수 함수). 자리에서 고른 제품의 iot 스펙으로 기기 목록·네트워크 점검·자동화 요약을 만든다.
 * store.ts를 거치지 않고 카탈로그를 직접 읽어 테스트·워커에서도 그대로 쓸 수 있게 한다.
 */

export interface DeviceInfo {
  spot: Spot
  product: Product
  iot: IotSpec
  room?: Room
  /** HA 대표 엔터티 id (예: light.living_lighting) */
  entityId: string
}

function resolveProduct(home: Home, id: Id | undefined): Product | undefined {
  if (!id) return undefined
  return home.products.find((p) => p.id === id) ?? SEED_PRODUCTS.find((p) => p.id === id)
}

/** 고른 제품에 iot 스펙이 있는 자리 = IoT 기기 */
export function devicesOf(home: Home): DeviceInfo[] {
  const rooms = new Map(home.rooms.map((r) => [r.id, r]))
  const used = new Set<string>()
  const out: DeviceInfo[] = []
  for (const spot of home.spots) {
    const product = resolveProduct(home, spot.chosenProductId)
    if (!product?.iot) continue
    const room = rooms.get(spot.roomId)
    const domain: HaDomain = product.iot.haDomain ?? 'sensor'
    // 이름이 대개 한글이라 영문 slug가 비면 방 종류 + 카테고리로 만든다
    // 한글이 섞인 이름은 영문 일부만 남아 엉뚱해지므로("Thread 스피커" → thread) 통째로 대체한다
    const ascii = /[ㄱ-힣]/.test(spot.name) ? '' : slugify(spot.name, '')
    const base = ascii || `${room?.kind ?? 'home'}_${slugify(product.category, 'device')}`
    let slug = base
    for (let i = 2; used.has(`${domain}.${slug}`); i++) slug = `${base}_${i}`
    const entityId = `${domain}.${slug}`
    used.add(entityId)
    out.push({ spot, product, iot: product.iot, room, entityId })
  }
  return out
}

// ───── 엔터티 ─────

export const BINARY_CAPS: ReadonlySet<Capability> = new Set(['motion', 'occupancy', 'contact', 'leak', 'smoke'])
export const NUMERIC_SENSOR_CAPS: ReadonlySet<Capability> = new Set(['temperature', 'humidity', 'illuminance', 'co2', 'pm25', 'power'])

/** 기능 하나를 담당하는 HA 엔터티 id. 복합 센서(온·습도·CO₂)는 기능별 엔터티로 나뉜다 */
export function entityFor(d: DeviceInfo, cap: Capability): string {
  const [domain, slug] = d.entityId.split('.')
  // 물리 버튼 누름은 HA에서 event 엔터티로 들어온다
  if (cap === 'button') return `event.${slug}`
  if (BINARY_CAPS.has(cap)) {
    const own = d.iot.capabilities.filter((c) => BINARY_CAPS.has(c))
    return domain === 'binary_sensor' && own.length <= 1 ? d.entityId : `binary_sensor.${slug}_${cap.toLowerCase()}`
  }
  if (NUMERIC_SENSOR_CAPS.has(cap)) {
    const own = d.iot.capabilities.filter((c) => NUMERIC_SENSOR_CAPS.has(c))
    return domain === 'sensor' && own.length <= 1 ? d.entityId : `sensor.${slug}_${cap.toLowerCase()}`
  }
  return d.entityId
}

/** 기기가 만드는 엔터티 전부 (중복 없이) */
export function entitiesOf(d: DeviceInfo): string[] {
  return [...new Set(d.iot.capabilities.map((c) => entityFor(d, c)))]
}

// ───── 네트워크 점검 ─────

export type IssueLevel = 'error' | 'warn' | 'info'

export interface IotIssue {
  id: string
  level: IssueLevel
  title: string
  detail: string
  spotIds: Id[]
  fix?: string
}

/** Matter 기기를 등록·제어할 수 있는 역할. 브리지(Hue Bridge 등)는 기기를 Matter로 내보낼 뿐이고 코디네이터는 Zigbee 전용이라 뺀다 */
const MATTER_CONTROLLER_ROLES: ReadonlySet<string> = new Set(['hub', 'controller', 'border-router'])
const ALWAYS_ON: ReadonlySet<string> = new Set(['mains', 'hardwired', 'usb', 'poe'])

/** Wi-Fi AP 커버리지 반경 cm (아파트 콘크리트 벽 1~2개 기준 대략값) */
export const WIFI_RANGE_CM = 800
/** Thread·Zigbee 라우터 한 홉 반경 cm */
export const MESH_HOP_CM = 1000
const WIFI_PER_AP = 30

export function providesTransport(d: DeviceInfo, t: Transport): boolean {
  return !!d.iot.provides?.includes(t)
}

/** 이 기기가 t 망에 기대는가: t를 쓰고, Wi-Fi·유선 같은 대안이 없고, 자기가 그 망을 제공하지 않는다 */
function dependsOn(d: DeviceInfo, t: Transport): boolean {
  const tr = d.iot.transports
  return tr.includes(t) && !tr.includes('wifi') && !tr.includes('ethernet') && !providesTransport(d, t)
}

export function isMatterController(d: DeviceInfo): boolean {
  if (!d.iot.matter) return false
  // 카테고리가 hub여도 브리지·코디네이터는 컨트롤러가 아니다
  if (d.iot.role === 'bridge' || d.iot.role === 'coordinator') return false
  return MATTER_CONTROLLER_ROLES.has(d.iot.role) || d.product.category === 'hub' || d.product.category === 'speaker'
}

/** Wi-Fi를 내보내는 기기(공유기·AP). 유선 PoE 스위치 같은 네트워크 장비는 아니다 */
export function isAccessPoint(d: DeviceInfo): boolean {
  return providesTransport(d, 'wifi')
}

const name = (d: DeviceInfo) => d.spot.name
const ids = (ds: DeviceInfo[]) => ds.map((d) => d.spot.id)
const listNames = (ds: DeviceInfo[], max = 6) => {
  const ns = ds.map(name)
  return ns.length > max ? `${ns.slice(0, max).join(', ')} 외 ${ns.length - max}개` : ns.join(', ')
}

type Rule = (devices: DeviceInfo[], home: Home) => IotIssue[]

function meshProviderRule(t: Transport, providerName: string, fix: string): Rule {
  return (devices) => {
    const need = devices.filter((d) => dependsOn(d, t))
    if (!need.length || devices.some((d) => providesTransport(d, t))) return []
    return [
      {
        id: `no-${t}-provider`,
        level: 'error',
        title: `${TRANSPORT_LABEL[t]} ${providerName}가 없어요`,
        detail: `${TRANSPORT_LABEL[t]}로만 통신하는 기기 ${need.length}대(${listNames(need)})가 연결될 곳이 없어요.`,
        spotIds: ids(need),
        fix,
      },
    ]
  }
}

export const ruleThread = meshProviderRule('thread', '보더 라우터', 'Thread 보더 라우터를 겸하는 허브(예: Apple TV·HomePod mini·Google Nest Hub·SmartThings Station)를 추가하세요.')
export const ruleZigbee = meshProviderRule('zigbee', '코디네이터', 'Zigbee 코디네이터(USB 동글 + Home Assistant, 또는 Zigbee 허브)를 추가하세요.')
export const ruleZwave = meshProviderRule('zwave', '컨트롤러', 'Z-Wave 컨트롤러를 추가하세요. 국내 주파수(920.9MHz) 제품인지도 확인하세요.')

export const ruleMatter: Rule = (devices) => {
  const ctrl = devices.filter(isMatterController)
  const need = devices.filter((d) => d.iot.matter && !isMatterController(d))
  if (!need.length || ctrl.length) return []
  return [
    {
      id: 'no-matter-controller',
      level: 'error',
      title: 'Matter 컨트롤러가 없어요',
      detail: `Matter 기기 ${need.length}대를 등록·제어할 컨트롤러(허브·스마트 스피커)가 계획에 없어요.`,
      spotIds: ids(need),
      fix: 'Matter 컨트롤러 역할을 하는 허브나 스피커를 하나 이상 고르세요. Home Assistant도 Matter 컨트롤러가 될 수 있어요.',
    },
  ]
}

export const ruleNeutral: Rule = (devices) => {
  const need = devices.filter((d) => d.product.category === 'switch' && d.iot.needsNeutral)
  if (!need.length) return []
  return [
    {
      id: 'neutral-wire',
      level: 'warn',
      title: '스마트 스위치에 중성선이 필요해요',
      detail: `구축 아파트 스위치 박스엔 중성선이 없는 경우가 많아요 — 전기 공사 때 중성선 인입 또는 무중성선 제품. 대상: ${listNames(need)}`,
      spotIds: ids(need),
      fix: '전기 공정에서 스위치 박스까지 중성선(N)을 끌어오거나, 무중성선(1선식) 제품으로 바꾸세요.',
    },
  ]
}

export const ruleBattery: Rule = (devices) => {
  const bat = devices.filter((d) => d.iot.power === 'battery')
  if (!bat.length) return []
  return [
    {
      id: 'battery-maintenance',
      level: 'info',
      title: `배터리 기기 ${bat.length}대`,
      detail: `${listNames(bat)} — 보통 1~2년마다 전지를 갈아야 해요. 같은 규격으로 맞추면 관리가 편해요.`,
      spotIds: ids(bat),
    },
  ]
}

export const ruleWifiLoad: Rule = (devices) => {
  const aps = devices.filter(isAccessPoint)
  const wifi = devices.filter((d) => d.iot.transports.includes('wifi') && !isAccessPoint(d))
  const capacity = Math.max(1, aps.length) * WIFI_PER_AP
  if (wifi.length <= capacity) return []
  return [
    {
      id: 'wifi-load',
      level: 'warn',
      title: `Wi-Fi 기기가 많아요 (${wifi.length}대 / AP ${aps.length}대)`,
      detail: `AP 하나에 Wi-Fi 기기가 ${WIFI_PER_AP}대를 넘으면 가정용 공유기는 연결이 끊기기 쉬워요.`,
      spotIds: ids(wifi),
      fix: '메시 AP를 늘리거나, 센서·스위치는 Thread·Zigbee 제품으로 바꾸세요.',
    },
  ]
}

export const ruleWifiCoverage: Rule = (devices, home) => {
  const aps = devices.filter(isAccessPoint)
  const wifi = devices.filter((d) => d.iot.transports.includes('wifi') && !isAccessPoint(d))
  if (!wifi.length) return []
  if (!aps.length) {
    return [
      {
        id: 'wifi-no-ap',
        level: 'info',
        title: '공유기(AP) 위치가 계획에 없어요',
        detail: `Wi-Fi 기기 ${wifi.length}대가 있어요. 공유기·메시 AP를 자리로 넣으면 커버리지를 점검할 수 있어요.`,
        spotIds: ids(wifi),
        fix: '카탈로그의 네트워크 카테고리에서 공유기를 골라 자리에 놓으세요.',
      },
    ]
  }
  const out: IotIssue[] = []
  for (const room of home.rooms) {
    const far = wifi.filter((d) => d.spot.roomId === room.id && !aps.some((ap) => dist(ap.spot.position, d.spot.position) <= WIFI_RANGE_CM))
    if (!far.length) continue
    out.push({
      id: `wifi-coverage-${room.id}`,
      level: 'warn',
      title: `${room.name}: Wi-Fi 신호가 약할 수 있어요`,
      detail: `${listNames(far)}에서 가장 가까운 AP까지 ${Math.round(WIFI_RANGE_CM / 100)}m가 넘어요.`,
      spotIds: ids(far),
      fix: `${room.name} 근처에 메시 AP를 두거나, 통신 공사 때 LAN 배관을 추가하세요.`,
    })
  }
  return out
}

export const ruleCloudOnly: Rule = (devices) => {
  const cloud = devices.filter((d) => !d.iot.localControl)
  if (!cloud.length) return []
  return [
    {
      id: 'cloud-only',
      level: 'info',
      title: `클라우드 전용 기기 ${cloud.length}대`,
      detail: `${listNames(cloud, 10)} — 인터넷이나 제조사 서버가 끊기면 제어할 수 없어요.`,
      spotIds: ids(cloud),
      fix: '중요한 조명·잠금은 로컬 제어(Matter·Zigbee·Thread) 제품을 고르는 게 좋아요.',
    },
  ]
}

export const ruleIr: Rule = (devices) => {
  const irOnly = devices.filter((d) => d.iot.transports.length > 0 && d.iot.transports.every((t) => t === 'ir'))
  if (!irOnly.length || devices.some((d) => providesTransport(d, 'ir'))) return []
  return [
    {
      id: 'no-ir-blaster',
      level: 'warn',
      title: 'IR 블래스터가 필요해요',
      detail: `적외선 리모컨으로만 제어되는 기기(${listNames(irOnly)})를 자동화하려면 IR 블래스터가 있어야 해요.`,
      spotIds: ids(irOnly),
      fix: '해당 방에 IR 블래스터(만능 리모컨 허브)를 추가하세요. 벽·가구에 가리지 않는 곳에 두세요.',
    },
  ]
}

function roomsOfKind(home: Home, kinds: RoomKind[]): Room[] {
  return home.rooms.filter((r) => kinds.includes(r.kind))
}

function hasCapIn(devices: DeviceInfo[], roomId: Id, cap: Capability): boolean {
  return devices.some((d) => d.spot.roomId === roomId && d.iot.capabilities.includes(cap))
}

export const ruleSmoke: Rule = (devices, home) => {
  const missing = roomsOfKind(home, ['kitchen']).filter((r) => !hasCapIn(devices, r.id, 'smoke'))
  if (!missing.length) return []
  return [
    {
      id: 'kitchen-smoke',
      level: 'warn',
      title: '주방에 연기 감지기가 없어요',
      detail: `${missing.map((r) => r.name).join(', ')} — 화재는 주방에서 가장 많이 나요. 스마트 연기 감지기는 외출 중에도 알려줘요.`,
      spotIds: [],
      fix: '주방 천장(가스레인지에서 1.5m 이상 떨어진 곳)에 연기 감지기 자리를 추가하세요.',
    },
  ]
}

export const ruleLeak: Rule = (devices, home) => {
  const missing = roomsOfKind(home, ['bathroom', 'kitchen', 'utility']).filter((r) => !hasCapIn(devices, r.id, 'leak'))
  if (!missing.length) return []
  return [
    {
      id: 'wet-room-leak',
      level: 'info',
      title: '물 쓰는 곳에 누수 센서가 없어요',
      detail: `${missing.map((r) => r.name).join(', ')} — 싱크대 아래·세탁기 옆에 누수 센서를 두면 아랫집 피해를 막을 수 있어요.`,
      spotIds: [],
      fix: '배터리형 Zigbee·Thread 누수 센서는 하나에 1~3만원대예요.',
    },
  ]
}

export const ruleEntranceContact: Rule = (devices, home) => {
  const out: IotIssue[] = []
  for (const r of roomsOfKind(home, ['entrance'])) {
    const locks = devices.filter((d) => d.spot.roomId === r.id && (d.product.category === 'lock' || d.iot.capabilities.includes('lock')))
    if (!locks.length || hasCapIn(devices, r.id, 'contact')) continue
    out.push({
      id: `entrance-contact-${r.id}`,
      level: 'info',
      title: `${r.name}: 문 열림 센서를 같이 두면 좋아요`,
      detail: '도어록은 잠김 여부만 알려줘요. 열림 센서가 있으면 "문이 열린 채로 외출" 같은 상황을 잡을 수 있어요.',
      spotIds: ids(locks),
      fix: '현관문 위쪽에 문 열림(접점) 센서 자리를 추가하세요.',
    })
  }
  return out
}

export const NETWORK_RULES: Rule[] = [
  ruleThread,
  ruleZigbee,
  ruleZwave,
  ruleMatter,
  ruleNeutral,
  ruleIr,
  ruleWifiLoad,
  ruleWifiCoverage,
  ruleSmoke,
  ruleEntranceContact,
  ruleLeak,
  ruleCloudOnly,
  ruleBattery,
]

const LEVEL_ORDER: Record<IssueLevel, number> = { error: 0, warn: 1, info: 2 }

/** 네트워크·안전 점검. 기기가 하나도 없으면 빈 배열 */
export function checkNetwork(home: Home, devices = devicesOf(home)): IotIssue[] {
  if (!devices.length) return []
  return NETWORK_RULES.flatMap((r) => r(devices, home)).sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
}

// ───── 메시 요약 ─────

export interface MeshSummary {
  transport: Transport
  /** 망을 만드는 허브·코디네이터·보더 라우터 */
  providers: number
  /** 전원이 늘 들어와 신호를 중계하는 기기 */
  routers: number
  /** 배터리로 자는 말단 기기 */
  endpoints: number
  total: number
}

const MESH: Transport[] = ['thread', 'zigbee', 'zwave']

export function meshSummary(home: Home, devices = devicesOf(home)): MeshSummary[] {
  const out: MeshSummary[] = []
  for (const t of MESH) {
    const members = devices.filter((d) => d.iot.transports.includes(t) || providesTransport(d, t))
    if (!members.length) continue
    let providers = 0
    let routers = 0
    let endpoints = 0
    for (const d of members) {
      if (providesTransport(d, t)) providers++
      else if (d.iot.role === 'router' || ALWAYS_ON.has(d.iot.power)) routers++
      else endpoints++
    }
    out.push({ transport: t, providers, routers, endpoints, total: members.length })
  }
  return out
}

// ───── 값 표시 ─────

const BOOL_TEXT: Partial<Record<Capability, [string, string]>> = {
  onoff: ['켜짐', '꺼짐'],
  motion: ['감지', '없음'],
  occupancy: ['재실', '비어 있음'],
  contact: ['열림', '닫힘'],
  leak: ['누수!', '정상'],
  smoke: ['연기!', '정상'],
  lock: ['잠김', '열림'],
  fan: ['켜짐', '꺼짐'],
  media: ['재생', '꺼짐'],
  vacuum: ['청소 중', '대기'],
}

const UNIT: Partial<Record<Capability, string>> = {
  brightness: '%',
  cover: '%',
  temperature: '°C',
  thermostat: '°C',
  humidity: '%',
  co2: 'ppm',
  pm25: '㎍/㎥',
  illuminance: 'lx',
  power: 'W',
  colorTemp: 'K',
}

/** 값 → 화면 표시 ("켜짐", "30%", "1,000ppm") */
export function formatValue(cap: Capability, v: StateValue | undefined): string {
  if (v === undefined) return '—'
  const b = BOOL_TEXT[cap]
  if (b && typeof v === 'boolean') return v ? b[0] : b[1]
  if (typeof v === 'number') return `${v.toLocaleString('ko-KR')}${UNIT[cap] ?? ''}`
  if (typeof v === 'boolean') return v ? '참' : '거짓'
  return v
}

/** 이 기능의 값 종류 (편집기 입력 위젯 결정용) */
export function valueKind(cap: Capability): 'bool' | 'number' | 'color' | 'event' {
  if (cap === 'color') return 'color'
  if (cap === 'button' || cap === 'camera') return 'event'
  if (BOOL_TEXT[cap]) return 'bool'
  return 'number'
}

/** 숫자 기능의 입력 범위 */
export const CAP_RANGE: Partial<Record<Capability, { min: number; max: number; step: number }>> = {
  brightness: { min: 0, max: 100, step: 5 },
  cover: { min: 0, max: 100, step: 5 },
  colorTemp: { min: 2200, max: 6500, step: 100 },
  temperature: { min: -10, max: 40, step: 0.5 },
  thermostat: { min: 16, max: 30, step: 0.5 },
  humidity: { min: 0, max: 100, step: 1 },
  co2: { min: 400, max: 3000, step: 50 },
  pm25: { min: 0, max: 200, step: 1 },
  illuminance: { min: 0, max: 2000, step: 10 },
  power: { min: 0, max: 3000, step: 10 },
}

// ───── 자동화 요약 ─────

/** 받침 유무로 조사 고르기 (가/이, 를/을 …) */
export function josa(word: string, withBatchim: string, without: string): string {
  const ch = word.trim().slice(-1)
  if (!ch) return without
  const code = ch.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 ? withBatchim : without
  if (/[0136781]/.test(ch)) return withBatchim // 영·일·삼·육·칠·팔
  return without
}

/** 화면용 기기 이름: 자리 이름에 방 이름이 없으면 앞에 붙인다 */
export function deviceLabel(home: Home, spotId: Id): string {
  const spot = home.spots.find((s) => s.id === spotId)
  if (!spot) return '(없는 기기)'
  const room = home.rooms.find((r) => r.id === spot.roomId)
  return room && !spot.name.includes(room.name) ? `${room.name} ${spot.name}` : spot.name
}

const ON_PHRASE: Partial<Record<Capability, [string, string]>> = {
  motion: ['감지하면', '감지가 끝나면'],
  occupancy: ['재실을 감지하면', '비면'],
  contact: ['열리면', '닫히면'],
  leak: ['누수를 감지하면', '누수가 멈추면'],
  smoke: ['연기를 감지하면', '연기가 걷히면'],
  onoff: ['켜지면', '꺼지면'],
  lock: ['잠기면', '열리면'],
  button: ['눌리면', '눌리면'],
}

function triggerText(home: Home, t: Trigger): string {
  switch (t.type) {
    case 'device': {
      const n = deviceLabel(home, t.spotId)
      const subj = `${n}${josa(n, '이', '가')}`
      const cap = CAPABILITY_LABEL[t.capability]
      if (t.op === 'changed') return t.capability === 'button' ? `${subj} 눌리면` : `${n} ${cap}${josa(cap, '이', '가')} 바뀌면`
      const ph = ON_PHRASE[t.capability]
      if (ph && typeof t.value === 'boolean' && (t.op === 'eq' || t.op === 'neq')) {
        const on = t.op === 'eq' ? t.value : !t.value
        return `${subj} ${on ? ph[0] : ph[1]}`
      }
      const v = formatValue(t.capability, t.value)
      if (t.op === 'gt') return `${n} ${cap} ${v} 넘으면`
      if (t.op === 'lt') return `${n} ${cap} ${v} 밑으로 내려가면`
      if (t.op === 'neq') return `${n} ${cap} ${v} 아닌 값이 되면`
      return `${n} ${cap} ${v} 되면`
    }
    case 'time':
      return `매일 ${t.at}에`
    case 'sun': {
      const ev = t.event === 'sunrise' ? '일출' : '일몰'
      if (!t.offsetMin) return `${ev} 때`
      const abs = Math.abs(t.offsetMin)
      const amount = abs >= 60 && abs % 60 === 0 ? `${abs / 60}시간` : `${abs}분`
      return `${ev} ${amount} ${t.offsetMin < 0 ? '전' : '후'}에`
    }
    case 'presence':
      return t.home ? '집에 돌아오면' : '모두 외출하면'
    case 'manual':
      return '직접 실행하면'
  }
}

const OP_SYMBOL: Record<Exclude<CompareOp, 'changed'>, string> = { eq: '', neq: ' 아님', gt: ' 초과', lt: ' 미만' }

function conditionText(home: Home, c: Condition): string {
  switch (c.type) {
    case 'time-range':
      return `${c.from}~${c.to}`
    case 'presence':
      return c.home ? '집에 있을 때' : '외출 중일 때'
    case 'device':
      return `${deviceLabel(home, c.spotId)} ${formatValue(c.capability, c.value)}${OP_SYMBOL[c.op]}`
  }
}

function actionText(home: Home, a: Action): string {
  switch (a.type) {
    case 'set': {
      const n = deviceLabel(home, a.spotId)
      const v = a.value
      switch (a.capability) {
        case 'onoff':
        case 'fan':
        case 'media':
          return `${n} ${v ? '켜기' : '끄기'}`
        case 'brightness':
          return Number(v) > 0 ? `${n} 켜기 ${v}%` : `${n} 끄기`
        case 'cover':
          return Number(v) >= 100 ? `${n} 열기` : Number(v) <= 0 ? `${n} 닫기` : `${n} ${v}% 열기`
        case 'lock':
          return `${n} ${v ? '잠그기' : '열기'}`
        case 'thermostat':
          return `${n} ${v}°C로 맞추기`
        case 'vacuum':
          return `${n} ${v ? '청소 시작' : '충전대로 복귀'}`
        default:
          return `${n} ${CAPABILITY_LABEL[a.capability]} ${formatValue(a.capability, v)}`
      }
    }
    case 'scene': {
      const sc = home.scenes.find((s) => s.id === a.sceneId)
      return `장면 '${sc?.name ?? '삭제된 장면'}'`
    }
    case 'notify':
      return `알림 "${a.message}"`
    case 'delay':
      return a.seconds >= 60 && a.seconds % 60 === 0 ? `${a.seconds / 60}분 기다리기` : `${a.seconds}초 기다리기`
  }
}

/** 자동화 한 줄 요약. 예: "복도 모션 센서가 감지하면(18:00~06:00) → 복도 조명 켜기 30%" */
export function describeAutomation(home: Home, a: Automation): string {
  const conds = a.conditions.map((c) => conditionText(home, c))
  const acts = a.actions.map((x) => actionText(home, x))
  return `${triggerText(home, a.trigger)}${conds.length ? `(${conds.join(', ')})` : ''} → ${acts.length ? acts.join(', ') : '동작 없음'}`
}

// ───── 자동화 검증 ─────

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** 편집기 저장 전 검사. 문제 목록(빈 배열이면 통과) */
export function validateAutomation(home: Home, a: Automation): string[] {
  const errs: string[] = []
  const devs = new Map(devicesOf(home).map((d) => [d.spot.id, d]))
  const checkCap = (spotId: Id, cap: Capability, where: string) => {
    const d = devs.get(spotId)
    if (!d) errs.push(`${where}: 기기를 고르세요`)
    else if (!d.iot.capabilities.includes(cap)) errs.push(`${where}: ${d.spot.name}에는 '${CAPABILITY_LABEL[cap]}' 기능이 없어요`)
  }
  if (!a.name.trim()) errs.push('이름을 입력하세요')
  const t = a.trigger
  if (t.type === 'device') {
    checkCap(t.spotId, t.capability, '트리거')
    if (t.op !== 'changed' && t.value === undefined) errs.push('트리거: 비교할 값을 정하세요')
  }
  if (t.type === 'time' && !HHMM.test(t.at)) errs.push('트리거: 시각은 HH:MM 형식이어야 해요')
  if (t.type === 'sun' && Math.abs(t.offsetMin) > 240) errs.push('트리거: 일출·일몰 오프셋은 ±4시간 이내로 정하세요')
  a.conditions.forEach((c, i) => {
    if (c.type === 'time-range') {
      if (!HHMM.test(c.from) || !HHMM.test(c.to)) errs.push(`조건 ${i + 1}: 시각은 HH:MM 형식이어야 해요`)
      else if (c.from === c.to) errs.push(`조건 ${i + 1}: 시작과 끝 시각이 같아요`)
    }
    if (c.type === 'device') checkCap(c.spotId, c.capability, `조건 ${i + 1}`)
  })
  if (!a.actions.length) errs.push('동작을 하나 이상 넣으세요')
  a.actions.forEach((x, i) => {
    if (x.type === 'set') checkCap(x.spotId, x.capability, `동작 ${i + 1}`)
    if (x.type === 'scene' && !home.scenes.some((s) => s.id === x.sceneId)) errs.push(`동작 ${i + 1}: 장면을 고르세요`)
    if (x.type === 'notify' && !x.message.trim()) errs.push(`동작 ${i + 1}: 알림 내용을 입력하세요`)
    if (x.type === 'delay' && !(x.seconds > 0)) errs.push(`동작 ${i + 1}: 대기 시간은 1초 이상이어야 해요`)
  })
  return errs
}

/** 하루 중 분이 [from, to) 안인가 (자정을 넘는 범위 지원) */
export function inTimeRange(minute: number, from: string, to: string): boolean {
  const f = hhmmToMinute(from)
  const t = hhmmToMinute(to)
  if (f === t) return true
  return f < t ? minute >= f && minute < t : minute >= f || minute < t
}
