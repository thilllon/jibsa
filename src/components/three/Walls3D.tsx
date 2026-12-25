import { useMemo } from 'react'
import { MeshStandardMaterial } from 'three'
import type { Home } from '../../types.ts'
import { wallColor } from './colors.ts'
import { pieceTransform, splitWall, wallYaw, type Wall, type WallOpening } from './walls.ts'
import { S } from './viewStore.ts'

/** 벽 조각 + 창 유리·창틀 + 문짝. 벽 양면은 각 방의 벽 마감색 */

const POCHE = '#4a5256' // 단면(잘린 윗면) 색
const FRAME = '#e9e6df'
const DOOR = '#e6dccb'

const matCache = new Map<string, MeshStandardMaterial>()
function mat(color: string, rough = 0.9): MeshStandardMaterial {
  const key = `${color}|${rough}`
  let m = matCache.get(key)
  if (!m) {
    m = new MeshStandardMaterial({ color, roughness: rough })
    matCache.set(key, m)
  }
  return m
}

const glassMat = new MeshStandardMaterial({ color: '#cfe6ef', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false })

export function Walls3D({ home, walls, cut, shadows }: { home: Home; walls: Wall[]; cut: number; shadows: boolean }) {
  const roomById = useMemo(() => new Map(home.rooms.map((r) => [r.id, r])), [home.rooms])
  return (
    <group>
      {walls.map((w) => {
        const front = wallColor(home, w.front ? roomById.get(w.front) : undefined)
        const back = wallColor(home, w.back ? roomById.get(w.back) : undefined)
        // 외벽 바깥면은 외장 색
        const outside = '#d9d3c7'
        const fm = mat(w.front ? front : outside)
        const bm = mat(w.back ? back : outside)
        const cutTop = cut < w.height
        const top = mat(cutTop ? POCHE : '#e4dfd5')
        const side = mat('#e4dfd5')
        // BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z. 로컬 +z = 벽 normal = front 방 쪽
        const materials = [side, side, top, side, fm, bm]
        const pieces = splitWall(w.length, w.height, w.openings, cut)
        return (
          <group key={w.id}>
            {pieces.map((p, i) => {
              const t = pieceTransform(w, p, S)
              return (
                <mesh key={i} position={t.position} rotation-y={wallYaw(w)} material={materials} castShadow={shadows} receiveShadow={shadows}>
                  <boxGeometry args={t.size} />
                </mesh>
              )
            })}
            {w.openings.map((o) => (
              <OpeningModel key={o.id} wall={w} o={o} cut={cut} />
            ))}
          </group>
        )
      })}
    </group>
  )
}

/** 개구부 하나: 창은 유리+틀, 미닫이는 유리문 두 짝, 여닫이는 열린 문짝 */
function OpeningModel({ wall, o, cut }: { wall: Wall; o: WallOpening; cut: number }) {
  const yaw = wallYaw(wall)
  const mid = (o.start + o.end) / 2
  const cx = wall.a.x + wall.dir.x * mid + wall.normal.x * wall.shift
  const cz = wall.a.y + wall.dir.y * mid + wall.normal.y * wall.shift
  const width = (o.end - o.start) * S
  const top = Math.min(o.head, cut)
  if (top <= o.sill + 1) return null
  const h = (top - o.sill) * S
  const y = ((o.sill + top) / 2) * S
  const t = wall.thickness * S

  if (o.kind === 'window') {
    const f = 0.04
    return (
      <group position={[cx * S, y, cz * S]} rotation-y={yaw}>
        <mesh material={glassMat}>
          <boxGeometry args={[width, h, 0.012]} />
        </mesh>
        {/* 창틀 */}
        <mesh position={[0, -h / 2 + f / 2, 0]} material={mat(FRAME, 0.5)}>
          <boxGeometry args={[width, f, t + 0.01]} />
        </mesh>
        {o.head <= cut && (
          <mesh position={[0, h / 2 - f / 2, 0]} material={mat(FRAME, 0.5)}>
            <boxGeometry args={[width, f, t * 0.6]} />
          </mesh>
        )}
        {[-1, 0, 1].map((k) => (
          <mesh key={k} position={[(k * (width - f)) / 2, 0, 0]} material={mat(FRAME, 0.5)}>
            <boxGeometry args={[k === 0 ? f * 0.6 : f, h, t * 0.6]} />
          </mesh>
        ))}
      </group>
    )
  }

  if (o.kind === 'sliding-door') {
    const pw = width * 0.52
    return (
      <group position={[cx * S, y, cz * S]} rotation-y={yaw}>
        {[-1, 1].map((k) => (
          // 오른쪽 짝은 반쯤 열어 둔다
          <group key={k} position={[k < 0 ? -(width / 2 - pw / 2) : width / 2 - pw / 2 - width * 0.3, 0, k * 0.02]}>
            <mesh material={glassMat}>
              <boxGeometry args={[pw, h, 0.01]} />
            </mesh>
            {[-1, 1].map((e) => (
              <mesh key={e} position={[(e * (pw - 0.03)) / 2, 0, 0]} material={mat('#8d9296', 0.4)}>
                <boxGeometry args={[0.03, h, 0.03]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    )
  }

  if (o.kind === 'door') {
    // 시작 쪽 경첩, normal(앞 방) 쪽으로 75° 열림
    const hingeT = o.start + 2
    const hx = wall.a.x + wall.dir.x * hingeT + wall.normal.x * wall.shift
    const hz = wall.a.y + wall.dir.y * hingeT + wall.normal.y * wall.shift
    // 로컬 +z(=normal)로 열리려면 Y 회전은 음수
    const swing = (wall.front ? -1 : 1) * ((75 * Math.PI) / 180)
    const leafW = width - 0.04
    const leafH = (Math.min(o.head - 1, cut) - 0) * S
    if (leafH <= 0) return null
    return (
      <group position={[hx * S, 0, hz * S]} rotation-y={yaw}>
        <group rotation-y={swing}>
          <mesh position={[leafW / 2, leafH / 2, 0]} material={mat(DOOR, 0.6)} castShadow>
            <boxGeometry args={[leafW, leafH, 0.04]} />
          </mesh>
          {cut > 105 && (
            <mesh position={[leafW - 0.08, 1.0, 0.035]} material={mat('#9a9ea2', 0.3)}>
              <boxGeometry args={[0.12, 0.02, 0.03]} />
            </mesh>
          )}
        </group>
      </group>
    )
  }
  return null
}
