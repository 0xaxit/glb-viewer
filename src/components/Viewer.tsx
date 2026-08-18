import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  OrbitControls,
  useGLTF,
  useProgress,
} from '@react-three/drei'
import { MathUtils } from 'three'
import type { Group, PerspectiveCamera } from 'three'
import type { ComponentRef, RefObject } from 'react'
import { Progress } from '@/components/ui/progress'
import { cameraDirection, computeFit, DEFAULT_AZIMUTH, FOV, type ModelFit } from '@/lib/frame'
import type { ModelEntry } from '@/models'

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>

/** Imperative surface the surrounding chrome drives. */
export type ViewerHandle = {
  /** 0 = fully zoomed out, 100 = as close as the model allows. */
  setZoom: (pct: number) => void
  zoomBy: (factor: number) => void
  reset: () => void
}

/**
 * Loads a GLB and re-centres it on the origin, so orbiting always
 * revolves around the object rather than around the world origin.
 */
function Model({ url, onFit }: { url: string; onFit: (fit: ModelFit) => void }) {
  const { scene } = useGLTF(url)
  const ref = useRef<Group>(null)
  const size = useThree((s) => s.size)
  const aspect = size.width / size.height

  useEffect(() => {
    scene.traverse((obj) => {
      obj.castShadow = true
      obj.receiveShadow = true
    })
  }, [scene])

  useEffect(() => {
    const group = ref.current
    if (!group) return

    group.position.set(0, 0, 0)
    const fit = computeFit(scene, aspect)
    group.position.copy(fit.offset)
    onFit(fit)
  }, [scene, aspect, onFit])

  return (
    <group ref={ref}>
      <primitive object={scene} />
    </group>
  )
}

/**
 * Applies the fit to the camera and constrains the controls so the viewer
 * can orbit and dolly, but never pan away from — or fly inside — the model.
 */
