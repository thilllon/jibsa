import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { Id, Opening, ProductCategory, Vec2 } from '../../types.ts'
import { useAllProducts, useStore } from '../../store.ts'
import { dist, edge } from '../../lib/util.ts'
import { cx } from '../ui.tsx'
import { HIT_PX, MARKER_PX, OPENING_DEFAULTS, SNAP_GRID, isTypingTarget, type Layers, type Tool } from './constants.ts'
import {
  angleFromHandle,
  clampOpeningOffset,
  constrainAngle,
  constrainToRooms,
  fitCamera,
  hitTest,
  homeBounds,
  isValidPolygon,
  nearestEdge,
  normalizeDeg,
  projectOnSegment,
  rectFromCorners,
  roomAt,
  screenToPlan,
  snapPoint,
  snapToFeatures,
  snapValue,
  translatePoints,
  zoomAt,
  type Camera,
  type HitScene,
  type SnapResult,
} from './geometry.ts'
import { Dimensions, GridLayer, Openings, RoomFills, RoomLabels, Walls } from './layers.tsx'
import { SpotsLayer, buildSpotView, visibleSpot, type SpotView } from './spots.tsx'
import { SelectionOverlay, ToolOverlay, type ToolPreview } from './overlays.tsx'
import { SpotCategoryPopover } from './SpotCategoryPopover.tsx'
import { useCamera, useElementSize } from './useCamera.ts'
import * as act from './actions.ts'
import { redo, undo } from './history.ts'
import { ZoomControls } from './ZoomControls.tsx'

type Gesture =
  | { kind: 'pan'; id: number; start: Vec2; cam: Camera; moved: boolean; click?: { type: 'room'; roomId: Id } }
  | { kind: 'spot'; id: number; spotId: Id; grab: Vec2; start: Vec2; moved: boolean }
  | { kind: 'rotate'; id: number; spotId: Id }
  | { kind: 'vertex'; id: number; roomId: Id; index: number; moved: boolean }
  | { kind: 'room'; id: number; roomId: Id; startPlan: Vec2; start: Vec2; moved: boolean }
  | { kind: 'opening'; id: number; openingId: Id; start: Vec2; moved: boolean }
  | { kind: 'rect'; id: number; start: Vec2 }
  /** 터치에서 그리기 도구 누름. 두 번째 손가락(핀치)이 오지 않고 손을 떼야 반영한다 */
  | { kind: 'tap'; id: number; start: Vec2; alt: boolean; shift: boolean; moved: boolean }
  | { kind: 'pinch'; a: number; b: number; startDist: number; startMid: Vec2; cam: Camera }

/** 끌고 있는 동안만 쓰는 화면용 덮어쓰기. 놓을 때 스토어에 한 번 반영한다 */
interface DragPreview {
  spot?: { id: Id; position?: Vec2; rotation?: number }
  room?: { id: Id; points: Vec2[]; dx?: number; dy?: number }
  opening?: { id: Id; offset: number }
}

const DRAG_PX = 3

export interface PlanCanvasProps {
  tool: Tool
  setTool: (t: Tool) => void
  layers: Layers
  openingId?: Id
  setOpeningId: (id?: Id) => void
  /** 바뀌면 화면 맞춤 */
  fitNonce: number
  /** 이 방으로 화면 이동 */
  focusRoomId?: { id: Id; n: number }
}

