/** 문자열을 파일로 내려받기 (서버 없이 브라우저에서) */
export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 다운로드가 시작된 뒤에 해제
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 파일 이름에 못 쓰는 글자 제거 */
export function safeFileName(s: string): string {
  return s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'jibsa'
}
