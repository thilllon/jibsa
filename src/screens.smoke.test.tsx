import { describe, expect, it } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createEmptyHome, useStore } from './store.ts'
import { createDemoHome } from './data/demo.ts'
import Overview from './screens/Overview.tsx'
import Photos from './screens/Photos.tsx'
import Plan from './screens/Plan.tsx'
import Spots from './screens/Spots.tsx'
import Catalog from './screens/Catalog.tsx'
import Iot from './screens/Iot.tsx'
import Budget from './screens/Budget.tsx'
import Schedule from './screens/Schedule.tsx'
import Settings from './screens/Settings.tsx'

// 서버 렌더에서 zustand는 초기 상태를 스냅숏으로 쓰므로 현재 상태를 보게 한다 (이 파일 안에서만)
const R = React as unknown as { useSyncExternalStore: typeof React.useSyncExternalStore }
const orig = R.useSyncExternalStore
R.useSyncExternalStore = (sub, get) => orig(sub, get, get)

// 3D는 WebGL 캔버스라 여기서 빼고, 나머지 앱 화면이 데모·빈 집에서 터지지 않는지 본다
const SCREENS: [string, React.ComponentType][] = [
  ['Overview', Overview],
  ['Photos', Photos],
  ['Plan', Plan],
  ['Spots', Spots],
  ['Catalog', Catalog],
  ['Iot', Iot],
  ['Budget', Budget],
  ['Schedule', Schedule],
  ['Settings', Settings],
]

describe.each([
  ['데모 집', createDemoHome],
  ['빈 집', createEmptyHome],
])('화면 렌더 스모크: %s', (_n, make) => {
  it.each(SCREENS)('%s', (_name, Screen) => {
    useStore.setState({ home: make(), selection: {}, ready: true })
    const html = renderToString(<Screen />)
    expect(html.length).toBeGreaterThan(0)
  })
})

// 선택한 자리의 인스펙터를 여는 화면들
describe('선택이 있는 데모 집', () => {
  it.each(SCREENS.filter(([n]) => ['Photos', 'Plan', 'Spots'].includes(n)))('%s', (_name, Screen) => {
    const home = createDemoHome()
    const spot = home.spots.find((s) => s.chosenProductId) ?? home.spots[0]
    const photo = home.photos.find((p) => p.roomId === spot.roomId) ?? home.photos[0]
    useStore.setState({ home, selection: { roomId: spot.roomId, spotId: spot.id, photoId: photo?.id }, ready: true })
    expect(renderToString(<Screen />)).toContain(spot.name)
  })
})
