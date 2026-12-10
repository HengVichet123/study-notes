import { createContext, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Edges, Html, RoundedBox, Sparkles, useCursor, useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { useNavigate } from 'react-router-dom'
import { items } from './collection'

/* Home page: a small 3D room. The desk faces a window over a city; real objects in
   the room carry AR overlays that lead to the parts of the site. Light follows the
   visitor's clock. Units are metres; the back wall (with the window) is at z = -2.6. */

const BASE = import.meta.env.BASE_URL
const AR = '#0a84ff'

type Go = { route: string } | { href: string } | { panel: 'about' | 'path' } | { lamp: true }
type Spot = { id: string; title: string; line: string; label: [number, number, number]; go: Go }

const SPOTS: Record<string, Spot> = {
  monitor: { id: 'monitor', title: 'Projects', line: `${items.length} pages: talks, reports, experiments, apps`, label: [0.15, 1.62, -2.1], go: { route: '/projects' } },
  notebooks: { id: 'notebooks', title: 'Seminar notes', line: 'HOG, SIFT, stereo, epipolar geometry', label: [0.66, 1.0, -1.85], go: { route: '/notes' } },
  shelf: { id: 'shelf', title: 'Seminar talks', line: 'DiT, Restore3D, DDPM and two book chapters', label: [-2.6, 2.05, -0.4], go: { href: `${BASE}apps/seminar-talks/` } },
  laptop: { id: 'laptop', title: 'GitHub', line: 'Code and this site', label: [-0.62, 1.12, -1.8], go: { href: 'https://github.com/HengVichet123' } },
  cork: { id: 'cork', title: 'How I got here', line: 'Phnom Penh to Toyohashi', label: [-2.25, 2.12, -2.5], go: { panel: 'path' } },
  window: { id: 'window', title: 'About me', line: 'Who I am and what I research', label: [-0.9, 2.3, -2.55], go: { panel: 'about' } },
  lamp: { id: 'lamp', title: 'Lamp', line: 'Switch it on or off', label: [0.78, 1.42, -2.1], go: { lamp: true } },
}

const TIMELINE: [string, string, string][] = [
  ['2017', 'Institute of Technology of Cambodia', 'Phnom Penh'],
  ['2020', 'MEXT scholarship, Japanese course', 'Tokyo'],
  ['2021', 'National Institute of Technology, Kitakyushu College', 'Information and systems engineering'],
  ['2024', 'Toyohashi University of Technology', 'Computer science and engineering'],
  ['2026', 'Master’s course, Kanazawa lab', 'Computer vision'],
]

/* ---------- time of day ---------- */
// 0 = night, 1 = full day, with dawn/dusk in between; from the visitor's clock.
function daylight(h: number) {
  if (h < 5 || h >= 20) return 0
  if (h < 7) return (h - 5) / 2
  if (h < 17) return 1
  return 1 - (h - 17) / 3
}
const hourNow = () => {
  const q = new URLSearchParams(window.location.search).get('hour')
  if (q !== null) return Number(q)
  const d = new Date()
  return d.getHours() + d.getMinutes() / 60
}
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t)

/* ---------- hover / select state shared by the scene ---------- */
type Ctx = { active: string | null; setActive: (id: string | null) => void; fire: (id: string) => void; touch: boolean }
const SpotCtx = createContext<Ctx>({ active: null, setActive: () => {}, fire: () => {}, touch: false })

function Hotspot({ id, children }: { id: string; children: React.ReactNode }) {
  const { active, setActive, fire, touch } = useContext(SpotCtx)
  const on = active === id
  useCursor(on && !touch)
  const inner = useRef<THREE.Group>(null)
  const [box, setBox] = useState<{ c: THREE.Vector3; s: THREE.Vector3 } | null>(null)
  useEffect(() => {
    if (!on || !inner.current) return
    const b = new THREE.Box3().setFromObject(inner.current)
    setBox({ c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()).addScalar(0.03) })
  }, [on])
  return (
    <group
      onPointerOver={(e) => { e.stopPropagation(); if (!touch) setActive(id) }}
      onPointerOut={(e) => { e.stopPropagation(); if (!touch && active === id) setActive(null) }}
      onClick={(e) => {
        e.stopPropagation()
        if (touch && active !== id) setActive(id) // first tap shows the overlay, second tap goes
        else fire(id)
      }}
    >
      <group ref={inner}>{children}</group>
      {on && box && <ARBox c={box.c} s={box.s} />}
      {on && (
        <Html position={SPOTS[id].label} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="r3-card">
            <strong>{SPOTS[id].title}</strong>
            <span>{SPOTS[id].line}</span>
            {touch && <em>Tap again to open</em>}
          </div>
        </Html>
      )}
    </group>
  )
}
/* The AR selection: a faint box with bright corner brackets around the real object. */
function ARBox({ c, s }: { c: THREE.Vector3; s: THREE.Vector3 }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (ref.current) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.006) })
  const corners = useMemo(() => {
    const pts: number[] = []
    const k = 0.22
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const p = [sx * s.x / 2, sy * s.y / 2, sz * s.z / 2]
      pts.push(...p, p[0] - sx * s.x * k, p[1], p[2])
      pts.push(...p, p[0], p[1] - sy * s.y * k, p[2])
      pts.push(...p, p[0], p[1], p[2] - sz * s.z * k)
    }
    return new Float32Array(pts)
  }, [s])
  return (
    <group ref={ref} position={c}>
      <mesh raycast={() => null}>
        <boxGeometry args={[s.x, s.y, s.z]} />
        <meshBasicMaterial color={AR} transparent opacity={0.07} depthWrite={false} toneMapped={false} />
        <Edges color={AR} transparent opacity={0.35} />
      </mesh>
      <lineSegments raycast={() => null}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[corners, 3]} /></bufferGeometry>
        <lineBasicMaterial color="#5ab0ff" toneMapped={false} />
      </lineSegments>
    </group>
  )
}
function Glow() { return null }

