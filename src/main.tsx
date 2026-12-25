import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'
import { App } from './App.tsx'
import { hydrate } from './store.ts'
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx'
import { installPreloadErrorReload } from './lib/chunkReload.ts'

installPreloadErrorReload()
void hydrate()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary fullPage>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
