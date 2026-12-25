import type { Home, Id, ScheduleTask, Trade } from '../types.ts'
import { TRADE_LABEL } from '../lib/labels.ts'
import { productById } from '../store.ts'
import { buildBom, roomFloorM2, roomWallM2, type BomLine } from './bom.ts'

/**
 * 공정표 엔진. 한국 아파트 리모델링의 일반적인 순서를 따른다:
 * 철거 → 설비(배관·방수·에어컨 배관) → 전기·통신 배선 → 목공 → 타일 → 도장 → 도배 → 바닥 → 전기 마감(조명·스위치·콘센트)
 * → 주방·욕실 설치 → 가구 반입 → IoT 세팅 → 입주 청소
 *
 * 견적(BOM)에 해당 공정의 줄이 있을 때만 그 공정을 넣는다.
 * 일수는 "작업일" 단위(일요일·공휴일 제외)이며, 공정 하나는 한 팀이 한다고 보고 앞 공정이 끝나야 시작한다.
 */

export const TRADE_ORDER: Trade[] = [
  'demolition',
  'plumbing',
  'electrical',
  'carpentry',
  'tile',
  'paint',
  'wallpaper',
  'flooring',
  'kitchen',
  'furniture',
  'iot',
  'cleaning',
]

/** 전기 공정을 둘로 나눈 것: 배선(목공 전)과 마감(도배·바닥 뒤 조명·스위치·콘센트 설치) */
type Step = Trade | 'electrical-finish'

const STEPS: Step[] = [...TRADE_ORDER.slice(0, TRADE_ORDER.indexOf('kitchen')), 'electrical-finish', ...TRADE_ORDER.slice(TRADE_ORDER.indexOf('kitchen'))]

export interface ScheduleOptions {
  /** 미리 만든 BOM (없으면 새로 계산) */
  bom?: BomLine[]
}

export interface TradeStats {
  floorM2: number
  /** 해당 공정 ㎡ 합 (도배·타일·도장·바닥·천장) */
  m2: number
  /** 개수 단가 줄 수량 합 */
  count: number
  bathrooms: number
  kitchens: number
  builtIns: number
}

const ceil = Math.ceil

/**
 * 공정별 작업일 계산식.
 * 하루 처리량은 한 팀 기준 대략치: 도배 80㎡, 바닥 40㎡, 타일 15㎡, 도장 60㎡(+건조 1일), 목공 천장 30㎡.
 */
export const DURATION: Record<Trade, (s: TradeStats) => number> = {
  // 바닥 35㎡당 하루, 최소 1일
  demolition: (s) => Math.max(1, ceil(s.floorM2 / 35)),
  // 욕실마다 2일(방수 후 48시간 담수) + 주방 1일, 최소 1일
  plumbing: (s) => Math.max(1, s.bathrooms * 2 + (s.kitchens > 0 ? 1 : 0)),
  // 기본 1일 + 결선 기기 12개당 1일 (count = 인건비 줄의 결선 기기 수)
  electrical: (s) => 1 + ceil(s.count / 12),
  // 천장 30㎡당 1일(최소 2일) + 붙박이 있으면 1일
  carpentry: (s) => Math.max(2, ceil(s.m2 / 30)) + (s.builtIns > 0 ? 1 : 0),
  // 15㎡당 1일 + 줄눈·양생 1일
  tile: (s) => Math.max(1, ceil(s.m2 / 15)) + 1,
  // 60㎡당 1일 + 건조 1일
  paint: (s) => Math.max(1, ceil(s.m2 / 60)) + 1,
  // 80㎡당 1일
  wallpaper: (s) => Math.max(1, ceil(s.m2 / 80)),
  // 40㎡당 1일
  flooring: (s) => Math.max(1, ceil(s.m2 / 40)),
  // 주방 1일 + 욕실 도기·수전 1일
  kitchen: (s) => Math.max(1, (s.kitchens > 0 ? 1 : 0) + (s.bathrooms > 0 ? 1 : 0)),
  // 품목 15개당 1일
  furniture: (s) => Math.max(1, ceil(s.count / 15)),
  // 기기 15개당 1일
  iot: (s) => Math.max(1, ceil(s.count / 15)),
  cleaning: () => 1,
}