/* ---------- models: CC0 scans from Poly Haven (polyhaven.com), packed to .glb in public/room3d ---------- */
const M = (name: string) => `${BASE}room3d/${name}.glb`
type ModelProps = { name: string; pick?: string[]; zero?: boolean; onReady?: (o: THREE.Object3D) => void } & Omit<JSX.IntrinsicElements['group'], 'children'>
function Model({ name, pick, zero, onReady, ...props }: ModelProps) {
  const { scene } = useGLTF(M(name))
  const obj = useMemo(() => {
    let root: THREE.Object3D
    if (pick) {
      root = new THREE.Group()
      for (const n of pick) {
        const o = scene.getObjectByName(n)
        if (!o) continue
        const c = o.clone(true)
        if (zero) c.position.set(0, c.position.y, 0)
        root.add(c)
      }
    } else root = scene.clone(true)
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
    return root
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, pick?.join(), zero])
  useEffect(() => { onReady?.(obj) }, [obj, onReady])
  return <group {...props}><primitive object={obj} /></group>
}
const TEX = (f: string) => `${BASE}room3d/${f}.jpg`
function useTiled(files: string[], rx: number, ry: number) {
  const t = useTexture(files.map(TEX))
  useMemo(() => t.forEach((x, i) => {
    x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(rx, ry); x.anisotropy = 8
    if (i === 0 && files[0].endsWith('diff')) x.colorSpace = THREE.SRGBColorSpace
  }), [t, rx, ry, files])
  return t
}

/* ---------- canvas textures ---------- */
function useCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void | Promise<void>, deps: unknown[]) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [w, h])
  useEffect(() => {
    const g = (tex.image as HTMLCanvasElement).getContext('2d')!
    Promise.resolve(document.fonts?.ready).then(() => draw(g)).then(() => { tex.needsUpdate = true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return tex
}
const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src })

function ProjectsScreen() {
  const featured = ['ds1-model3', 'robot-perception-1', 'xr-psychology-1'].map((id) => items.find((i) => i.id === id)).filter((i) => i !== undefined)
  return useCanvasTexture(1280, 744, async (g) => {
    const W = 1280, H = 744
    const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#0b1d3a'); grd.addColorStop(1, '#0d4ea6')
    g.fillStyle = grd; g.fillRect(0, 0, W, H)
    g.fillStyle = '#fff'; g.font = '600 76px Jost, sans-serif'; g.fillText('Projects', 56, 112)
    g.font = '400 34px Jost, sans-serif'; g.globalAlpha = 0.8; g.fillText(`${items.length} pages`, W - 220, 108); g.globalAlpha = 1
    const imgs = await Promise.all(featured.map((it) => (it.image ? loadImg(it.image) : Promise.resolve(null))))
    const cw = (W - 56 * 2 - 28 * 2) / 3, ch = cw * 0.62
    featured.forEach((it, k) => {
      const x = 56 + k * (cw + 28), y = 170
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x, y, cw, ch)
      const im = imgs[k]
      if (im) {
        const s = Math.max(cw / im.width, ch / im.height)
        g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip()
        g.drawImage(im, x + (cw - im.width * s) / 2, y, im.width * s, im.height * s); g.restore()
      }
      g.fillStyle = '#fff'; g.font = '500 30px Jost, sans-serif'
      wrap(g, it.title, x, y + ch + 46, cw, 36)
    })
    g.globalAlpha = 0.75; g.font = '400 30px Jost, sans-serif'
    g.fillText('Talks, reports, experiments and apps from my classes', 56, H - 52); g.globalAlpha = 1
  }, [])
}
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number) {
  let line = ''
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word
    if (g.measureText(t).width > w && line) { g.fillText(line, x, y); line = word; y += lh } else line = t
  }
  g.fillText(line, x, y)
}
function CodeScreen() {
  return useCanvasTexture(640, 400, (g) => {
    g.fillStyle = '#16181d'; g.fillRect(0, 0, 640, 400)
    const cols = ['#7aa2f7', '#9ece6a', '#e0af68', '#bb9af7', '#c0caf5']
    let s = 7
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    for (let r = 0; r < 15; r++) {
      let x = 24 + (r % 4 === 0 ? 0 : 28 * Math.floor(rnd() * 3))
      for (let k = 0; k < 4 && x < 600; k++) {
        const w = 30 + rnd() * 110
        g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.globalAlpha = 0.85
        g.fillRect(x, 70 + r * 21, w, 9); x += w + 12
      }
    }
    g.globalAlpha = 1; g.fillStyle = '#c0caf5'; g.font = '500 26px Jost, sans-serif'; g.fillText('github.com/HengVichet123', 24, 40)
  }, [])
}
function BuildingFacade() {
  return useCanvasTexture(128, 256, (g) => {
    g.fillStyle = '#d9dee5'; g.fillRect(0, 0, 128, 256)
    for (let y = 6; y < 256; y += 12) for (let x = 6; x < 128; x += 12) {
      g.fillStyle = (x * 7 + y * 3) % 5 === 0 ? '#9fb6cf' : '#7f96b2'; g.fillRect(x, y, 6, 7)
    }
  }, [])
}
function BuildingWindows() {
  return useCanvasTexture(128, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256)
    let s = 3
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    for (let y = 6; y < 256; y += 12) for (let x = 6; x < 128; x += 12) {
      if (rnd() < 0.42) { g.fillStyle = rnd() < 0.8 ? '#ffd99a' : '#cfe6ff'; g.fillRect(x, y, 6, 7) }
    }
  }, [])
}

