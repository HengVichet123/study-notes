// An isometric desk: laptop with a chart, a stack of notes, a camera and a floating AR marker cube.
// Pure SVG, drawn from boxes in a 3D grid projected with the standard 30° isometric angles.

type P3 = [number, number, number]
const C = Math.cos(Math.PI / 6)
const S = 0.5
const iso = ([x, y, z]: P3): [number, number] => [(x - y) * C, (x + y) * S - z]
const pts = (ps: P3[]) => ps.map((p) => iso(p).map((v) => v.toFixed(3)).join(',')).join(' ')

interface Box {
  x: number; y: number; z: number; w: number; d: number; h: number
  top: string; left: string; right: string
  cls?: string
  extra?: (b: Box) => JSX.Element | null
}

function BoxShape({ b }: { b: Box }) {
  const { x, y, z, w, d, h } = b
  return (
    <g className={b.cls}>
      <polygon points={pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])} fill={b.left} />
      <polygon points={pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])} fill={b.right} />
      <polygon points={pts([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])} fill={b.top} />
      {b.extra?.(b)}
    </g>
  )
}

// a polyline drawn on the +y face of a box (u along x, v up)
const onFront = (b: Box, uv: [number, number][]): P3[] => uv.map(([u, v]) => [b.x + u * b.w, b.y + b.d, b.z + v * b.h])
// a polygon drawn on the top face (u along x, v along y)
const onTop = (b: Box, uv: [number, number][]): P3[] => uv.map(([u, v]) => [b.x + u * b.w, b.y + v * b.d, b.z + b.h])

const ink = '#1c1c1e'
const shade = (top: string, left: string, right: string) => ({ top, left, right })

export function IsoScene() {
  const chart: [number, number][] = [[0.1, 0.25], [0.25, 0.55], [0.4, 0.75], [0.55, 0.78], [0.7, 0.45], [0.85, 0.3]]
  const boxes: Box[] = [
    // desk
    { x: 0, y: 0, z: -0.6, w: 12, d: 9, h: 0.6, ...shade('#ffffff', '#e3e3ea', '#d1d1db') },
    // notes stack
    { x: 7.2, y: 1.2, z: 0, w: 3.4, d: 2.4, h: 0.5, ...shade('#7a78e6', '#5856d6', '#4644b0') },
    { x: 7.4, y: 1.3, z: 0.5, w: 3.2, d: 2.3, h: 0.45, ...shade('#ffb340', '#ff9500', '#d97e00') },
    {
      x: 7.3, y: 1.15, z: 0.95, w: 3.3, d: 2.4, h: 0.45, ...shade('#4da3ff', '#007aff', '#0062cc'),
      extra: (b) => <polyline points={pts(onTop(b, [[0.15, 0.3], [0.75, 0.3]]))} stroke="#fff" strokeWidth={0.08} fill="none" opacity={0.8} />,
    },
    // laptop base
    {
      x: 1.4, y: 3.6, z: 0, w: 4.6, d: 3.2, h: 0.22, ...shade('#d8d8e0', '#bfc0c9', '#a9aab5'),
      extra: (b) => <polygon points={pts(onTop(b, [[0.08, 0.12], [0.92, 0.12], [0.92, 0.62], [0.08, 0.62]]))} fill="#c6c7d0" />,
    },
    // laptop screen (thin, standing at the back edge)
    {
      x: 1.4, y: 3.4, z: 0.22, w: 4.6, d: 0.2, h: 3.1, ...shade('#bfc0c9', ink, '#a9aab5'),
      extra: (b) => (
        <g>
          <polygon points={pts(onFront(b, [[0.05, 0.07], [0.95, 0.07], [0.95, 0.93], [0.05, 0.93]]))} fill="#f6f6fb" />
          <polyline points={pts(onFront(b, chart))} fill="none" stroke="#5856d6" strokeWidth={0.12} strokeLinejoin="round" />
          <polyline points={pts(onFront(b, chart.map(([u, v]) => [u, v * 0.55 + 0.1])))} fill="none" stroke="#ff9500" strokeWidth={0.1} strokeLinejoin="round" />
          {chart.map(([u, v], i) => {
            const [cx, cy] = iso(onFront(b, [[u, v]])[0])
            return <circle key={i} cx={cx} cy={cy} r={0.12} fill="#5856d6" />
          })}
        </g>
      ),
    },
    // camera body
    {
      x: 8.2, y: 5.6, z: 0, w: 2.4, d: 1.6, h: 1.5, ...shade('#48484a', '#2c2c2e', '#1c1c1e'),
      extra: (b) => {
        const ring = (r: number): P3[] => Array.from({ length: 28 }, (_, i) => {
          const t = (i / 28) * Math.PI * 2
          return [b.x + b.w * 0.5 + r * Math.cos(t), b.y + b.d, b.z + b.h * 0.48 + r * Math.sin(t)]
        })
        return (
          <g>
            <polygon points={pts(ring(0.55))} fill="#636366" />
            <polygon points={pts(ring(0.36))} fill="#0a84ff" />
            <polygon points={pts(ring(0.14))} fill="#bfe0ff" />
          </g>
        )
      },
    },
    { x: 8.5, y: 5.75, z: 1.5, w: 0.7, d: 0.5, h: 0.3, ...shade('#636366', '#48484a', '#3a3a3c') },
  ]
  const cube: Box = {
    x: 3.6, y: 0.6, z: 3.6, w: 1.6, d: 1.6, h: 1.6, ...shade('#ffffff', '#ececf2', '#dcdce6'),
    extra: (b) => {
      const sq = (u0: number, v0: number, s: number) => onTop(b, [[u0, v0], [u0 + s, v0], [u0 + s, v0 + s], [u0, v0 + s]])
      return (
        <g fill={ink}>
          <polygon points={pts(sq(0.1, 0.1, 0.8))} />
          <polygon points={pts(sq(0.22, 0.22, 0.56))} fill="#fff" />
          <polygon points={pts(sq(0.3, 0.3, 0.18))} />
          <polygon points={pts(sq(0.52, 0.48, 0.18))} />
          <polygon points={pts(sq(0.3, 0.55, 0.12))} />
        </g>
      )
    },
  }
  // shadow of the floating cube on the desk
  const shadow = pts([[cube.x + 0.2, cube.y + 0.2, 0], [cube.x + cube.w + 0.2, cube.y + 0.2, 0], [cube.x + cube.w + 0.2, cube.y + cube.d + 0.2, 0], [cube.x + 0.2, cube.y + cube.d + 0.2, 0]])

  const all: P3[] = []
  for (const b of [...boxes, cube]) {
    for (const dx of [0, b.w]) for (const dy of [0, b.d]) for (const dz of [0, b.h]) all.push([b.x + dx, b.y + dy, b.z + dz])
  }
  const xy = all.map(iso)
  const pad = 0.6
  const minX = Math.min(...xy.map((p) => p[0])) - pad
  const maxX = Math.max(...xy.map((p) => p[0])) + pad
  const minY = Math.min(...xy.map((p) => p[1])) - pad - 0.6
  const maxY = Math.max(...xy.map((p) => p[1])) + pad

  return (
    <svg className="iso" viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} role="img" aria-label="Isometric desk with a laptop showing a chart, a stack of notes, a camera and a floating AR marker cube">
      {boxes.slice(0, 1).map((b, i) => <BoxShape key={i} b={b} />)}
      <polygon points={shadow} fill="#1c1c1e" opacity={0.08} />
      {boxes.slice(1).map((b, i) => <BoxShape key={i} b={b} />)}
      <g className="iso-float">
        <BoxShape b={cube} />
      </g>
    </svg>
  )
}
