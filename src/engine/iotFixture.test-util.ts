import type { Home, IotSpec, Product, ProductCategory, Room, Spot } from '../types.ts'

/** 테스트용 집 만들기 도우미 (기본 카탈로그에 기대지 않도록 제품을 home.products에 넣는다) */

export function room(id: string, name: string, kind: Room['kind'], x0: number, y0: number, x1: number, y1: number): Room {
  return {
    id,
    name,
    kind,
    points: [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ],
    ceilingHeight: 230,
    finishes: {},
  }
}

export function product(id: string, category: ProductCategory, iot: Partial<IotSpec> & Pick<IotSpec, 'capabilities'>, name = id): Product {
  return {
    id,
    name,
    category,
    price: 10000,
    dims: { w: 10, d: 10, h: 10 },
    color: '#ccc',
    tags: [],
    source: 'user',
    iot: { transports: ['zigbee'], matter: false, role: 'endpoint', power: 'battery', localControl: true, ...iot },
  }
}

export function spot(id: string, roomId: string, name: string, productId: string, x: number, y: number, category: ProductCategory = 'sensor'): Spot {
  return {
    id,
    roomId,
    name,
    category,
    position: { x, y },
    rotation: 0,
    elevation: 0,
    mount: 'ceiling',
    candidates: [productId],
    chosenProductId: productId,
    quantity: 1,
    anchors: [],
    status: 'decided',
  }
}

export function home(partial: Partial<Home>): Home {
  return {
    id: 'h',
    name: '테스트',
    areaM2: 84,
    rooms: [],
    openings: [],
    spots: [],
    products: [],
    photos: [],
    automations: [],
    scenes: [],
    settings: { aiModel: 'x', budget: 0, lat: 37.5665, lng: 126.978 },
    createdAt: '',
    updatedAt: '',
    version: 1,
    ...partial,
  }
}

/** 복도 모션 → 복도 조명 같은 기본 세트 */
export function basicHome(extra: Partial<Home> = {}): Home {
  return home({
    rooms: [room('r_hall', '복도', 'hallway', 0, 0, 300, 100), room('r_living', '거실', 'living', 0, 100, 500, 500)],
    products: [
      product('p_motion', 'sensor', { capabilities: ['motion', 'illuminance'], haDomain: 'binary_sensor' }),
      product('p_light', 'lighting', { capabilities: ['onoff', 'brightness', 'colorTemp'], haDomain: 'light', power: 'hardwired', transports: ['zigbee'] }),
      product('p_hub', 'hub', { capabilities: [], role: 'hub', provides: ['zigbee', 'thread'], matter: true, power: 'mains', transports: ['ethernet', 'zigbee', 'thread'] }),
      product('p_blind', 'blind', { capabilities: ['cover'], haDomain: 'cover', power: 'mains' }),
      product('p_co2', 'sensor', { capabilities: ['co2', 'temperature', 'humidity'], haDomain: 'sensor', power: 'usb', transports: ['wifi'] }),
      product('p_btn', 'switch', { capabilities: ['button'], haDomain: 'button' }),
    ],
    spots: [
      spot('s_motion', 'r_hall', '복도 모션 센서', 'p_motion', 100, 50),
      spot('s_light', 'r_hall', '복도 조명', 'p_light', 150, 50, 'lighting'),
      spot('s_hub', 'r_living', '거실 허브', 'p_hub', 200, 300, 'hub'),
      spot('s_living', 'r_living', '거실 조명', 'p_light', 250, 300, 'lighting'),
      spot('s_blind', 'r_living', '거실 블라인드', 'p_blind', 250, 480, 'blind'),
      spot('s_co2', 'r_living', '거실 공기 센서', 'p_co2', 50, 300),
      spot('s_btn', 'r_living', '거실 버튼', 'p_btn', 60, 300, 'switch'),
    ],
    ...extra,
  })
}