/** 전기 마감: 조명·스위치·콘센트 20개당 1일 */
const ELECTRICAL_FINISH_DAYS = (s: TradeStats) => Math.max(1, ceil(s.count / 20))

const ELECTRICAL_FINISH_CHECKS = [
  '도배·바닥 보양 상태에서 조명·스위치·콘센트 설치',
  '스마트 스위치 결선(L·N) 후 동작 확인',
  '조명 위치·색온도가 계획과 같은지 확인',
  '콘센트 커버 수평·접지 확인',
]

/** 설비 공정에 냉난방 배관이 있을 때 붙는 항목 */
const HVAC_CHECKS = ['시스템 에어컨 냉매·드레인 배관 구배 확인', '천장 실내기 자리 보강·점검구 위치 확인']

/** 공정별 점검 항목. 현장에서 놓치기 쉬운 것 위주 */
export const CHECKLIST: Record<Trade, string[]> = {
  demolition: [
    '관리사무소 공사 신고·엘리베이터 보양',
    '이웃 세대 공사 동의서·안내문 게시',
    '철거 전 가스 밸브 잠금, 급수 차단',
    '폐기물 반출 일정과 차량 동선 확인',
    '철거 후 바닥·벽 상태 사진 기록',
  ],
  plumbing: [
    '급수·온수 배관 압력 테스트',
    '욕실 바닥 구배(배수구 쪽 1/100) 확인',
    '방수층 벽체 올림 높이(샤워부 1.8m 이상)',
    '욕실 방수 48시간 담수 테스트',
    '주방 싱크 급배수 위치를 주방가구 도면과 맞추기',
  ],
  electrical: [
    '분전반 회로 용량·누전차단기 확인',
    '조명 위치를 평면도 기준으로 천장에 표시',
  ],
  carpentry: [
    '천장 몰딩·우물천장 수평 확인',
    '커튼·블라인드 박스 깊이(전동 블라인드는 12cm 이상)',
    '문틀·문선 교체 여부 결정',
    '벽걸이 TV·선반 자리 합판 보강',
  ],
  tile: [
    '방수층 손상 없이 압착 시공',
    '줄눈 색상 결정, 코너는 실리콘 마감',
    '배수구 방향 구배 다시 확인',
    '타일 로트 번호 같은지 확인(색 차이)',
  ],
  paint: ['퍼티·샌딩 후 하도 → 상도 2회', '환기와 건조 시간 확보', '도장 전 스위치·콘센트 커버 보양'],
  wallpaper: [
    '초배·정배, 습도 확인(70% 이하)',
    '시공 후 2~3일 급격한 난방·환기 피하기',
    '스위치·콘센트 커버 탈거 후 재부착',
    '이음매·모서리 들뜸 확인',
  ],
  flooring: [
    '바닥 수평·함수율 확인',
    '걸레받이 색과 문틀 색 맞추기',
    '붙박이장 아래 시공 여부 결정',
    '시공 후 가구 반입 전 보양',
  ],
  kitchen: [
    '상판 실측 후 제작(약 1주 소요)',
    '후드 배기 덕트 연결 확인',
    '수전·배수 누수 확인',
    '양변기·세면대 실리콘 마감, 24시간 사용 금지',
  ],
  furniture: [
    '엘리베이터·현관 문폭으로 반입 가능한지 확인',
    '가구 배치를 평면도와 대조',
    '키 큰 가구 전도 방지 고정',
  ],
  iot: [
    'Wi-Fi 공유기·메시 위치와 신호 세기 확인',
    '허브 페어링, 기기 이름을 방 이름으로 정리',
    '자동화 동작 테스트(현관·조명·블라인드)',
    'Home Assistant 설정 백업',
  ],
  cleaning: ['분진 제거 후 환기', '창틀·수납장 안 청소', '공사 잔여물·보양재 수거', '하자 목록 작성 후 업체에 전달'],
}

/** IoT 배선이 필요할 때 전기 공정에 붙는 항목 */
const IOT_WIRING_CHECKS = [
  '스위치 박스 중성선 인입 확인',
  'IoT 허브 자리 콘센트·LAN 포트',
  '전동 블라인드 자리 상시전원 인출',
  '세대 단자함에서 방마다 LAN(Cat.6) 배선',
]

const BASE_ELECTRICAL_CHECKS = ['콘센트 높이·개수 최종 확인', '인터넷·TV 단자 위치 확인']

