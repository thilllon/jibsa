import { describe, expect, it, beforeEach } from 'vitest'
import React from 'react'
import { renderToString as rts } from 'react-dom/server'
import type { Product, Spot } from '../../types.ts'
import { createEmptyHome, useStore } from '../../store.ts'
import { createDemoHome } from '../../data/demo.ts'
import Spots from '../../screens/Spots.tsx'
import Catalog from '../../screens/Catalog.tsx'
import { SpotInspector } from '../SpotInspector.tsx'
import { ProductThumb } from '../ProductThumb.tsx'
import { CandidateCards } from './CandidateCompare.tsx'

// 서버 렌더로 화면이 빈 집·채운 집 모두에서 터지지 않는지만 본다 (모달·포털은 열리지 않은 상태)

const sofa: Product = {
  id: 'u_sofa',
  name: '테스트 소파',
  category: 'sofa',
  price: 900_000,
  dims: { w: 220, d: 95, h: 80 },
  color: '#a08060',
  tags: ['모던'],
  source: 'user',
}
const bulb: Product = {
  id: 'u_bulb',
  name: '테스트 전구',
  category: 'lighting',
  price: 25_000,
  dims: { w: 6, d: 6, h: 11 },
  color: '#ffeeaa',
  tags: [],
  source: 'user',
  imageUrl: 'https://example.com/x.jpg',
  iot: { transports: ['thread'], matter: true, role: 'endpoint', power: 'mains', capabilities: ['onoff'], localControl: true, needsNeutral: true },
}

function spot(over: Partial<Spot>): Spot {
  return {
    id: 's',
    roomId: 'r_living',
    name: '자리',
    category: 'sofa',
    position: { x: 580, y: 600 },
    rotation: 0,
    elevation: 0,
    mount: 'floor',
    candidates: [],
    quantity: 1,
    anchors: [],
    status: 'idea',
    ...over,
  }
}

// 서버 렌더에서 zustand는 스토어 '초기' 상태를 스냅숏으로 쓰므로, 테스트에서는 현재 상태를 보게 한다
const R = React as unknown as { useSyncExternalStore: typeof React.useSyncExternalStore }
const origUSES = R.useSyncExternalStore
R.useSyncExternalStore = (sub, get) => origUSES(sub, get, get)

// 텍스트 사이 <!-- --> 표시를 빼고 비교
const renderToString = (el: React.ReactElement) => rts(el).replaceAll('<!-- -->', '')

describe('렌더 스모크', () => {
  beforeEach(() => useStore.setState({ home: createEmptyHome(), selection: {}, ready: true }))

  it('빈 집', () => {
    expect(renderToString(<Spots />)).toContain('아직 방이 없어요')
    expect(renderToString(<Catalog />)).toContain('카탈로그')
    expect(renderToString(<SpotInspector spotId="nope" onClose={() => {}} />)).toContain('찾을 수 없어요')
  })

  it('방은 있고 자리는 없음', () => {
    // 데모 집은 자리가 채워져 있으므로 자리만 비운다
    useStore.setState({ home: { ...createDemoHome(), spots: [] } })
    expect(renderToString(<Spots />)).toContain('아직 자리가 없어요')
  })

  it('자리·후보·결정이 있는 집 + 열린 패널', () => {
    const home = createDemoHome()
    home.products = [sofa, bulb]
    home.spots = [
      spot({ id: 's1', name: '거실 소파', candidates: ['u_sofa'], chosenProductId: 'u_sofa', status: 'decided' }),
      spot({ id: 's2', name: '겹친 테이블', category: 'table', candidates: ['u_sofa'], chosenProductId: 'u_sofa', position: { x: 600, y: 610 } }),
      spot({ id: 's3', name: '천장등', category: 'lighting', mount: 'ceiling', candidates: ['u_bulb', 'gone'], quantity: 4, roomId: 'missing-room' }),
    ]
    useStore.setState({ home, selection: { spotId: 's1' } })
    const html = renderToString(<Spots />)
    expect(html).toContain('거실 소파')
    expect(html).toContain('방 없음')
    const insp = renderToString(<SpotInspector spotId="s1" onClose={() => {}} />)
    expect(insp).toContain('결정 취소')
    expect(insp).toContain('겹친 테이블')
    const insp3 = renderToString(<SpotInspector spotId="s3" />)
    expect(insp3).toContain('지워진 제품 1개')
    expect(insp3).toContain('이걸로 결정')
    expect(insp3).toContain('× 4개')
    expect(renderToString(<Catalog />)).toContain('테스트 전구')
  })

  it('썸네일: 이미지/생성형', () => {
    expect(renderToString(<ProductThumb product={bulb} />)).toContain('no-referrer')
    expect(renderToString(<ProductThumb product={sofa} size="lg" />)).toContain('🛋️')
  })

  it('판매처 링크는 http(s)만 href로 쓴다', () => {
    const actions = { onChoose: () => {}, onUnchoose: () => {}, onRemove: () => {} }
    const bad = { ...sofa, id: 'bad', url: 'javascript:alert(1)' }
    const good = { ...sofa, id: 'good', url: 'https://example.com/sofa' }
    const html = renderToString(<CandidateCards spot={spot({ candidates: ['bad', 'good'] })} products={[bad, good]} actions={actions} />)
    expect(html).not.toContain('javascript:')
    expect(html).toContain('href="https://example.com/sofa"')
  })
})