function CameraRig({
  fit,
  controls,
  resetKey,
  azimuth,
}: {
  fit: ModelFit | null
  controls: RefObject<OrbitControlsImpl | null>
  resetKey: number
  azimuth: number
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera

  useEffect(() => {
    if (!fit) return
    const { radius, distance, maxDistance } = fit

    camera.near = Math.max(distance / 1000, radius / 1000)
    camera.far = maxDistance * 20
    camera.updateProjectionMatrix()

    const c = controls.current
    if (c) {
      c.target.set(0, 0, 0)
      c.minDistance = radius * 1.05
      c.maxDistance = maxDistance
    }

    camera.position.copy(cameraDirection(azimuth).setLength(distance))
    camera.lookAt(0, 0, 0)
    c?.update()
  }, [camera, controls, fit, resetKey, azimuth])

  return null
}

/**
 * Blender-style ground: a faint shadow-catching slab with a grid ruled over it,
 * sitting exactly at the model's underside so the object reads as standing on
 * something rather than floating in the void.
 */
function Ground({ fit }: { fit: ModelFit | null }) {
  if (!fit) return null
  const { radius, floor } = fit
  const extent = radius * 24

  return (
    <group position={[0, floor, 0]}>
      {/* Catches the key light's shadow; near-black so it only darkens.
          depthWrite off so it can't z-fight the grid lines sitting on top. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[extent, extent]} />
        <shadowMaterial transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <Grid
        position={[0, radius * 0.003, 0]}
        args={[extent, extent]}
        // Cells scale off the model so the grid reads the same at any GLB scale,
        // with a heavier line every fifth cell like Blender's floor.
        cellSize={radius / 3}
        cellThickness={0.7}
        cellColor="#2b2b33"
        sectionSize={(radius / 3) * 5}
        sectionThickness={1.3}
        sectionColor="#4b4b57"
        fadeDistance={radius * 16}
        fadeStrength={1.2}
        infiniteGrid
        followCamera={false}
      />
    </group>
  )
}

/**
 * Shown only while *this* viewer's model is still being fetched and framed.
 * `useProgress` alone is the wrong gate: it reports three.js's global loading
 * manager, so the off-screen preview forge downloading cover art would keep
 * flashing this overlay over a model that is already on screen.
 */
function LoadingOverlay({ waiting }: { waiting: boolean }) {
  const { active, progress } = useProgress()
  if (!waiting) return null
  // Progress is global too, so only trust the number while a load is running;
  // between fetch completing and the first framed render, hold at 100.
  const pct = active ? progress : 100
  return (
    <div className="bg-surface/70 absolute inset-0 grid place-items-center backdrop-blur-sm">
      <div className="flex w-56 flex-col gap-2">
        <div className="text-muted-foreground flex justify-between text-xs">
          <span>Loading model</span>
          <span className="tabular-nums">{pct.toFixed(0)}%</span>
        </div>
        <Progress value={pct} className="h-[3px]" />
      </div>
    </div>
  )
}

export function Viewer({
  model,
  handleRef,
  onZoomChange,
  azimuth = DEFAULT_AZIMUTH,
  autoRotate,
}: {
  model: ModelEntry
  handleRef: RefObject<ViewerHandle | null>
  onZoomChange: (pct: number) => void
  /** Opening angle, scored from the model's preview. Falls back to the 3/4 view. */
  azimuth?: number
  autoRotate: boolean
}) {
  const controls = useRef<OrbitControlsImpl>(null)
  const [fit, setFit] = useState<ModelFit | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const zoomAnim = useRef<number | null>(null)

  // A new model needs a fresh fit before the camera is repositioned.
  useEffect(() => {
    setFit(null)
  }, [model.url])

  const handleFit = useCallback((next: ModelFit) => setFit(next), [])

  const stopZoom = () => {
    if (zoomAnim.current !== null) cancelAnimationFrame(zoomAnim.current)
    zoomAnim.current = null
  }

  /** Move the camera to `to` units from the target, easing when asked. */
  const dollyTo = useCallback((to: number, animate: boolean) => {
    const c = controls.current
    if (!c) return

    const offset = c.object.position.clone().sub(c.target)
    const from = offset.length()
    const target = MathUtils.clamp(to, c.minDistance, c.maxDistance)
    if (Math.abs(target - from) < 1e-6) return

    stopZoom()
    const dir = offset.normalize()
    const place = (length: number) => {
      c.object.position.copy(c.target).add(dir.clone().multiplyScalar(length))
      c.update()
    }

    if (!animate) {
      place(target)
      return
    }

    const start = performance.now()
    const duration = 220
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - (1 - t) ** 3 // easeOutCubic
      place(from + (target - from) * eased)
      zoomAnim.current = t < 1 ? requestAnimationFrame(step) : null
    }
    zoomAnim.current = requestAnimationFrame(step)
  }, [])

  const reset = useCallback(() => {
    stopZoom()
    setResetKey((k) => k + 1)
  }, [])

  useEffect(() => stopZoom, [])

  /** Report the current dolly distance back as a 0–100 slider position. */
  const reportZoom = useCallback(() => {
    const c = controls.current
    if (!c) return
    const span = c.maxDistance - c.minDistance
    if (span <= 0) return
    const distance = c.object.position.distanceTo(c.target)
    onZoomChange(MathUtils.clamp(100 - ((distance - c.minDistance) / span) * 100, 0, 100))
  }, [onZoomChange])

  useEffect(() => {
    handleRef.current = {
      setZoom: (pct) => {
        const c = controls.current
        if (!c) return
        const span = c.maxDistance - c.minDistance
        dollyTo(c.minDistance + span * (1 - pct / 100), false)
      },
      zoomBy: (factor) => {
        const c = controls.current
        if (!c) return
        dollyTo(c.object.position.distanceTo(c.target) * factor, true)
      },
      reset,
    }
    return () => {
      handleRef.current = null
    }
  }, [dollyTo, handleRef, reset])

  // Sync the slider whenever a new model finishes framing.
  useEffect(() => {
    if (fit) reportZoom()
  }, [fit, resetKey, reportZoom])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return
      if (e.key === '+' || e.key === '=') handleRef.current?.zoomBy(1 / 1.25)
      else if (e.key === '-' || e.key === '_') handleRef.current?.zoomBy(1.25)
      else if (e.key.toLowerCase() === 'r') reset()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleRef, reset])

  const stageRadius = fit?.radius ?? 1
  const groundY = fit?.floor ?? -stageRadius * 0.85
  const dpr = useMemo<[number, number]>(() => [1, 2], [])

  return (
    <div className="absolute inset-0">
      <Canvas
        key={model.url}
        dpr={dpr}
        shadows
        gl={{ antialias: true }}
        camera={{ fov: FOV, position: [1, 0.55, 1] }}  /* replaced by CameraRig once framed */
      >
        <color attach="background" args={['#0e0e10']} />
        <hemisphereLight intensity={0.3} groundColor="#101012" />
        <directionalLight
          position={[stageRadius * 4, stageRadius * 6, stageRadius * 4]}
          intensity={1.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          // Ortho frustum tracks the model so the ground plane gets a crisp,
          // unclipped shadow whatever scale the GLB was authored at.
          shadow-camera-left={-stageRadius * 2}
          shadow-camera-right={stageRadius * 2}
          shadow-camera-top={stageRadius * 2}
          shadow-camera-bottom={-stageRadius * 2}
          shadow-camera-near={stageRadius * 0.1}
          shadow-camera-far={stageRadius * 20}
          shadow-bias={-0.0015}
        />
        <directionalLight
          position={[-stageRadius * 5, stageRadius * 2, -stageRadius * 3]}
          intensity={0.45}
        />

        <Suspense fallback={null}>
          <Model url={model.url} onFit={handleFit} />
          {/* Local light probe — no CDN fetch, so reflections work offline. */}
          <Environment resolution={256}>
            <Lightformer intensity={2} position={[0, 5, -9]} scale={[10, 10, 1]} />
            <Lightformer intensity={1} position={[-5, 1, -1]} scale={[10, 2, 1]} />
            <Lightformer intensity={1} position={[5, -1, -1]} scale={[10, 2, 1]} />
          </Environment>
        </Suspense>

        <Ground fit={fit} />
        <ContactShadows
          position={[0, groundY + stageRadius * 0.001, 0]}
          scale={stageRadius * 6}
          opacity={0.65}
          blur={2.4}
          far={stageRadius * 3}
        />

        <CameraRig fit={fit} controls={controls} resetKey={resetKey} azimuth={azimuth} />
        <OrbitControls
          ref={controls}
          makeDefault
          // Locked to the object: orbit + dolly only, never translate away.
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          zoomSpeed={0.8}
          rotateSpeed={0.85}
          autoRotate={autoRotate}
          autoRotateSpeed={0.9}
          onChange={reportZoom}
        />
      </Canvas>

      <LoadingOverlay waiting={fit === null} />
    </div>
  )
}
