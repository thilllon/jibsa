import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** 첫 화면(랜딩 포함)에 끌려오면 안 되는 무거운 의존성. 3D 화면과 AI 분석에서만 동적으로 불러온다 */
const LAZY_ONLY = /[\\/]node_modules[\\/](three|@react-three[\\/][^\\/]+|@anthropic-ai[\\/][^\\/]+)[\\/]/

/**
 * 빌드 검사: 진입 청크와 그 청크가 정적으로 import하는 청크(= index.html이 modulepreload하는 것)에
 * three·@react-three·@anthropic-ai 모듈이 들어 있으면 빌드를 실패시킨다.
 * 예전 manualChunks는 react·zustand·zod 같은 공용 모듈까지 three/anthropic 청크로 끌어가
 * 진입 청크가 두 청크를 정적으로 import하게 만들었다. 같은 일이 다시 생기지 않게 막는다.
 */
function lazyOnlyGuard(): Plugin {
  return {
    name: 'jibsa:lazy-only-guard',
    apply: 'build',
    generateBundle(_, bundle) {
      const seen = new Set<string>()
      const queue = Object.values(bundle).flatMap((c) => (c.type === 'chunk' && c.isEntry ? [c.fileName] : []))
      const offenders: string[] = []
      while (queue.length) {
        const name = queue.pop()!
        if (seen.has(name)) continue
        seen.add(name)
        const chunk = bundle[name]
        if (!chunk || chunk.type !== 'chunk') continue
        for (const id of chunk.moduleIds) if (LAZY_ONLY.test(id)) offenders.push(`${name}: ${id}`)
        queue.push(...chunk.imports)
      }
      if (offenders.length) {
        this.error(`첫 화면 번들에 지연 로드 전용 모듈이 들어갔어요 (${offenders.length}개):\n${offenders.slice(0, 10).join('\n')}`)
      }
    },
  }
}

// 개발은 localhost 전용. 사진·키는 브라우저 밖으로 나가지 않는다(AI 분석을 켠 경우 Anthropic API로만).
export default defineConfig({
  plugins: [react(), tailwindcss(), lazyOnlyGuard()],
  server: { host: '127.0.0.1', port: 5400, strictPort: true },
  preview: { host: '127.0.0.1', port: 5401, strictPort: true },
  build: {
    // 청크는 동적 import 경계에 맡긴다(manualChunks 없음). 3D 화면 청크만 three를 품어 1MB 가까이 되므로 한도를 그 위로 둔다.
    // 첫 화면에 무거운 모듈이 끌려오는지는 lazyOnlyGuard가 따로 막는다.
    chunkSizeWarningLimit: 1100,
  },
  test: { environment: 'node' },
})