function stats(home: Home, lines: BomLine[], trade: Trade, tl = lines.filter((l) => l.trade === trade)): TradeStats {
  const roomIds = new Set(home.spots.filter((s) => productById(home, s.chosenProductId)).map((s) => s.roomId))
  const wetRooms = new Set(
    home.spots
      .filter((s) => {
        const p = productById(home, s.chosenProductId)
        return p && ['sink', 'faucet', 'toilet', 'shower', 'kitchen-cabinet'].includes(p.category)
      })
      .map((s) => s.roomId),
  )
  const kindOf = (id: Id) => home.rooms.find((r) => r.id === id)?.kind
  return {
    floorM2: home.rooms.reduce((s, r) => s + roomFloorM2(r), 0) || home.areaM2,
    m2: tl.filter((l) => l.unit === '㎡').reduce((s, l) => s + l.qty, 0),
    count: tl.filter((l) => l.unit === '개').reduce((s, l) => s + l.qty, 0),
    bathrooms: [...wetRooms].filter((id) => kindOf(id) === 'bathroom').length,
    kitchens: [...wetRooms].filter((id) => kindOf(id) === 'kitchen' || kindOf(id) === 'dining' || kindOf(id) === 'utility').length,
    builtIns: home.spots.filter((s) => roomIds.has(s.roomId) && productById(home, s.chosenProductId)?.category === 'built-in').length,
  }
}

/** 공정 id는 공정 이름으로 고정한다 (체크 상태를 저장하는 키로 쓰기 때문) */
export function taskId(step: Step): Id {
  return step === 'electrical-finish' ? 't_electrical_finish' : `t_${step}`
}

/** 이 단계가 맡는 BOM 줄. 전기는 배선(인건비 줄)과 마감(제품 줄)으로 나눈다 */
function stepLines(lines: BomLine[], step: Step): BomLine[] {
  if (step === 'electrical-finish') return lines.filter((l) => l.trade === 'electrical' && l.kind !== 'labor')
  if (step === 'electrical') return lines.filter((l) => l.trade === 'electrical' && l.kind === 'labor')
  return lines.filter((l) => l.trade === step)
}

export function buildSchedule(home: Home, opts: ScheduleOptions = {}): ScheduleTask[] {
  const lines = opts.bom ?? buildBom(home)
  const trades = new Set(lines.map((l) => l.trade))

  // 욕실에 설비를 고르면 바닥·벽 타일 공정이 따라온다
  const hasBathFixture = lines.some((l) => l.trade === 'plumbing' && l.roomId && home.rooms.find((r) => r.id === l.roomId)?.kind === 'bathroom')
  if (hasBathFixture) trades.add('tile')
  const iotWiring = lines.some((l) => l.trade === 'electrical' && l.kind === 'labor')

  const tasks: ScheduleTask[] = []
  let prev: ScheduleTask | undefined
  for (const step of STEPS) {
    const trade: Trade = step === 'electrical-finish' ? 'electrical' : step
    if (!trades.has(trade)) continue
    const tl = stepLines(lines, step)
    // 전기 줄이 한쪽(배선 또는 마감)에만 있으면 다른 쪽 단계는 만들지 않는다
    if (trade === 'electrical' && !tl.length) continue
    const s = stats(home, lines, trade, tl)
    // 욕실 설비만 고르고 타일은 아직이면, 욕실 바닥+벽 면적으로 타일 기간을 어림한다
    if (trade === 'tile' && s.m2 === 0) s.m2 = bathroomTileM2(home, lines)
    const days = step === 'electrical-finish' ? ELECTRICAL_FINISH_DAYS(s) : DURATION[trade](s)
    const startDay = prev ? prev.startDay + prev.days : 0
    let checklist = CHECKLIST[trade]
    if (step === 'electrical') checklist = iotWiring ? [...IOT_WIRING_CHECKS, ...BASE_ELECTRICAL_CHECKS, ...checklist] : [...BASE_ELECTRICAL_CHECKS, ...checklist]
    if (step === 'electrical-finish') checklist = ELECTRICAL_FINISH_CHECKS
    if (step === 'plumbing' && tl.some((l) => l.category === 'climate')) checklist = [...checklist, ...HVAC_CHECKS]
    const t: ScheduleTask = {
      id: taskId(step),
      trade,
      name: step === 'electrical-finish' ? '전기 마감 — 조명·스위치·콘센트' : taskName(trade, tl),
      startDay,
      days,
      dependsOn: prev ? [prev.id] : [],
      roomIds: unique(tl.map((l) => l.roomId).filter((x): x is Id => !!x)),
      spotIds: unique(tl.map((l) => l.spotId).filter((x): x is Id => !!x)),
      cost: tl.reduce((sum, l) => sum + l.total, 0),
      checklist,
    }
    tasks.push(t)
    prev = t
  }
  return tasks
}