/* ---------- outside ---------- */
function Sky({ day }: { day: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
    vertexShader: 'varying float vy; void main(){ vy = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float vy; void main(){ float t = smoothstep(-0.05, 0.45, vy); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }',
    side: THREE.BackSide, depthWrite: false,
  }), [])
  const dusk = 1 - Math.abs(day - 0.5) * 2 // peaks mid-transition
  mat.uniforms.top.value = mix('#0b1430', '#4f8fd8', day)
  mat.uniforms.bottom.value = mix('#1c2440', '#cfe4f7', day).lerp(new THREE.Color('#f2a26b'), dusk * 0.55)
  return <mesh material={mat}><sphereGeometry args={[150, 32, 16]} /></mesh>
}

function City({ day }: { day: number }) {
  const winTex = BuildingWindows()
  const dayTex = BuildingFacade()
  const blds = useMemo(() => {
    let s = 11
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    const out: { p: [number, number, number]; s: [number, number, number]; c: string }[] = []
    for (let i = 0; i < 70; i++) {
      const z = -14 - rnd() * 70
      const x = (rnd() - 0.5) * (30 + (-z) * 1.1)
      const h = 8 + rnd() * 30 + (rnd() < 0.12 ? 25 : 0)
      const w = 4 + rnd() * 6
      out.push({ p: [x, -28 + h / 2, z], s: [w, h, w * (0.7 + rnd() * 0.6)], c: ['#8a97a8', '#a6b0bd', '#76869b', '#b9c0c8', '#6c7a8e'][Math.floor(rnd() * 5)] })
    }
    return out
  }, [])
  const night = 1 - day
  return (
    <group>
      <mesh position={[0, -28, -50]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[300, 120]} /><meshStandardMaterial color={mix('#1a1f2a', '#7d8794', day)} /></mesh>
      {blds.map((b, i) => (
        <mesh key={i} position={b.p}>
          <boxGeometry args={b.s} />
          {/* by day the facade lights itself (the sun is behind the city); at night only the windows glow */}
          <meshStandardMaterial color={b.c} emissive={day > 0.5 ? b.c : '#ffffff'} emissiveMap={day > 0.5 ? dayTex : winTex} emissiveIntensity={day > 0.5 ? 0.25 + day * 0.55 : 0.15 + night * 1.6} roughness={0.9} />
        </mesh>
      ))}
      <Cars night={night} />
      {night > 0.5 && <mesh position={[-38, 34, -110]}><sphereGeometry args={[3.2, 24, 16]} /><meshBasicMaterial color="#f4f1e6" toneMapped={false} /></mesh>}
      <CloudBank day={day} />
    </group>
  )
}
function Cars({ night }: { night: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 22
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ off: (i * 37.7) % 120, speed: 4 + ((i * 13) % 7), lane: i % 2 })), [])
  const m = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach((c, i) => {
      const dir = c.lane ? 1 : -1
      const x = (((c.off + t * c.speed) % 120) - 60) * dir
      m.position.set(x, -27.6, -16 - c.lane * 1.4)
      m.updateMatrix()
      ref.current!.setMatrixAt(i, m.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]}>
      <boxGeometry args={[1.2, 0.5, 0.6]} />
      <meshStandardMaterial color="#ffe2a8" emissive="#ffcf7a" emissiveIntensity={0.3 + night * 2.5} />
    </instancedMesh>
  )
}
function CloudBank({ day }: { day: number }) {
  const g = useRef<THREE.Group>(null)
  const clouds = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ x: -70 + i * 22, y: 14 + (i % 3) * 6, z: -95 - (i % 2) * 10, s: 1 + (i % 3) * 0.4 })), [])
  useFrame((_, dt) => {
    g.current!.children.forEach((c) => { c.position.x += dt * 1.2; if (c.position.x > 80) c.position.x = -80 })
  })
  const col = mix('#5a6380', '#ffffff', day)
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {[[-4, 0, 0, 4], [0, 1.2, 0, 5], [4.5, 0.2, 0, 3.6], [1.5, -0.8, 1, 3.8]].map(([x, y, z, r], k) => (
            <mesh key={k} position={[x, y, z]} scale={[1.6, 0.8, 1]}><sphereGeometry args={[r, 16, 12]} /><meshBasicMaterial color={col} transparent opacity={0.85} fog={false} /></mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/* ---------- room ---------- */
const WALL = '#f1ece4'
function Room({ day, lamp }: { day: number; lamp: boolean }) {
  const wallCol = mix('#b9b4ad', WALL, Math.max(day, lamp ? 0.55 : 0.25))
  const [wallNor] = useTiled(['beige_wall_001_nor'], 2, 2)
  const [fDiff, fNor, fRough] = useTiled(['laminate_floor_02_diff', 'laminate_floor_02_nor', 'laminate_floor_02_rough'], 3, 2.8)
  const wall = <meshStandardMaterial color={wallCol} roughness={0.95} normalMap={wallNor} normalScale={new THREE.Vector2(0.35, 0.35)} />
  return (
    <group>
      {/* floor, rug, ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[6, 5.6]} /><meshStandardMaterial map={fDiff} normalMap={fNor} roughnessMap={fRough} color="#e6d6c4" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.2, 0.005, -0.6]} receiveShadow><planeGeometry args={[2.4, 1.6]} /><meshStandardMaterial color="#d9cbb8" roughness={1} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 2.9, 0]}><planeGeometry args={[6, 5.6]} />{wall}</mesh>
      {/* back wall with a window opening: x -1.7..1.7, y 0.85..2.55 */}
      <mesh position={[-2.35, 1.45, -2.6]} receiveShadow><boxGeometry args={[1.3, 2.9, 0.1]} />{wall}</mesh>
      <mesh position={[2.35, 1.45, -2.6]} receiveShadow><boxGeometry args={[1.3, 2.9, 0.1]} />{wall}</mesh>
      <mesh position={[0, 0.425, -2.6]} receiveShadow><boxGeometry args={[3.4, 0.85, 0.1]} />{wall}</mesh>
      <mesh position={[0, 2.725, -2.6]}><boxGeometry args={[3.4, 0.35, 0.1]} />{wall}</mesh>
      {/* side walls */}
      {/* left wall, with the bathroom doorway at z -2.16..-1.34 */}
      <mesh position={[-3, 1.45, -2.38]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.44, 2.9]} />{wall}</mesh>
      <mesh position={[-3, 1.45, 0.83]} rotation={[0, Math.PI / 2, 0]} receiveShadow><planeGeometry args={[4.34, 2.9]} />{wall}</mesh>
      <mesh position={[-3, 2.485, -1.75]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.82, 0.83]} />{wall}</mesh>
      <mesh position={[3, 1.45, 0.2]} rotation={[0, -Math.PI / 2, 0]} receiveShadow><planeGeometry args={[5.6, 2.9]} />{wall}</mesh>
      {/* skirting */}
      <mesh position={[0, 0.04, -2.54]}><boxGeometry args={[6, 0.08, 0.02]} /><meshStandardMaterial color="#e4ddd2" /></mesh>
    </group>
  )
}

function WindowFrame() {
  const frame = <meshStandardMaterial color="#2b2d31" roughness={0.5} metalness={0.3} />
  return (
    <Hotspot id="window">
      <group position={[0, 1.7, -2.6]}>
        {/* glass: catches the pointer, barely visible */}
        <mesh><planeGeometry args={[3.4, 1.7]} /><meshPhysicalMaterial color="#cfe6ff" transparent opacity={0.06} roughness={0.05} /><Glow /></mesh>
        {[[-1.7, 0, 0.05, 1.7], [1.7, 0, 0.05, 1.7], [0, 0, 0.035, 1.7]].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.02]}><boxGeometry args={[w, h, 0.06]} />{frame}</mesh>
        ))}
        {[[0, 0.85], [0, -0.85], [0, 0.12]].map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0.02]}><boxGeometry args={[3.4, i === 2 ? 0.03 : 0.05, 0.06]} />{frame}</mesh>
        ))}
        {/* sill */}
        <mesh position={[0, -0.88, 0.14]}><boxGeometry args={[3.5, 0.04, 0.3]} /><meshStandardMaterial color="#e8e2d8" /></mesh>
      </group>
    </Hotspot>
  )
}