export function PlanCanvas({ tool, setTool, layers, openingId, setOpeningId, fitNonce, focusRoomId }: PlanCanvasProps) {
  const homeId = useStore((s) => s.home.id)
  const rooms = useStore((s) => s.home.rooms)
  const openings = useStore((s) => s.home.openings)
  const spots = useStore((s) => s.home.spots)
  const selection = useStore((s) => s.selection)
  const select = useStore((s) => s.select)
  const products = useAllProducts()

  const { ref: boxRef, size } = useElementSize<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const { cam, camRef, setCam, animateTo } = useCamera({ x: 40, y: 40, k: 0.6 })
  const k = cam.k

  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, Vec2>())
  const [drag, setDragState] = useState<DragPreview | null>(null)
  const [rectDraft, setRectDraftState] = useState<{ a: Vec2; b: Vec2 } | null>(null)
  // 놓는 순간에는 마지막 렌더보다 최신 값이 필요해서 ref에도 둔다
  const dragRef = useRef<DragPreview | null>(null)
  const rectRef = useRef<{ a: Vec2; b: Vec2 } | null>(null)
  const setDrag = (d: DragPreview | null) => {
    dragRef.current = d
    setDragState(d)
  }
  const setRectDraft = (r: { a: Vec2; b: Vec2 } | null) => {
    rectRef.current = r
    setRectDraftState(r)
  }
  const [poly, setPoly] = useState<Vec2[]>([])
  const [hover, setHover] = useState<SnapResult | undefined>()
  const [hoverPlan, setHoverPlan] = useState<Vec2 | undefined>()
  const [measure, setMeasure] = useState<{ a: Vec2; b: Vec2; fixed: boolean } | null>(null)
  const [popover, setPopover] = useState<{ x: number; y: number; roomId: Id; position: Vec2 } | null>(null)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [panning, setPanning] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flash = useCallback((msg: string) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2200)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // ───── 화면 맞춤 ─────
  const fit = useCallback(
    (animate: boolean) => {
      if (!size.w || !size.h) return
      const { rooms: rs, spots: ss } = useStore.getState().home
      const b = homeBounds(rs, ss) ?? { minX: 0, minY: 0, maxX: 1000, maxY: 800 }
      const pad = size.w < 500 ? 28 : 56
      const target = fitCamera({ minX: b.minX - 20, minY: b.minY - 20, maxX: b.maxX + 20, maxY: b.maxY + 20 }, size.w, size.h, pad)
      if (animate) animateTo(target)
      else setCam(target)
    },
    [size.w, size.h, animateTo, setCam],
  )

  const fittedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!size.w || !size.h) return
    if (fittedFor.current === homeId) return
    fittedFor.current = homeId
    fit(false)
  }, [homeId, size.w, size.h, fit])

  const firstNonce = useRef(fitNonce)
  useEffect(() => {
    if (fitNonce !== firstNonce.current) fit(true)
  }, [fitNonce, fit])

  const focusedN = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!focusRoomId || !size.w || focusedN.current === focusRoomId.n) return
    focusedN.current = focusRoomId.n
    const r = useStore.getState().home.rooms.find((x) => x.id === focusRoomId.id)
    const b = r && homeBounds([r])
    if (!b) return
    const target = fitCamera({ minX: b.minX - 80, minY: b.minY - 80, maxX: b.maxX + 80, maxY: b.maxY + 80 }, size.w, size.h, 40)
    // 너무 확대되지 않게
    animateTo({ ...target, ...(target.k > camRef.current.k * 2.5 ? fitCameraClamp(target, camRef.current.k * 2.5, size) : {}) })
  }, [focusRoomId, size, animateTo, camRef])

  // 도구가 바뀌면 그리던 것 정리
  useEffect(() => {
    setPoly([])
    setRectDraft(null)
    setMeasure(null)
    setHover(undefined)
    setPopover(null)
  }, [tool])

  // ───── 화면용 데이터 ─────
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const views = useMemo(() => spots.map((s) => buildSpotView(s, s.chosenProductId ? productMap.get(s.chosenProductId) : undefined)), [spots, productMap])
  const visibleViews = useMemo(() => views.filter((v) => visibleSpot(v, layers)), [views, layers])

  const effRooms = useMemo(() => {
    if (!drag?.room) return rooms
    return rooms.map((r) => (r.id === drag.room!.id ? { ...r, points: drag.room!.points } : r))
  }, [rooms, drag?.room])

  const effOpenings = useMemo(() => {
    if (!drag?.opening) return openings
    return openings.map((o) => (o.id === drag.opening!.id ? { ...o, offset: drag.opening!.offset } : o))
  }, [openings, drag?.opening])

  const effViews = useMemo(() => {
    const sp = drag?.spot
    const rm = drag?.room
    if (!sp && !(rm && rm.dx !== undefined)) return visibleViews
    return visibleViews.map((v) => {
      if (sp && v.spot.id === sp.id) return { ...v, spot: { ...v.spot, position: sp.position ?? v.spot.position, rotation: sp.rotation ?? v.spot.rotation } }
      if (rm && rm.dx !== undefined && v.spot.roomId === rm.id)
        return { ...v, spot: { ...v.spot, position: { x: v.spot.position.x + rm.dx, y: v.spot.position.y + (rm.dy ?? 0) } } }
      return v
    })
  }, [visibleViews, drag?.spot, drag?.room])

  const selSpotView = effViews.find((v) => v.spot.id === selection.spotId) ?? undefined
  const selOpening = effOpenings.find((o) => o.id === openingId)
  const selRoom = effRooms.find((r) => r.id === (selOpening ? undefined : selection.roomId))
  const roomEditable = !!selRoom && !selection.spotId && !selOpening

  const hitScene = (): HitScene => ({
    rooms: effRooms,
    openings: effOpenings,
    spots: effViews.map((v) => ({ spot: v.spot, shape: v.shape, w: v.w, d: v.d })),
    selectedRoomId: roomEditable ? selRoom?.id : undefined,
    selectedSpotId: selection.spotId,
    tol: HIT_PX / k,
    markerRadius: MARKER_PX / k,
    rotateHandleGap: 22 / k,
  })

  // ───── 좌표 ─────
  const local = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const toPlan = (s: Vec2) => screenToPlan(camRef.current, s)
  const snapDraw = (p: Vec2, alt: boolean, exclude?: { roomId: Id; index: number }): SnapResult =>
    alt ? { point: p, kind: 'none' } : snapToFeatures(p, rooms, HIT_PX / k, SNAP_GRID, { exclude })

  const selectRoom = (id?: Id) => {
    setOpeningId(undefined)
    select(id ? { roomId: id } : {})
  }
  const selectSpot = (id: Id) => {
    const s = useStore.getState().home.spots.find((x) => x.id === id)
    setOpeningId(undefined)
    select({ roomId: s?.roomId, spotId: id })
  }
  const selectOpening = (id: Id) => {
    const o = useStore.getState().home.openings.find((x) => x.id === id)
    select({ roomId: o?.roomId })
    setOpeningId(id)
  }

  // ───── 다각형 닫기 ─────
  const closePolygon = (pts = poly) => {
    if (!isValidPolygon(pts)) {
      if (pts.length) flash('점이 3개 이상이어야 방이 돼요')
      return
    }
    act.createRoom(pts)
    setPoly([])
    setTool('select')
  }

  // ───── 포인터 ─────
  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return
    const pos = local(e)
    pointers.current.set(e.pointerId, pos)
    svgRef.current?.setPointerCapture(e.pointerId)

    if (pointers.current.size === 2) {
      // 두 손가락: 하던 끌기를 버리고 핀치로
      const [[a, pa], [b, pb]] = [...pointers.current.entries()]
      gesture.current = { kind: 'pinch', a, b, startDist: dist(pa, pb), startMid: mid(pa, pb), cam: camRef.current }
      setDrag(null)
      setRectDraft(null)
      return
    }
    if (pointers.current.size > 2) return

    const plan = toPlan(pos)
    if (popover) setPopover(null)

    if (e.button === 1 || spaceHeld) {
      e.preventDefault()
      gesture.current = { kind: 'pan', id: e.pointerId, start: pos, cam: camRef.current, moved: false }
      return
    }

    switch (tool) {
      case 'select': {
        const hit = hitTest(plan, hitScene())
        if (hit?.type === 'rotate') {
          gesture.current = { kind: 'rotate', id: e.pointerId, spotId: hit.spotId }
        } else if (hit?.type === 'vertex') {
          gesture.current = { kind: 'vertex', id: e.pointerId, roomId: hit.roomId, index: hit.index, moved: false }
        } else if (hit?.type === 'spot') {
          const s = spots.find((x) => x.id === hit.spotId)!
          selectSpot(hit.spotId)
          gesture.current = { kind: 'spot', id: e.pointerId, spotId: hit.spotId, grab: { x: plan.x - s.position.x, y: plan.y - s.position.y }, start: pos, moved: false }
        } else if (hit?.type === 'opening') {
          selectOpening(hit.openingId)
          gesture.current = { kind: 'opening', id: e.pointerId, openingId: hit.openingId, start: pos, moved: false }
        } else if (hit?.type === 'room' && roomEditable && selRoom?.id === hit.roomId) {
          // 이미 고른 방만 통째로 끈다. 아니면 빈 곳처럼 화면 이동
          gesture.current = { kind: 'room', id: e.pointerId, roomId: hit.roomId, startPlan: plan, start: pos, moved: false }
        } else {
          gesture.current = {
            kind: 'pan',
            id: e.pointerId,
            start: pos,
            cam: camRef.current,
            moved: false,
            click: hit?.type === 'room' ? { type: 'room', roomId: hit.roomId } : undefined,
          }
        }
        return
      }
      case 'rect': {
        const s = snapDraw(plan, e.altKey).point
        gesture.current = { kind: 'rect', id: e.pointerId, start: s }
        setRectDraft({ a: s, b: s })
        return
      }
      default: {
        // 터치는 핀치일 수도 있으니 손을 뗄 때 반영한다
        if (e.pointerType === 'touch') {
          gesture.current = { kind: 'tap', id: e.pointerId, start: pos, alt: e.altKey, shift: e.shiftKey, moved: false }
          return
        }
        runTool(pos, e.altKey, e.shiftKey)
      }
    }
  }

  /** 점 찍는 그리기 도구(다각형·문·창·자리·재기)의 한 번 누름을 반영 */
  const runTool = (pos: Vec2, alt: boolean, shift: boolean) => {
    const plan = toPlan(pos)
    switch (tool) {
      case 'polygon': {
        let p = snapDraw(plan, alt).point
        if (shift && poly.length) p = constrainAngle(poly[poly.length - 1], p)
        if (poly.length >= 3 && dist(p, poly[0]) < 12 / k) {
          closePolygon()
          return
        }
        if (poly.length && dist(p, poly[poly.length - 1]) < 1) return
        setPoly([...poly, p])
        return
      }
      case 'door':
      case 'window': {
        const hit = nearestEdge(plan, rooms, (HIT_PX * 2.5) / k)
        if (!hit) {
          flash('방의 벽 가까이를 눌러 주세요')
          return
        }
        const id = act.addOpening(tool, hit)
        if (!id) flash('벽이 너무 짧아요')
        else selectOpening(id)
        return
      }
      case 'spot': {
        const room = roomAt(plan, rooms)
        if (!room) {
          flash('방 안을 눌러 주세요')
          return
        }
        setPopover({ x: pos.x, y: pos.y, roomId: room.id, position: alt ? round1(plan) : snapPoint(plan, SNAP_GRID) })
        return
      }
      case 'measure': {
        const p = snapDraw(plan, alt).point
        if (!measure || measure.fixed) setMeasure({ a: p, b: p, fixed: false })
        else setMeasure({ ...measure, b: shift ? constrainAngle(measure.a, p) : p, fixed: true })
        return
      }
    }
  }

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const pos = local(e)
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, pos)
    const g = gesture.current
    const plan = toPlan(pos)

    if (g?.kind === 'pinch') {
      const pa = pointers.current.get(g.a)
      const pb = pointers.current.get(g.b)
      if (!pa || !pb) return
      const m = mid(pa, pb)
      const factor = dist(pa, pb) / (g.startDist || 1)
      const moved = { ...g.cam, x: g.cam.x + (m.x - g.startMid.x), y: g.cam.y + (m.y - g.startMid.y) }
      setCam(zoomAt(moved, m, factor))
      return
    }

    if (!g) {
      // 도구 미리보기
      if (tool === 'select') return
      if (tool === 'door' || tool === 'window') {
        setHoverPlan(plan)
        return
      }
      if (tool === 'spot') return
      let s = snapDraw(plan, e.altKey)
      if (tool === 'polygon' && e.shiftKey && poly.length) s = { point: constrainAngle(poly[poly.length - 1], s.point), kind: 'none' }
      setHover(s)
      if (tool === 'measure' && measure && !measure.fixed) setMeasure({ ...measure, b: e.shiftKey ? constrainAngle(measure.a, s.point) : s.point })
      return
    }
    if (g.id !== e.pointerId) return

    const beyond = (start: Vec2) => dist(start, pos) > DRAG_PX

    switch (g.kind) {
      case 'pan': {
        if (!g.moved && !beyond(g.start)) return
        if (!g.moved) setPanning(true)
        g.moved = true
        setCam({ ...g.cam, x: g.cam.x + pos.x - g.start.x, y: g.cam.y + pos.y - g.start.y })
        return
      }
      case 'spot': {
        if (!g.moved && !beyond(g.start)) return
        g.moved = true
        const raw = { x: plan.x - g.grab.x, y: plan.y - g.grab.y }
        setDrag({ spot: { id: g.spotId, position: e.altKey ? round1(raw) : snapPoint(raw, SNAP_GRID) } })
        return
      }
      case 'rotate': {
        const s = spots.find((x) => x.id === g.spotId)
        if (!s) return
        const a = angleFromHandle(s.position, plan)
        setDrag({ spot: { id: g.spotId, rotation: e.altKey ? Math.round(a) : normalizeDeg(snapValue(a, 15)) } })
        return
      }
      case 'vertex': {
        const r = rooms.find((x) => x.id === g.roomId)
        if (!r) return
        g.moved = true
        let p = snapDraw(plan, e.altKey, { roomId: r.id, index: g.index }).point
        if (e.shiftKey) {
          const prev = r.points[(g.index - 1 + r.points.length) % r.points.length]
          p = constrainAngle(prev, p)
        }
        const pts = r.points.map((q, i) => (i === g.index ? p : q))
        setDrag({ room: { id: r.id, points: pts } })
        return
      }
      case 'room': {
        if (!g.moved && !beyond(g.start)) return
        g.moved = true
        const r = rooms.find((x) => x.id === g.roomId)
        if (!r) return
        const step = e.altKey ? 1 : SNAP_GRID
        const dx = snapValue(plan.x - g.startPlan.x, step)
        const dy = snapValue(plan.y - g.startPlan.y, step)
        setDrag({ room: { id: r.id, points: translatePoints(r.points, dx, dy), dx, dy } })
        return
      }
      case 'opening': {
        if (!g.moved && !beyond(g.start)) return
        g.moved = true
        const o = openings.find((x) => x.id === g.openingId)
        const r = o && rooms.find((x) => x.id === o.roomId)
        if (!o || !r || o.edgeIndex >= r.points.length) return
        const ed = edge(r.points, o.edgeIndex)
        const along = projectOnSegment(plan, ed.a, ed.b).along
        const off = clampOpeningOffset(e.altKey ? Math.round(along) : snapValue(along, SNAP_GRID), o.width, ed.length)
        setDrag({ opening: { id: o.id, offset: off } })
        return
      }
      case 'tap': {
        if (beyond(g.start)) g.moved = true
        return
      }
      case 'rect': {
        const s = snapDraw(plan, e.altKey)
        setHover(s)
        setRectDraft({ a: g.start, b: s.point })
        return
      }
    }
  }

  const endGesture = (e: RPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    pointers.current.delete(e.pointerId)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch') {
      if (pointers.current.size < 2) gesture.current = null
      return
    }
    if (g.id !== e.pointerId) return
    gesture.current = null
    setPanning(false)
    const preview = dragRef.current
    setDrag(null)
    if (cancelled) {
      setRectDraft(null)
      return
    }

    switch (g.kind) {
      case 'tap':
        if (!g.moved) runTool(g.start, g.alt, g.shift)
        return
      case 'pan':
        if (!g.moved) {
          if (g.click) selectRoom(g.click.roomId)
          else selectRoom(undefined)
        }
        return
      case 'spot': {
        const pos = preview?.spot?.position
        const s = spots.find((x) => x.id === g.spotId)
        if (!g.moved || !pos || !s) return
        const c = constrainToRooms(pos, rooms, s.roomId)
        act.updateSpot(s.id, { position: c.point, roomId: c.roomId })
        if (c.roomId !== s.roomId) {
          const r = rooms.find((x) => x.id === c.roomId)
          flash(`${r?.name ?? '다른 방'}(으)로 옮겼어요`)
          select({ roomId: c.roomId, spotId: s.id })
        }
        return
      }
      case 'rotate': {
        const rot = preview?.spot?.rotation
        if (rot !== undefined) act.updateSpot(g.spotId, { rotation: rot })
        return
      }
      case 'vertex': {
        const pts = preview?.room?.points
        if (!pts) return
        if (!isValidPolygon(pts)) {
          flash('방 모양이 너무 작거나 꼬였어요')
          return
        }
        act.setRoomPoints(g.roomId, pts)
        return
      }
      case 'room': {
        const r = preview?.room
        if (g.moved && r?.dx !== undefined) act.moveRoom(g.roomId, r.dx, r.dy ?? 0)
        return
      }
      case 'opening': {
        const o = preview?.opening
        if (g.moved && o) act.updateOpening(o.id, { offset: o.offset })
        return
      }
      case 'rect': {
        const d = rectRef.current
        setRectDraft(null)
        if (!d) return
        const w = Math.abs(d.b.x - d.a.x)
        const h = Math.abs(d.b.y - d.a.y)
        if (w < 30 || h < 30) {
          flash('끌어서 그려 주세요 (30cm 이상)')
          return
        }
        act.createRoom(rectFromCorners(d.a, d.b))
        setTool('select')
        return
      }
    }
  }

  const onDoubleClick = () => {
    if (tool === 'polygon') closePolygon()
  }

  // ───── 휠 ─────
  const onWheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault()
    const pos = local(e)
    // 트랙패드 핀치는 ctrlKey가 붙어 온다. 가로 성분이 큰 스크롤은 화면 이동
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.6) {
      setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }))
      return
    }
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1
    const dy = e.deltaY * unit
    const factor = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018))
    setCam((c) => zoomAt(c, pos, factor))
  })
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const h = (e: WheelEvent) => onWheel(e)
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [])

  // ───── 키보드 ─────
  const zoomBy = useCallback((f: number) => animateTo(zoomAt(camRef.current, { x: size.w / 2, y: size.h / 2 }, f), 160), [animateTo, camRef, size.w, size.h])

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return
    // 다른 모듈이 띄운 모달(제품 고르기 등) 안에서 누른 키는 평면도와 무관
    if (e.target instanceof Element && e.target.closest('[role="dialog"], dialog, [aria-modal="true"]')) return
    if (document.querySelector('dialog[open], [aria-modal="true"]')) return
    if (popover) {
      if (e.key === 'Escape') setPopover(null)
      return
    }
    const mod = e.metaKey || e.ctrlKey
    const key = e.key

    if (mod && (key === 'z' || key === 'Z')) {
      e.preventDefault()
      if (e.shiftKey) {
        if (!redo()) flash('다시 할 작업이 없어요')
      } else if (!undo()) flash('되돌릴 작업이 없어요')
      setOpeningId(undefined)
      return
    }
    if (mod && (key === 'y' || key === 'Y')) {
      e.preventDefault()
      if (!redo()) flash('다시 할 작업이 없어요')
      return
    }
    if (mod || e.altKey) return

    if (key === ' ') {
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return
      e.preventDefault()
      setSpaceHeld(true)
      return
    }
    if (key === 'Escape') {
      if (poly.length) setPoly([])
      else if (measure) setMeasure(null)
      else if (tool !== 'select') setTool('select')
      else selectRoom(undefined)
      return
    }
    if (key === 'Enter' && tool === 'polygon') {
      e.preventDefault()
      closePolygon()
      return
    }
    if (key === 'Backspace' && tool === 'polygon' && poly.length) {
      e.preventDefault()
      setPoly(poly.slice(0, -1))
      return
    }
    // 그리기 도구 중에는 선택된 것을 지우거나 옮기지 않는다(점 지우다 방을 지우는 사고 방지)
    if ((key === 'Delete' || key === 'Backspace') && tool === 'select') {
      if (selection.spotId) act.deleteSpot(selection.spotId)
      else if (openingId) {
        act.deleteOpening(openingId)
        setOpeningId(undefined)
      } else if (selection.roomId) act.deleteRoom(selection.roomId)
      else return
      e.preventDefault()
      return
    }
    const lower = key.toLowerCase()
    if (lower === 'r' && tool === 'select' && selection.spotId) {
      act.rotateSpot(selection.spotId, e.shiftKey ? -15 : 15)
      return
    }
    if (key.startsWith('Arrow')) {
      const step = e.shiftKey ? 50 : SNAP_GRID
      const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0
      const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0
      if (tool !== 'select') {
        setCam((c) => ({ ...c, x: c.x - dx * 4, y: c.y - dy * 4 }))
      } else if (selection.spotId) {
        const s = useStore.getState().home.spots.find((x) => x.id === selection.spotId)
        if (s) act.updateSpot(s.id, { position: { x: s.position.x + dx, y: s.position.y + dy } }, `nudge:${s.id}`)
      } else if (openingId) {
        const o = useStore.getState().home.openings.find((x) => x.id === openingId)
        const r = o && rooms.find((x) => x.id === o.roomId)
        if (o && r && o.edgeIndex < r.points.length) {
          const ed = edge(r.points, o.edgeIndex)
          const along = dx * ed.dir.x + dy * ed.dir.y || dx + dy
          act.updateOpening(o.id, { offset: clampOpeningOffset(o.offset + along, o.width, ed.length) }, `nudge:${o.id}`)
        }
      } else if (selection.roomId) {
        act.moveRoom(selection.roomId, dx, dy)
      } else {
        setCam((c) => ({ ...c, x: c.x - dx * 4, y: c.y - dy * 4 }))
      }
      e.preventDefault()
      return
    }
    if (e.shiftKey && lower !== 'r') return
    const toolKey: Record<string, Tool> = { v: 'select', r: 'rect', p: 'polygon', d: 'door', w: 'window', s: 'spot', m: 'measure' }
    if (toolKey[lower]) {
      setTool(toolKey[lower])
      return
    }
    if (lower === 'f' || key === '0') fit(true)
    else if (key === '=' || key === '+') zoomBy(1.35)
    else if (key === '-' || key === '_') zoomBy(1 / 1.35)
  })
  const onKeyUp = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === ' ') setSpaceHeld(false)
  })
  useEffect(() => {
    const d = (e: KeyboardEvent) => onKeyDown(e)
    const u = (e: KeyboardEvent) => onKeyUp(e)
    const blur = () => setSpaceHeld(false)
    window.addEventListener('keydown', d)
    window.addEventListener('keyup', u)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', d)
      window.removeEventListener('keyup', u)
      window.removeEventListener('blur', blur)
    }
  }, [])

  // ───── 도구 미리보기 ─────
  const ghost = useMemo((): ToolPreview['ghost'] => {
    if ((tool !== 'door' && tool !== 'window') || !hoverPlan) return undefined
    const hit = nearestEdge(hoverPlan, rooms, (HIT_PX * 2.5) / k)
    const room = hit && rooms.find((r) => r.id === hit.roomId)
    if (!hit || !room || hit.length < 45) return undefined
    const def = OPENING_DEFAULTS[tool]
    const width = Math.min(def.width, Math.max(40, Math.floor(hit.length - 10)))
    const opening: Opening = { id: '_ghost', kind: tool, roomId: room.id, edgeIndex: hit.edgeIndex, offset: clampOpeningOffset(hit.offset, width, hit.length), width, height: def.height, sill: def.sill }
    return { opening, room }
  }, [tool, hoverPlan, rooms, k])

  const toolPreview: ToolPreview = {
    rect: rectDraft ?? undefined,
    poly: tool === 'polygon' ? poly : undefined,
    hover: tool === 'rect' || tool === 'polygon' || tool === 'measure' ? hover : undefined,
    measure: measure ?? undefined,
    ghost,
  }

  const popRoom = popover ? rooms.find((r) => r.id === popover.roomId) : undefined
  const pickCategory = useCallback(
    (c: ProductCategory) => {
      if (!popover) return
      const room = useStore.getState().home.rooms.find((r) => r.id === popover.roomId)
      if (room) act.createSpot(c, room, popover.position)
      setPopover(null)
      setTool('select')
    },
    [popover, setTool],
  )
  const closePopover = useCallback(() => setPopover(null), [])

  const cursor =
    panning || (gesture.current?.kind === 'pan' && gesture.current.moved)
      ? 'grabbing'
      : spaceHeld
        ? 'grab'
        : tool === 'select'
          ? 'default'
          : tool === 'spot'
            ? 'cell'
            : 'crosshair'

  const measureLen = measure ? dist(measure.a, measure.b) : 0

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden rounded-xl bg-surface shadow-card">
      <svg
        ref={svgRef}
        data-plan-canvas=""
        role="application"
        aria-label="평면도 편집기. V 선택, R 사각형 방, P 다각형 방, D 문, W 창, S 자리, M 재기"
        className="block size-full touch-none select-none"
        style={{ cursor }}
        width={size.w}
        height={size.h}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endGesture(e, false)}
        onPointerCancel={(e) => endGesture(e, true)}
        onPointerLeave={() => {
          if (!gesture.current) {
            setHover(undefined)
            setHoverPlan(undefined)
          }
        }}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      >
        <GridLayer cam={cam} width={size.w} height={size.h} />
        <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
          <RoomFills rooms={effRooms} />
          <SpotsLayer views={effViews} k={k} showAnchors={layers.anchors} markerR={MARKER_PX / k} />
          <Walls rooms={effRooms} />
          <Openings rooms={effRooms} openings={effOpenings} k={k} />
          <RoomLabels rooms={effRooms} k={k} />
          {layers.dims ? <Dimensions rooms={effRooms} k={k} emphasizeRoomId={roomEditable ? selRoom?.id : undefined} /> : roomEditable && selRoom ? <Dimensions rooms={[selRoom]} k={k} emphasizeRoomId={selRoom.id} /> : null}
          <SelectionOverlay
            k={k}
            room={selRoom}
            showVertices={roomEditable && tool === 'select'}
            spot={selSpotView as SpotView | undefined}
            opening={selOpening}
            openingRoom={selOpening ? effRooms.find((r) => r.id === selOpening.roomId) : undefined}
          />
          <ToolOverlay k={k} preview={toolPreview} />
        </g>
      </svg>

      {popover && popRoom ? (
        <SpotCategoryPopover x={popover.x} y={popover.y} roomName={popRoom.name} bounds={size} onPick={pickCategory} onClose={closePopover} />
      ) : null}

      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col items-start gap-1">
          {toast ? (
            <div role="status" className="rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] text-paper shadow-pop">
              {toast}
            </div>
          ) : null}
          {tool === 'measure' && measure ? (
            <div className="rounded-lg bg-brick px-2.5 py-1 font-mono text-[12.5px] font-semibold text-white">
              {Math.round(measureLen)}cm{measure.fixed ? '' : ' …'}
            </div>
          ) : null}
          {tool === 'polygon' && poly.length ? (
            <div className="rounded-lg bg-surface/95 px-2.5 py-1 text-[12px] text-ink-2 shadow-card">점 {poly.length}개 · Enter로 닫기 · Backspace로 한 점 지우기</div>
          ) : null}
        </div>
        <div className={cx('pointer-events-auto')}>
          <ZoomControls k={k} onZoom={zoomBy} onFit={() => fit(true)} />
        </div>
      </div>
    </div>
  )
}

function mid(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function round1(p: Vec2): Vec2 {
  return { x: Math.round(p.x), y: Math.round(p.y) }
}

/** 방 맞춤이 지나치게 확대될 때 배율을 maxK로 낮추되 같은 중심을 유지 */
function fitCameraClamp(target: Camera, maxK: number, size: { w: number; h: number }): Camera {
  const cx = (size.w / 2 - target.x) / target.k
  const cy = (size.h / 2 - target.y) / target.k
  return { k: maxK, x: size.w / 2 - cx * maxK, y: size.h / 2 - cy * maxK }
}