function bathroomTileM2(home: Home, lines: BomLine[]): number {
  const ids = new Set(lines.filter((l) => l.trade === 'plumbing' && l.roomId).map((l) => l.roomId))
  return home.rooms.filter((r) => r.kind === 'bathroom' && ids.has(r.id)).reduce((s, r) => s + roomFloorM2(r) + roomWallM2(home, r), 0)
}

function taskName(trade: Trade, lines: BomLine[]): string {
  const base = TRADE_LABEL[trade]
  if (trade === 'electrical' && lines.some((l) => l.kind === 'labor')) return `${base} (IoT 배선 포함)`
  if (trade === 'plumbing') {
    const hvac = lines.some((l) => l.category === 'climate')
    const wet = lines.some((l) => l.category !== 'climate')
    return hvac && !wet ? '설비 — 냉난방 배관' : hvac ? '설비 — 배관·욕실 방수·냉난방 배관' : '설비 — 배관·욕실 방수'
  }
  if (trade === 'furniture') {
    const n = lines.filter((l) => l.kind === 'product').length
    return n ? `${base} (${n}개 품목)` : base
  }
  if (trade === 'carpentry' && lines.some((l) => l.category === 'ceiling' || l.category === 'molding')) return `${base} — 천장·몰딩`
  return base
}

function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)]
}

/** 전체 기간(작업일) */
export function scheduleSpan(tasks: ScheduleTask[]): number {
  return tasks.reduce((m, t) => Math.max(m, t.startDay + t.days), 0)
}

// ───── 달력 ─────

/**
 * 공휴일 (대체공휴일 포함). 2026–2027.
 * 2026년 개정으로 제헌절(7/17)과 노동절(5/1, 옛 근로자의 날)이 관공서 공휴일이 됐다.
 * 대체공휴일: 설·추석 연휴는 일요일·다른 공휴일과 겹칠 때만, 국경일·어린이날·부처님오신날·성탄절 등은 토·일과 겹치면 다음 평일.
 * 2027년 날짜는 우주항공청 2027년 월력요항(2026-06-29 발표)을 인용한 보도 기준이다. 원문으로 다시 확인할 것.
 */
export const KR_HOLIDAYS: Record<string, string> = {
  '2026-01-01': '신정',
  '2026-02-16': '설날 연휴',
  '2026-02-17': '설날',
  '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절',
  '2026-03-02': '대체공휴일(삼일절)',
  '2026-05-01': '노동절',
  '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날',
  '2026-05-25': '대체공휴일(부처님오신날)',
  '2026-06-03': '전국동시지방선거',
  '2026-06-06': '현충일',
  '2026-07-17': '제헌절',
  '2026-08-15': '광복절',
  '2026-08-17': '대체공휴일(광복절)',
  '2026-09-24': '추석 연휴',
  '2026-09-25': '추석',
  '2026-09-26': '추석 연휴',
  '2026-10-03': '개천절',
  '2026-10-05': '대체공휴일(개천절)',
  '2026-10-09': '한글날',
  '2026-12-25': '성탄절',
  '2027-01-01': '신정',
  '2027-02-06': '설날 연휴',
  '2027-02-07': '설날',
  '2027-02-08': '설날 연휴',
  '2027-02-09': '대체공휴일(설날)',
  '2027-03-01': '삼일절',
  '2027-05-01': '노동절',
  // 노동절 대체공휴일: 월력요항 인용 보도 기준. "휴일 대체를 적용받지 않는다"는 정부 설명(근로기준법상 휴일 대체 금지)과 헷갈리기 쉬워 원문 확인 필요
  '2027-05-03': '대체공휴일(노동절)',
  '2027-05-05': '어린이날',
  '2027-05-13': '부처님오신날',
  '2027-06-06': '현충일',
  '2027-07-17': '제헌절',
  '2027-07-19': '대체공휴일(제헌절)',
  '2027-08-15': '광복절',
  '2027-08-16': '대체공휴일(광복절)',
  '2027-09-14': '추석 연휴',
  '2027-09-15': '추석',
  '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절',
  '2027-10-04': '대체공휴일(개천절)',
  '2027-10-09': '한글날',
  '2027-10-11': '대체공휴일(한글날)',
  '2027-12-25': '성탄절',
  '2027-12-27': '대체공휴일(성탄절)',
}