function Curtain({ x, phase }: { x: number; phase: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const base = useRef<Float32Array | null>(null)
  useFrame(({ clock }) => {
    const geo = ref.current!.geometry as THREE.PlaneGeometry
    const pos = geo.attributes.position as THREE.BufferAttribute
    if (!base.current) base.current = Float32Array.from(pos.array as Float32Array)
    const b = base.current, t = clock.elapsedTime
    const gust = 0.6 + 0.4 * Math.sin(t * 0.37 + phase) * Math.sin(t * 0.11 + phase * 2)
    for (let i = 0; i < pos.count; i++) {
      const px = b[i * 3], py = b[i * 3 + 1]
      const fold = Math.sin(px * 22) * 0.035
      const low = (0.95 - py) / 1.9 // 0 at the rail, 1 at the hem
      const wave = Math.sin(t * 1.6 + py * 3 + px * 6 + phase) * 0.06 * low * gust
      pos.setZ(i, fold + wave + low * low * 0.05 * gust)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  })
  return (
    <mesh ref={ref} position={[x, 1.62, -2.45]} castShadow>
      <planeGeometry args={[0.6, 1.95, 24, 20]} />
      <meshStandardMaterial color="#f4efe6" side={THREE.DoubleSide} transparent opacity={0.88} roughness={1} />
    </mesh>
  )
}

function Desk() {
  const [dDiff, dNor, dRough] = useTiled(['oak_veneer_01_diff', 'oak_veneer_01_nor', 'oak_veneer_01_rough'], 1.6, 0.6)
  const leg = <meshStandardMaterial color="#2d2f33" metalness={0.4} roughness={0.5} />
  return (
    <group>
      <RoundedBox args={[1.9, 0.04, 0.75]} radius={0.012} position={[0, 0.74, -1.95]} castShadow receiveShadow>
        <meshStandardMaterial map={dDiff} normalMap={dNor} roughnessMap={dRough} />
      </RoundedBox>
      {[[-0.9, -2.27], [0.9, -2.27], [-0.9, -1.63], [0.9, -1.63]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.36, z]} castShadow><boxGeometry args={[0.04, 0.72, 0.04]} />{leg}</mesh>
      ))}
      <Suspense fallback={null}><Model name="mid_century_lounge_chair" position={[2.35, 0, 1.05]} rotation={[0, -2.2, 0]} /></Suspense>
    </group>
  )
}

