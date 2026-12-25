import type { Capability, HaDomain, Mount, ProductCategory, RoomKind, Spot, Trade, Transport } from '../types.ts'

/** 화면에 보이는 한국어 이름. 한 곳에서만 관리한다. */

export const ROOM_KIND_LABEL: Record<RoomKind, string> = {
  living: '거실',
  kitchen: '주방',
  dining: '식당',
  bedroom: '침실',
  bathroom: '욕실',
  entrance: '현관',
  balcony: '발코니',
  dressroom: '드레스룸',
  study: '서재·작은방',
  utility: '다용도실',
  hallway: '복도',
  other: '기타',
}

export type CategoryGroup = 'finish' | 'furniture' | 'fixture' | 'iot'

export const CATEGORY_INFO: Record<ProductCategory, { label: string; group: CategoryGroup; emoji: string }> = {
  flooring: { label: '바닥재', group: 'finish', emoji: '🪵' },
  wallpaper: { label: '벽지', group: 'finish', emoji: '🧻' },
  paint: { label: '페인트', group: 'finish', emoji: '🎨' },
  tile: { label: '타일', group: 'finish', emoji: '🔲' },
  ceiling: { label: '천장재', group: 'finish', emoji: '⬜' },
  molding: { label: '몰딩·걸레받이', group: 'finish', emoji: '📏' },
  sofa: { label: '소파', group: 'furniture', emoji: '🛋️' },
  table: { label: '테이블', group: 'furniture', emoji: '🪑' },
  chair: { label: '의자', group: 'furniture', emoji: '💺' },
  bed: { label: '침대', group: 'furniture', emoji: '🛏️' },
  storage: { label: '수납장', group: 'furniture', emoji: '🗄️' },
  desk: { label: '책상', group: 'furniture', emoji: '🖥️' },
  shelf: { label: '선반·책장', group: 'furniture', emoji: '📚' },
  rug: { label: '러그', group: 'furniture', emoji: '🟫' },
  curtain: { label: '커튼', group: 'furniture', emoji: '🪟' },
  decor: { label: '소품·식물', group: 'furniture', emoji: '🪴' },
  'kitchen-cabinet': { label: '주방가구', group: 'fixture', emoji: '🍳' },
  'built-in': { label: '붙박이장', group: 'fixture', emoji: '🚪' },
  sink: { label: '세면대·싱크', group: 'fixture', emoji: '🚰' },
  faucet: { label: '수전', group: 'fixture', emoji: '🚿' },
  toilet: { label: '양변기', group: 'fixture', emoji: '🚽' },
  shower: { label: '샤워·욕조', group: 'fixture', emoji: '🛁' },
  appliance: { label: '가전', group: 'fixture', emoji: '🧊' },
  lighting: { label: '조명', group: 'iot', emoji: '💡' },
  switch: { label: '스위치', group: 'iot', emoji: '🔘' },
  outlet: { label: '콘센트·플러그', group: 'iot', emoji: '🔌' },
  sensor: { label: '센서', group: 'iot', emoji: '📡' },
  hub: { label: '허브·브리지', group: 'iot', emoji: '🧠' },
  lock: { label: '도어록', group: 'iot', emoji: '🔒' },
  blind: { label: '전동 블라인드', group: 'iot', emoji: '🎚️' },
  climate: { label: '냉난방·공조', group: 'iot', emoji: '🌡️' },
  speaker: { label: '스피커', group: 'iot', emoji: '🔊' },
  camera: { label: '카메라·인터폰', group: 'iot', emoji: '📷' },
  network: { label: '네트워크', group: 'iot', emoji: '📶' },
  robot: { label: '로봇청소기', group: 'iot', emoji: '🤖' },
}

export const CATEGORY_GROUP_LABEL: Record<CategoryGroup, string> = {
  finish: '마감',
  furniture: '가구·패브릭',
  fixture: '붙박이·설비',
  iot: '조명·IoT',
}

export const CAPABILITY_LABEL: Record<Capability, string> = {
  onoff: '켜기/끄기',
  brightness: '밝기',
  colorTemp: '색온도',
  color: '색',
  motion: '움직임',
  occupancy: '재실',
  contact: '열림 감지',
  temperature: '온도',
  humidity: '습도',
  illuminance: '조도',
  co2: 'CO₂',
  pm25: '미세먼지',
  leak: '누수',
  smoke: '연기',
  lock: '잠금',
  cover: '열림 %',
  thermostat: '목표 온도',
  power: '전력',
  button: '버튼',
  camera: '영상',
  media: '미디어',
  vacuum: '청소',
  fan: '팬',
}

export const TRANSPORT_LABEL: Record<Transport, string> = {
  thread: 'Thread',
  zigbee: 'Zigbee',
  zwave: 'Z-Wave',
  wifi: 'Wi-Fi',
  ble: 'Bluetooth LE',
  ir: '적외선(IR)',
  ethernet: '유선 LAN',
  rf433: 'RF 433MHz',
}

export const HA_DOMAIN_LABEL: Record<HaDomain, string> = {
  light: '조명',
  switch: '스위치',
  sensor: '센서',
  binary_sensor: '감지 센서',
  climate: '공조',
  cover: '커버(블라인드)',
  lock: '잠금',
  media_player: '미디어',
  fan: '팬',
  camera: '카메라',
  vacuum: '청소기',
  button: '버튼',
}

export const MOUNT_LABEL: Record<Mount, string> = {
  floor: '바닥',
  wall: '벽',
  ceiling: '천장',
  counter: '상판',
}

export const SPOT_STATUS_LABEL: Record<Spot['status'], string> = {
  idea: '아이디어',
  deciding: '비교 중',
  decided: '결정',
  ordered: '주문',
  installed: '설치 완료',
}

export const TRADE_LABEL: Record<Trade, string> = {
  demolition: '철거',
  plumbing: '설비(배관)',
  electrical: '전기·통신',
  carpentry: '목공',
  tile: '타일',
  paint: '도장',
  wallpaper: '도배',
  flooring: '바닥',
  kitchen: '주방·욕실 설치',
  furniture: '가구 반입',
  iot: 'IoT 세팅',
  cleaning: '입주 청소',
}
