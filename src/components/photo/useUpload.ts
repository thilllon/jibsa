import { useCallback, useState } from 'react'
import type { Id, Photo } from '../../types.ts'
import { importPhotos, type ImportResult } from '../../lib/photos.ts'

export interface UploadState {
  busy: boolean
  done: number
  total: number
  failed: ImportResult['failed']
}

/** 사진 올리기 + 진행률 + 실패 목록 */
export function useUpload(onAdded?: (photos: Photo[]) => void) {
  const [state, setState] = useState<UploadState>({ busy: false, done: 0, total: 0, failed: [] })

  const upload = useCallback(
    async (files: File[] | FileList | null | undefined, roomId?: Id) => {
      const list = files ? Array.from(files) : []
      if (!list.length) return
      setState({ busy: true, done: 0, total: list.length, failed: [] })
      const res = await importPhotos(list, { roomId, onProgress: (done, total) => setState((s) => ({ ...s, done, total })) })
      setState({ busy: false, done: res.added.length, total: list.length, failed: res.failed })
      if (res.added.length) onAdded?.(res.added)
    },
    [onAdded],
  )

  const dismiss = useCallback(() => setState((s) => ({ ...s, failed: [] })), [])
  return { ...state, upload, dismiss }
}