function Monitor() {
  const screen = ProjectsScreen()
  const { active } = useContext(SpotCtx)
  const glow = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (glow.current) glow.current.color.setScalar(THREE.MathUtils.lerp(glow.current.color.r, active === 'monitor' ? 1.15 : 0.92, 0.12))
  })
  return (
    <Hotspot id="monitor">
      <group position={[0.15, 0.76, -2.15]}>
        <RoundedBox args={[0.74, 0.44, 0.03]} radius={0.01} position={[0, 0.4, 0]} castShadow><meshStandardMaterial color="#1b1c20" roughness={0.4} /><Glow /></RoundedBox>
        <mesh position={[0, 0.4, 0.0155]}>
          <planeGeometry args={[0.7, 0.407]} />
          <meshBasicMaterial ref={glow} map={screen} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.12, -0.03]}><boxGeometry args={[0.05, 0.24, 0.03]} /><meshStandardMaterial color="#c8c9cc" metalness={0.6} roughness={0.3} /></mesh>
        <mesh position={[0, 0.005, 0]}><boxGeometry args={[0.26, 0.01, 0.18]} /><meshStandardMaterial color="#c8c9cc" metalness={0.6} roughness={0.3} /></mesh>
      </group>
      {/* keyboard and mouse */}
      <RoundedBox args={[0.42, 0.018, 0.14]} radius={0.006} position={[0.1, 0.77, -1.75]} castShadow><meshStandardMaterial color="#ececec" /></RoundedBox>
      <RoundedBox args={[0.06, 0.02, 0.1]} radius={0.01} position={[0.45, 0.77, -1.74]}><meshStandardMaterial color="#ececec" /></RoundedBox>
    </Hotspot>
  )
}

function Laptop() {
  const code = CodeScreen()
  return (
    <Hotspot id="laptop">
      <group position={[-0.6, 0.76, -1.9]} rotation={[0, 0.42, 0]}>
        <RoundedBox args={[0.34, 0.012, 0.23]} radius={0.004} castShadow><meshStandardMaterial color="#b8bcc2" metalness={0.6} roughness={0.35} /><Glow /></RoundedBox>
        <group position={[0, 0.006, -0.115]} rotation={[-0.32, 0, 0]}>
          <RoundedBox args={[0.34, 0.22, 0.008]} radius={0.004} position={[0, 0.11, 0]} castShadow><meshStandardMaterial color="#b8bcc2" metalness={0.6} roughness={0.35} /></RoundedBox>
          <mesh position={[0, 0.11, 0.0045]}><planeGeometry args={[0.31, 0.19]} /><meshBasicMaterial map={code} toneMapped={false} /></mesh>
        </group>
      </group>
    </Hotspot>
  )
}

function Notebooks() {
  return (
    <Hotspot id="notebooks">
      <Suspense fallback={null}>
        <Model name="office_notepads" pick={['office_notepads_a4_stack']} zero position={[0.62, 0.76, -1.88]} rotation={[0, -0.3, 0]} scale={0.9} />
        <Model name="office_notepads" pick={['office_notepads_yellow_pad']} zero position={[0.6, 0.79, -1.84]} rotation={[0, -0.1, 0]} scale={0.9} />
        <Model name="stationery_supplies" pick={['stationery_supplies_pencilcup']} zero position={[0.86, 0.79, -2.05]} />
      </Suspense>
    </Hotspot>
  )
}

function Lamp({ on }: { on: boolean }) {
  return (
    <Hotspot id="lamp">
      <group position={[0.75, 0.76, -2.25]} rotation={[0, LAMP_ROT, 0]}>
        <Suspense fallback={null}><Model name="desk_lamp_arm_01" /></Suspense>
        {on && <pointLight position={LAMP_BULB} intensity={1.8} distance={3.2} decay={2} color="#ffcf8a" />}
      </group>
    </Hotspot>
  )
}
const LAMP_ROT = Math.PI / 2
const LAMP_BULB: [number, number, number] = [-0.05, 0.55, -0.3]

function Plant() {
  const leaves = useRef<THREE.Object3D | null>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (leaves.current) { leaves.current.rotation.z = Math.sin(t * 1.1) * 0.025; leaves.current.rotation.x = Math.cos(t * 0.8) * 0.02 }
  })
  return (
    <Suspense fallback={null}>
      <Model name="potted_plant_02" position={[1.4, 0, -2.15]} scale={1.35} onReady={(o) => { leaves.current = o.getObjectByName('potted_plant_02_leaves') ?? null }} />
      <Model name="potted_plant_04" position={[-1.2, 0.84, -2.47]} />
      <Model name="modern_ceiling_lamp_01" position={[0.1, 2.9 - 1.173, -1.3]} />
    </Suspense>
  )
}

function Corkboard() {
  const notes: [number, number, string, number][] = [[-0.22, 0.12, '#fff7c2', 0.08], [0.08, 0.16, '#ffffff', -0.05], [0.24, -0.06, '#d8ecff', 0.1], [-0.12, -0.14, '#ffe0e0', -0.1], [0.02, -0.02, '#e7f7dc', 0.03]]
  return (
    <Hotspot id="cork">
      <group position={[-2.25, 1.65, -2.54]}>
        <RoundedBox args={[0.8, 0.6, 0.03]} radius={0.01}><meshStandardMaterial color="#b88b5c" roughness={1} /><Glow /></RoundedBox>
        {notes.map(([x, y, c, r], i) => (
          <mesh key={i} position={[x, y, 0.02]} rotation={[0, 0, r]}><planeGeometry args={[0.16, 0.2]} /><meshStandardMaterial color={c} /></mesh>
        ))}
      </group>
    </Hotspot>
  )
}

const BOOKS = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `book_encyclopedia_set_01_book${String(a + i).padStart(2, '0')}`)
function Shelf() {
  return (
    <Hotspot id="shelf">
      <group position={[-2.8, 0, -0.45]} rotation={[0, SHELF_ROT, 0]}>
        <Suspense fallback={null}>
          <Model name="wooden_display_shelves_01" />
          {SHELF_CUBBIES.map(([y, z, a, b], i) => (
            <Model key={i} name="book_encyclopedia_set_01" pick={BOOKS(a, b)} position={[0.0, y, z + 0.1 + 0.0265 * (a - 1)]} rotation={[0, Math.PI / 2, 0]} />
          ))}
        </Suspense>
      </group>
    </Hotspot>
  )
}
const SHELF_ROT = 0
// [shelf floor y, cubby centre z, first book, last book]
const SHELF_CUBBIES: [number, number, number, number][] = [[0.42, -0.36, 2, 9], [0.42, 0, 10, 17], [0.42, 0.36, 1, 6], [0.81, -0.36, 9, 16], [0.81, 0, 1, 5], [0.81, 0.36, 3, 10], [1.2, -0.36, 3, 10], [1.2, 0.36, 11, 16]]

