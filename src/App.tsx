import { Suspense, type ComponentType } from 'react'
import { href, useRoute } from './lib/router.ts'
import { lazyWithReload } from './lib/chunkReload.ts'
import { useStore } from './store.ts'
import { cx } from './components/ui.tsx'
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx'
import { SaveStatusBanner } from './components/SaveStatusBanner.tsx'
import { GITHUB_URL } from './components/landing/scroll.ts'

const Landing = lazyWithReload(() => import('./screens/Landing.tsx'))
const Docs = lazyWithReload(() => import('./screens/Docs.tsx'))
const Overview = lazyWithReload(() => import('./screens/Overview.tsx'))
const Photos = lazyWithReload(() => import('./screens/Photos.tsx'))
const Plan = lazyWithReload(() => import('./screens/Plan.tsx'))
const ThreeD = lazyWithReload(() => import('./screens/ThreeD.tsx'))
const Spots = lazyWithReload(() => import('./screens/Spots.tsx'))
const Catalog = lazyWithReload(() => import('./screens/Catalog.tsx'))
const Iot = lazyWithReload(() => import('./screens/Iot.tsx'))
const Budget = lazyWithReload(() => import('./screens/Budget.tsx'))
const Schedule = lazyWithReload(() => import('./screens/Schedule.tsx'))
const Settings = lazyWithReload(() => import('./screens/Settings.tsx'))

/** 앱 안 화면들. 순서 = 작업 흐름(사진 → 도면 → 자리 → IoT → 돈·일정) */
export const APP_NAV: { path: string; label: string; icon: string; screen: ComponentType; wide?: boolean }[] = [
  { path: '/app', label: '한눈에', icon: '🏠', screen: Overview },
  { path: '/app/photos', label: '사진', icon: '📷', screen: Photos, wide: true },
  { path: '/app/plan', label: '평면도', icon: '📐', screen: Plan, wide: true },
  { path: '/app/3d', label: '3D', icon: '🧊', screen: ThreeD, wide: true },
  { path: '/app/spots', label: '자리별 제품', icon: '📍', screen: Spots, wide: true },
  { path: '/app/catalog', label: '카탈로그', icon: '🛒', screen: Catalog },
  { path: '/app/iot', label: 'IoT', icon: '📡', screen: Iot, wide: true },
  { path: '/app/budget', label: '견적', icon: '🧾', screen: Budget },
  { path: '/app/schedule', label: '공정표', icon: '🗓️', screen: Schedule, wide: true },
  { path: '/app/settings', label: '설정', icon: '⚙️', screen: Settings },
]

function Loading() {
  return <div className="p-10 text-sm text-ink-3">불러오는 중…</div>
}

export function App() {
  const route = useRoute()

  if (route === '/' || route === '') {
    return (
      <AppErrorBoundary key="landing" fullPage>
        <Suspense fallback={<Loading />}>
          <Landing />
        </Suspense>
      </AppErrorBoundary>
    )
  }
  if (route.startsWith('/docs')) {
    return (
      <AppErrorBoundary key="docs" fullPage>
        <Suspense fallback={<Loading />}>
          <Docs />
        </Suspense>
      </AppErrorBoundary>
    )
  }
  return <AppShell route={route} />
}

function AppShell({ route }: { route: string }) {
  const ready = useStore((s) => s.ready)
  const homeName = useStore((s) => s.home.name)
  const item = [...APP_NAV].sort((a, b) => b.path.length - a.path.length).find((n) => route === n.path || route.startsWith(n.path + '/')) ?? APP_NAV[0]
  const Screen = item.screen

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="sticky top-0 z-30 flex shrink-0 flex-col border-line bg-paper/95 backdrop-blur md:h-dvh md:w-52 md:border-r">
        <a href={href('/')} className="flex items-center gap-2 px-4 pt-4 pb-3">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
          <span className="text-[17px] font-bold tracking-tight">집사</span>
          <span className="font-mono text-[11px] text-ink-3">jibsa</span>
        </a>
        <div className="hidden truncate px-4 pb-3 text-[12px] text-ink-3 md:block" title={homeName}>
          {homeName}
        </div>
        <nav className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible">
          {APP_NAV.map((n) => (
            <a
              key={n.path}
              href={href(n.path)}
              aria-current={n === item ? 'page' : undefined}
              className={cx(
                'flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                n === item ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-sunken',
              )}
            >
              <span aria-hidden className="text-[15px]">
                {n.icon}
              </span>
              {n.label}
            </a>
          ))}
        </nav>
        <div className="mt-auto hidden px-4 pb-4 text-[11.5px] leading-relaxed text-ink-3 md:block">
          모든 데이터는 이 브라우저에만 저장됩니다.
          <br />
          <a className="underline" href={href('/docs')}>
            문서
          </a>{' '}
          ·{' '}
          <a className="underline" href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </aside>
      <main className={cx('min-w-0 flex-1 px-4 py-5 md:px-7', !item.wide && 'max-w-5xl')}>
        {/* 저장 실패·복구 안내. 화면 오류 경계 밖에 두어 화면이 죽어도 보인다. 문제가 없으면 비어서 자리를 차지하지 않는다 */}
        <div className="mb-4 empty:hidden">
          <SaveStatusBanner />
        </div>
        {ready ? (
          // 화면을 옮기면 key가 바뀌어 오류 상태가 풀린다. 사이드바는 살아 있어 다른 화면으로 갈 수 있다
          <AppErrorBoundary key={item.path}>
            <Suspense fallback={<Loading />}>
              <Screen />
            </Suspense>
          </AppErrorBoundary>
        ) : (
          <Loading />
        )}
      </main>
    </div>
  )
}
