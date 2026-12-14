import { useLayoutEffect, useRef } from 'react'

const vertex = `#version 300 es
out vec2 vUv;
void main() {
  // A single oversize triangle covers the viewport without a seam.
  vUv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`

const header = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform float uTime;
uniform float uAge;
uniform float uPixel;
uniform vec2 uResolution;
`

function compile(gl, fragment) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, header + fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env.DEV && !gl.isContextLost()) console.warn('Chart shader', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const locations = new Map()
  function set(name, value) {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
    const location = locations.get(name)
    if (typeof value === 'number') gl.uniform1f(location, value)
    else if (Array.isArray(value)) gl['uniform' + value.length + 'fv'](location, value)
    else gl.uniform1fv(location, value)
  }
  return { set, dispose: () => gl.deleteProgram(program) }
}

// HTML/SVG owns the chart data and interaction. This layer can disappear at
// any point (GPU limits, a lost context, printing) without losing either.
function mount(canvas, fragment) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let gl, program, frame, inputs, previous
  let visible = !window.IntersectionObserver
  let elapsed = 0, changed = 0
  let dirty = true
  let lost = false
  let failed = false

  function draw(now) {
    frame = null
    if (!gl) {
      gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false, depth: false, powerPreference: 'low-power' })
    }
    if (gl && !program) program = compile(gl, fragment)
    if (!program) {
      failed = true
      return
    }
    if (dirty) {
      const { clientWidth: w, clientHeight: h } = canvas
      if (!w || !h) return
      const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(750000 / (w * h)))
      const width = Math.round(w * scale), height = Math.round(h * scale)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }
      program.set('uResolution', [width, height])
      program.set('uPixel', scale)
      for (const [key, value] of Object.entries(inputs)) program.set(key, value)
    }
    if (!motion.matches) frame = requestAnimationFrame(draw)
    if (!dirty && now - previous < 32) return
    if (previous != null) elapsed += Math.min(80, now - previous) / 1000
    previous = now
    program.set('uTime', motion.matches ? 0 : elapsed)
    program.set('uAge', motion.matches ? 10 : elapsed - changed)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (dirty) canvas.dataset.ready = 'true'
    dirty = false
  }

  function refresh() {
    dirty = true
    if (visible && !document.hidden && !lost && !failed) {
      if (frame == null) frame = requestAnimationFrame(draw)
    } else {
      cancelAnimationFrame(frame)
      frame = previous = null
    }
  }
  function onLost(event) {
    event.preventDefault()
    delete canvas.dataset.ready
    program = null
    lost = true
    refresh()
  }
  function onRestore() {
    failed = lost = false
    refresh()
  }
  const resize = new ResizeObserver(refresh)
  const viewport = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  viewport?.observe(canvas)
  resize.observe(canvas)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestore)
  document.addEventListener('visibilitychange', refresh)
  motion.addEventListener('change', refresh)
  return {
    update(uniforms) {
      if (uniforms.uFocus?.some((value, axis) => value !== inputs?.uFocus?.[axis])) changed = elapsed
      inputs = uniforms
      refresh()
    },
    dispose() {
      resize.disconnect()
      viewport?.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestore)
      document.removeEventListener('visibilitychange', refresh)
      motion.removeEventListener('change', refresh)
      cancelAnimationFrame(frame)
      program?.dispose()
      if (gl) queueMicrotask(() => {
        if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
      })
      delete canvas.dataset.ready
    },
  }
}

export function ShaderCanvas({ fragment, uniforms, className }) {
  const canvas = useRef(null)
  const renderer = useRef(null)
  useLayoutEffect(() => {
    renderer.current = mount(canvas.current, fragment)
    return () => renderer.current.dispose()
  }, [fragment])
  useLayoutEffect(() => renderer.current.update(uniforms), [fragment, uniforms])
  return <canvas ref={canvas} aria-hidden="true" className={className}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
}