function RightWall() {
  return (
    <group>
      {/* front door */}
      <group position={[2.97, 0, -1.2]}>
        <mesh position={[0, 1.04, 0]}><boxGeometry args={[0.05, 2.08, 0.92]} /><meshStandardMaterial color="#8b6a4e" roughness={0.7} /></mesh>
        <mesh position={[-0.01, 1.04, 0]}><boxGeometry args={[0.06, 2.14, 1.0]} /><meshStandardMaterial color="#e4ddd2" /></mesh>
        <mesh position={[-0.05, 1.0, 0.34]}><boxGeometry args={[0.04, 0.03, 0.14]} /><meshStandardMaterial color="#b0b0b0" metalness={0.8} roughness={0.3} /></mesh>
        <mesh position={[-0.35, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.55, 0.9]} /><meshStandardMaterial color="#6d6458" /></mesh>
      </group>
      {/* framed print: Angkor skyline at dusk */}
      <group position={[2.96, 1.6, 0.9]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh><boxGeometry args={[0.9, 0.62, 0.03]} /><meshStandardMaterial color="#2b2b2b" /></mesh>
        <mesh position={[0, 0, 0.017]}><planeGeometry args={[0.82, 0.54]} /><meshStandardMaterial color="#e9a46a" /></mesh>
        <mesh position={[0, -0.16, 0.018]}><planeGeometry args={[0.82, 0.22]} /><meshStandardMaterial color="#5b3b3f" /></mesh>
        {[[-0.22, 0.12], [-0.11, 0.18], [0, 0.26], [0.11, 0.18], [0.22, 0.12]].map(([x, h], i) => (
          <mesh key={i} position={[x, -0.05 + h / 2, 0.019]}><planeGeometry args={[0.06 + (i === 2 ? 0.03 : 0), h]} /><meshStandardMaterial color="#3a2a30" /></mesh>
        ))}
      </group>
      <Suspense fallback={null}><Model name="wall_clock" position={[2.97, 2.05, -0.2]} rotation={[0, -Math.PI / 2, 0]} /></Suspense>
      {/* floor lamp in the corner */}
      <group position={[2.6, 0, 2.2]}>
        <mesh position={[0, 0.75, 0]}><cylinderGeometry args={[0.015, 0.015, 1.5]} /><meshStandardMaterial color="#2d2f33" /></mesh>
        <mesh position={[0, 1.55, 0]}><cylinderGeometry args={[0.16, 0.22, 0.28, 24, 1, true]} /><meshStandardMaterial color="#efe6d6" side={THREE.DoubleSide} emissive="#ffd9a0" emissiveIntensity={0.25} /></mesh>
        <mesh position={[0, 0.01, 0]}><cylinderGeometry args={[0.16, 0.16, 0.02, 24]} /><meshStandardMaterial color="#2d2f33" /></mesh>
      </group>
    </group>
  )
}

function Bed() {
  return (
    <group position={[-2.05, 0, 1.55]}>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow><boxGeometry args={[1.85, 0.4, 2.1]} /><meshStandardMaterial color="#d7cdbf" /></mesh>
      <RoundedBox args={[1.8, 0.16, 1.6]} radius={0.06} position={[0, 0.47, 0.22]} castShadow><meshStandardMaterial color="#8fa3b8" roughness={1} /></RoundedBox>
      <RoundedBox args={[0.7, 0.14, 0.4]} radius={0.06} position={[-0.42, 0.48, -0.78]} castShadow><meshStandardMaterial color="#fbfaf7" /></RoundedBox>
      <RoundedBox args={[0.7, 0.14, 0.4]} radius={0.06} position={[0.42, 0.48, -0.78]} castShadow><meshStandardMaterial color="#fbfaf7" /></RoundedBox>
      <mesh position={[0, 0.6, -1.06]}><boxGeometry args={[1.85, 0.8, 0.06]} /><meshStandardMaterial color="#b98d62" /></mesh>
      <Suspense fallback={null}>
        <Model name="side_table_01" position={[1.3, 0, -0.75]} />
        <Model name="alarm_clock_01" position={[1.3, 0.548, -0.8]} rotation={[0, 0.5, 0]} />
      </Suspense>
    </group>
  )
}

function TileTexture() {
  return useCanvasTexture(256, 256, (g) => {
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, 256, 256)
    g.strokeStyle = '#c9cfcc'; g.lineWidth = 3
    for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke() }
  }, [])
}
function BathroomDoor({ day }: { day: number }) {
  const tiles = TileTexture()
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
  tiles.repeat.set(3, 3)
  const tile = <meshStandardMaterial map={tiles} roughness={0.4} />
  return (
    <group>
      {/* the bathroom: a small tiled box behind the doorway, x -4.4..-3 */}
      <group position={[-3.7, 0, -1.75]}>
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.4, 1.6]} /><meshStandardMaterial color="#cfd5d2" /></mesh>
        <mesh position={[-0.7, 1.45, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[1.6, 2.9]} />{tile}</mesh>
        <mesh position={[0, 1.45, -0.8]}><planeGeometry args={[1.4, 2.9]} />{tile}</mesh>
        <mesh position={[0, 1.45, 0.8]} rotation={[0, Math.PI, 0]}><planeGeometry args={[1.4, 2.9]} />{tile}</mesh>
        <mesh position={[0, 2.9, 0]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[1.4, 1.6]} /><meshStandardMaterial color="#f4f4f2" /></mesh>
        {/* sink and mirror on the far wall */}
        <RoundedBox args={[0.22, 0.12, 0.46]} radius={0.04} position={[-0.58, 0.86, 0.1]}><meshStandardMaterial color="#fbfbfb" roughness={0.2} /></RoundedBox>
        <mesh position={[-0.68, 1.42, 0.1]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.5, 0.62]} /><meshStandardMaterial color="#b9cfdc" metalness={0.6} roughness={0.08} /></mesh>
        <mesh position={[-0.2, 1.95, -0.78]}><planeGeometry args={[0.04, 0.6]} /><meshStandardMaterial color="#d8d8d8" /></mesh>
        <mesh position={[0, 2.86, 0]} rotation={[Math.PI / 2, 0, 0]}><circleGeometry args={[0.12, 24]} /><meshBasicMaterial color="#fff6e0" toneMapped={false} /></mesh>
        <pointLight position={[0, 2.5, 0]} intensity={0.6 + (1 - day) * 0.8} distance={2.2} decay={2} color="#fff2d6" />
      </group>
      {/* door frame */}
      <mesh position={[-2.98, 2.1, -1.75]}><boxGeometry args={[0.08, 0.06, 0.94]} /><meshStandardMaterial color="#e4ddd2" /></mesh>
      {[-2.19, -1.31].map((z, i) => (
        <mesh key={i} position={[-2.98, 1.04, z]}><boxGeometry args={[0.08, 2.08, 0.06]} /><meshStandardMaterial color="#e4ddd2" /></mesh>
      ))}
      {/* the door, hinged at the near jamb and swung into the bathroom */}
      <group position={[-3.0, 0, -1.34]} rotation={[0, 1.0, 0]}>
        <mesh position={[0, 1.02, -0.41]} castShadow><boxGeometry args={[0.04, 2.04, 0.82]} /><meshStandardMaterial color="#f7f4ee" /></mesh>
        <mesh position={[0.04, 1.0, -0.74]}><sphereGeometry args={[0.025, 12, 8]} /><meshStandardMaterial color="#9c9c9c" metalness={0.8} roughness={0.3} /></mesh>
      </group>
    </group>
  )
}