/** 'YYYY-MM-DD' ↔ Date (UTC 자정으로 다뤄 시간대 영향을 없앤다) */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(iso: string, n: number): string {
  const d = parseISODate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toISODate(d)
}

/** 0=일 … 6=토 */
export function weekday(iso: string): number {
  return parseISODate(iso).getUTCDay()
}

export function isValidISODate(iso: string | undefined): iso is string {
  return !!iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(parseISODate(iso).getTime()) && toISODate(parseISODate(iso)) === iso
}

/** 공사를 쉬는 날: 일요일과 공휴일 (토요일은 대부분 현장이 일한다) */
export function isOffDay(iso: string): boolean {
  return weekday(iso) === 0 || iso in KR_HOLIDAYS
}

/** 시작일부터 작업일 n개의 달력 날짜. 시작일이 쉬는 날이면 다음 작업일부터 */
export function workdays(startISO: string, days: number): string[] {
  const out: string[] = []
  let d = startISO
  // 무한 루프 방지: 연속 휴일은 길어야 열흘 남짓
  for (let guard = 0; out.length < days && guard < days * 3 + 30; guard++) {
    if (!isOffDay(d)) out.push(d)
    d = addDays(d, 1)
  }
  return out
}

export interface TaskDates {
  /** 첫 작업일 */
  start: string
  /** 마지막 작업일 */
  end: string
}

/** 작업일 번호 → 달력 날짜 */
export function taskDates(tasks: ScheduleTask[], startISO: string): Record<Id, TaskDates> {
  const cal = workdays(startISO, Math.max(1, scheduleSpan(tasks)))
  const out: Record<Id, TaskDates> = {}
  for (const t of tasks) {
    out[t.id] = { start: cal[t.startDay] ?? startISO, end: cal[t.startDay + t.days - 1] ?? cal[cal.length - 1] ?? startISO }
  }
  return out
}

/** 두 날짜 사이 달력 일수 (b − a) */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000)
}

// ───── .ics 내보내기 ─────

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** 공정마다 종일 일정 하나. 캘린더 앱에서 바로 가져오기 할 수 있다 */
export function toIcs(tasks: ScheduleTask[], startISO: string, homeName: string, stamp = new Date()): string {
  const dates = taskDates(tasks, startISO)
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const compact = (iso: string) => iso.replace(/-/g, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jibsa//schedule//KO', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEscape(`${homeName} 공정표`)}`]
  for (const t of tasks) {
    const d = dates[t.id]
    lines.push(
      'BEGIN:VEVENT',
      `UID:${t.id}-${compact(d.start)}@jibsa`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${compact(d.start)}`,
      // DTEND는 종일 일정에서 "다음 날"(배타적)
      `DTEND;VALUE=DATE:${compact(addDays(d.end, 1))}`,
      `SUMMARY:${icsEscape(`[${homeName}] ${t.name}`)}`,
      `DESCRIPTION:${icsEscape(`작업일 ${t.days}일\n${t.checklist.map((c) => `□ ${c}`).join('\n')}`)}`,
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  // RFC 5545: 줄 끝은 CRLF, 한 줄 75바이트 넘으면 접는다
  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

const utf8 = new TextEncoder()

/** 75바이트(UTF-8)마다 CRLF + 공백으로 접기. 한글은 글자당 3바이트라 꼭 필요하다 */
export function foldIcsLine(line: string): string {
  const parts: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const b = utf8.encode(ch).length
    const limit = parts.length ? 74 : 75
    if (bytes + b > limit) {
      parts.push(cur)
      cur = ''
      bytes = 0
    }
    cur += ch
    bytes += b
  }
  parts.push(cur)
  return parts.join('\r\n ')
}