/* ---------- light, camera ---------- */
function Lights({ day }: { day: number }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  useFrame(({ clock }) => {
    // the sun drifts a little, so shadows of the curtains and plant creep across the desk
    const t = clock.elapsedTime * 0.03
    sun.current!.position.set(-2 + Math.sin(t) * 1.5, 4.2, -7)
  })
  const sunCol = mix('#7d93c9', '#fff1db', day)
  return (
    <>
      <hemisphereLight args={[mix('#28345a', '#dfe9f5', day), mix('#2a2420', '#b89d7e', day), 0.35 + day * 0.55]} />
      <directionalLight
        ref={sun} castShadow intensity={0.25 + day * 2.4} color={sunCol}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-camera-near={1} shadow-camera-far={20}
      />
      <ambientLight intensity={0.08} />
    </>
  )
}

/* Three fixed views. The camera only moves when the visitor picks another view. */
type View = 'left' | 'desk' | 'right'
const VIEWS: Record<View, { pos: [number, number, number]; posNarrow: [number, number, number]; look: [number, number, number]; name: string }> = {
  left: { pos: [0.5, 1.5, 0.7], posNarrow: [0.8, 1.5, 1.2], look: [-3, 1.15, -0.7], name: 'Bookshelf and bed' },
  desk: { pos: [0.12, 1.36, -0.45], posNarrow: [0.1, 1.42, 0.35], look: [0.05, 1.06, -2.3], name: 'Desk' },
  right: { pos: [-0.3, 1.5, 0.6], posNarrow: [-0.6, 1.5, 1.2], look: [3, 1.2, -0.3], name: 'Front door' },
}
const ORDER: View[] = ['left', 'desk', 'right']

function Rig({ narrow, view }: { narrow: boolean; view: View }) {
  const { camera } = useThree()
  const first = useRef(true)
  const pos = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const aim = useMemo(() => new THREE.Vector3(...VIEWS.desk.look), [])
  useFrame(({ clock }, dt) => {
    const v = VIEWS[view]
    const t = clock.elapsedTime
    // a very slow drift (a few millimetres) so the room never looks like a still picture
    pos.set(...(narrow ? v.posNarrow : v.pos)).add(look.set(Math.sin(t * 0.13) * 0.015, Math.sin(t * 0.21) * 0.008, 0))
    look.set(...v.look)
    const k = first.current ? 1 : 1 - Math.exp(-dt * 3.2)
    first.current = false
    camera.position.lerp(pos, k)
    aim.lerp(look, k)
    camera.lookAt(aim)
  })
  return null
}

function Dust({ day }: { day: number }) {
  if (day < 0.3) return null
  return <Sparkles count={40} scale={[1.6, 0.8, 0.9]} position={[0.1, 1.1, -1.75]} size={1.4} speed={0.2} opacity={0.45 * day} color="#fff6dc" noise={0.5} />
}

function Scene({ day, lamp, narrow, view }: { day: number; lamp: boolean; narrow: boolean; view: View }) {
  return (
    <>
      <Rig narrow={narrow} view={view} />
      <Lights day={day} />
      <Sky day={day} />
      <City day={day} />
      <Room day={day} lamp={lamp} />
      <WindowFrame />
      <Curtain x={-1.88} phase={0} />
      <Curtain x={1.88} phase={2.1} />
      <Desk />
      <Monitor />
      <Laptop />
      <Notebooks />
      <Lamp on={lamp} />
      <Plant />
      <Corkboard />
      <Shelf />
      <Bed />
      <RightWall />
      <BathroomDoor day={day} />
      <Dust day={day} />
    </>
  )
}

/* ---------- page ---------- */
export default function Room3D() {
  const nav = useNavigate()
  const [active, setActive] = useState<string | null>(() => new URLSearchParams(window.location.search).get('spot'))
  const [panel, setPanel] = useState<'about' | 'path' | null>(null)
  const [hour, setHour] = useState(hourNow)
  const day = daylight(hour)
  const [lamp, setLamp] = useState(day < 0.6)
  const [narrow, setNarrow] = useState(() => window.innerWidth / window.innerHeight < 1)
  const touch = useMemo(() => window.matchMedia('(hover: none)').matches, [])
  const [view, setView] = useState<View>(() => {
    const v = new URLSearchParams(window.location.search).get('view')
    return v === 'left' || v === 'right' ? v : 'desk'
  })
  const turn = (d: -1 | 1) => {
    setActive(null)
    setView((v) => ORDER[Math.min(2, Math.max(0, ORDER.indexOf(v) + d))])
  }
  const idx = ORDER.indexOf(view)

  useEffect(() => { document.title = 'Vichet HENG' }, [])
  useEffect(() => {
    const id = setInterval(() => setHour(hourNow()), 60_000)
    const onResize = () => setNarrow(window.innerWidth / window.innerHeight < 1)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setPanel(null); setActive(null) }
      if (e.key === 'ArrowLeft') turn(-1)
      if (e.key === 'ArrowRight') turn(1)
    }
    window.addEventListener('resize', onResize); window.addEventListener('keydown', onKey)
    return () => { clearInterval(id); window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey) }
  }, [])

  const fire = (id: string) => {
    const go = SPOTS[id].go
    if ('route' in go) nav(go.route)
    else if ('href' in go) window.location.href = go.href
    else if ('panel' in go) setPanel(go.panel)
    else setLamp((v) => !v)
  }

  return (
    <div className="r3">
      <SpotCtx.Provider value={{ active, setActive, fire, touch }}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0.35, 1.48, 0.75], fov: narrow ? 72 : 55, near: 0.05, far: 400 }}
          gl={{ antialias: true }}
          onPointerMissed={() => setActive(null)}
          aria-hidden="true"
        >
          <Suspense fallback={null}>
            <Scene day={day} lamp={lamp} narrow={narrow} view={view} />
          </Suspense>
        </Canvas>
      </SpotCtx.Provider>

      {/* Side arrows: show when the pointer comes near an edge (always on touch screens); click to turn. */}
      {idx > 0 && (
        <button type="button" className={'r3-turn r3-turn-l' + (touch ? ' show' : '')} onClick={() => turn(-1)} aria-label={`Turn to ${VIEWS[ORDER[idx - 1]].name}`}>
          <span className="r3-chev" aria-hidden="true">‹</span>
          <span className="r3-turn-name">{VIEWS[ORDER[idx - 1]].name}</span>
        </button>
      )}
      {idx < 2 && (
        <button type="button" className={'r3-turn r3-turn-r' + (touch ? ' show' : '')} onClick={() => turn(1)} aria-label={`Turn to ${VIEWS[ORDER[idx + 1]].name}`}>
          <span className="r3-turn-name">{VIEWS[ORDER[idx + 1]].name}</span>
          <span className="r3-chev" aria-hidden="true">›</span>
        </button>
      )}

      <header className="r3-hud">
        <h1>Vichet HENG</h1>
        <p>Computer vision and 3D data. Master’s student at Toyohashi University of Technology, from Cambodia.</p>
      </header>

      {/* The same places as plain links: keyboard and screen readers, and a fallback. */}
      <nav className="r3-links" aria-label="Places in the room">
        {Object.values(SPOTS).filter((s) => s.id !== 'lamp').map((s) => (
          <a
            key={s.id}
            href={'route' in s.go ? `#${s.go.route}` : 'href' in s.go ? s.go.href : '#'}
            onFocus={() => setActive(s.id)}
            onBlur={() => setActive(null)}
            onClick={(e) => { if ('panel' in s.go) { e.preventDefault(); fire(s.id) } }}
          >
            {s.title}
          </a>
        ))}
      </nav>

      {panel && (
        <div className="ar-panel-scrim" onClick={() => setPanel(null)}>
          <section className="ar-panel" role="dialog" aria-modal="true" aria-label={panel === 'about' ? 'About me' : 'How I got here'} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ar-close" onClick={() => setPanel(null)} aria-label="Close" autoFocus>✕</button>
            {panel === 'about' ? (
              <>
                <h2>About me</h2>
                <p>I grew up in Cambodia and came to Japan in 2020 on a MEXT scholarship. I am a master’s student in Prof. Yasushi Kanazawa’s computer vision lab at Toyohashi University of Technology.</p>
                <p>My research takes an object with missing or hidden parts and generates its complete 3D shape.</p>
                <p>This site keeps my class work: talks, reports, experiments and small apps.</p>
                <div className="ar-panel-links">
                  <button type="button" onClick={() => setPanel('path')}>How I got here</button>
                  <a href="#/projects">See my projects</a>
                </div>
              </>
            ) : (
              <>
                <h2>How I got here</h2>
                <ol className="ar-path">
                  {TIMELINE.map(([y, what, where]) => (
                    <li key={y}><span className="y">{y}</span><span className="w">{what}</span><span className="p">{where}</span></li>
                  ))}
                </ol>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
