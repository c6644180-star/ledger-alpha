import React, { useEffect, useRef, useState } from 'react'

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uEnter;
uniform float uDim;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.06 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

vec3 starfield(vec3 dir) {
  vec2 uv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0)));
  vec3 col = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 48.0 : 96.0;
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    float rnd = hash(id + float(layer) * 31.7);
    if (rnd > 0.965) {
      float d = length(gv);
      float spark = smoothstep(0.24, 0.0, d);
      float temp = fract(rnd * 71.3);
      vec3 starCol = mix(vec3(1.0, 0.72, 0.45), vec3(0.85, 0.92, 1.0), temp);
      col += starCol * spark * (layer == 0 ? 0.85 : 0.55);
    }
  }
  return col;
}

vec3 aces(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);

  // Entry animation: dramatic approach & horizon focus
  float ease = 1.0 - pow(1.0 - clamp(uEnter, 0.0, 1.0), 3.0);
  float camDist = mix(12.2, 6.45, ease);
  float camPitch = mix(0.32, 0.19, ease) + 0.025 * sin(uTime * 0.16);
  float camYaw = mix(-0.35, 0.08, ease) + uTime * 0.035;

  vec3 ro = vec3(
    camDist * sin(camYaw) * cos(camPitch),
    camDist * sin(camPitch),
    camDist * cos(camYaw) * cos(camPitch)
  );

  vec3 target = vec3(0.0, 0.0, 0.0);
  vec3 fwd = normalize(target - ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);

  float fov = mix(1.55, 1.28, ease);
  vec3 rd = normalize(fwd * fov + uv.x * right + uv.y * up);

  vec3 p = ro;
  vec3 accum = vec3(0.0);
  float trans = 1.0;
  bool captured = false;

  // Volumetric relativistic raymarch with gravitational lensing
  for (int i = 0; i < 72; i++) {
    float r = length(p);

    if (r < 0.98) {
      captured = true;
      break;
    }
    if (r > 18.0 && dot(p, rd) > 0.0) {
      break;
    }

    // Adaptive step size: tight near photon sphere, wider far away
    float dt = clamp(0.055 * r, 0.045, 0.38);

    // Gravitational deflection toward Schwarzschild center
    vec3 grav = -p / (r * r * r + 0.04);
    rd = normalize(rd + grav * (1.45 * dt));

    // Photon sphere razor ring
    float photonDist = abs(r - 1.38);
    float photonGlow = exp(-photonDist * 14.0) * 0.045 * dt;
    accum += trans * vec3(1.0, 0.56, 0.16) * photonGlow * 9.0;

    // Accretion disk volumetric slab
    float diskH = 0.085 + 0.03 * max(r - 1.4, 0.0);
    float vertical = exp(- (p.y * p.y) / (diskH * diskH));
    float radialMask = smoothstep(1.32, 1.65, r) * (1.0 - smoothstep(3.55, 4.9, r));

    if (vertical > 0.008 && radialMask > 0.004) {
      float ang = atan(p.z, p.x);
      float spin = ang + uTime * (0.62 / pow(max(r, 1.0), 0.72));

      // Multi-scale filamentary plasma texture
      float rings = fbm(vec2(r * 4.2 - uTime * 0.18, spin * 1.4));
      float streaks = fbm(vec2(r * 9.5, spin * 3.8 + rings * 1.6));
      float detail = mix(rings, streaks, 0.55);
      float filament = smoothstep(0.24, 0.88, detail);

      // Relativistic Doppler beaming (left/approaching side brighter & whiter)
      vec3 tangent = normalize(vec3(-p.z, 0.0, p.x));
      float doppler = clamp(dot(tangent, -rd) * 0.5 + 0.5, 0.0, 1.0);
      float beam = mix(0.55, 1.75, pow(doppler, 1.4));

      // Temperature gradient: white-hot inner edge -> molten orange -> deep crimson outer dust
      float heat = (1.0 - smoothstep(1.38, 4.3, r)) * (0.65 + 0.35 * filament);
      vec3 cHot = vec3(1.0, 0.92, 0.78);
      vec3 cOrange = vec3(1.0, 0.44, 0.06);
      vec3 cDeep = vec3(0.52, 0.11, 0.02);

      vec3 diskCol = mix(cDeep, cOrange, smoothstep(0.12, 0.58, heat));
      diskCol = mix(diskCol, cHot, smoothstep(0.58, 0.95, heat * beam * 0.75));

      float density = vertical * radialMask * (0.28 + 1.35 * filament) * dt * 2.35;
      float ignite = mix(0.25, 1.0, ease);

      accum += trans * diskCol * density * beam * 1.85 * ignite;
      trans *= exp(-density * 0.75);
      if (trans < 0.015) break;
    }

    p += rd * dt;
  }

  vec3 bg = vec3(0.0);
  if (!captured) {
    bg = starfield(rd) * trans;
    // Subtle dark obsidian nebula haze
    float neb = fbm(rd.xy * 2.4 + vec2(uTime * 0.01, -uTime * 0.008));
    bg += vec3(0.055, 0.022, 0.008) * neb * trans;
  }

  vec3 col = (accum + bg) * uDim;

  // Radial vignette so foreground typography stays crisp
  float vig = smoothstep(1.45, 0.25, length(uv));
  col *= mix(0.58, 1.0, vig);

  // Subtle base obsidian lift
  col += vec3(0.012, 0.010, 0.015);
  col = aces(col);
  col = pow(col, vec3(1.0 / 2.2));

  gl_FragColor = vec4(col, 1.0);
}
`

function compileShader(gl, type, src) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/**
 * Real-time GLSL raymarched 3D Black Hole with gravitational lensing,
 * relativistic orange accretion disk, and animated entry settle.
 */
export function BlackHoleScene({ variant = 'login' }) {
  const canvasRef = useRef(null)
  const [fallback, setFallback] = useState(false)
  const enterStartRef = useRef(performance.now())
  const variantRef = useRef(variant)

  useEffect(() => {
    variantRef.current = variant
    // Trigger subtle re-entry glide when transitioning between major views
    enterStartRef.current = performance.now()
  }, [variant])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
    if (!gl) {
      setFallback(true)
      return
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) {
      setFallback(true)
      return
    }

    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true)
      return
    }

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )

    const aPos = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')
    const uEnter = gl.getUniformLocation(prog, 'uEnter')
    const uDim = gl.getUniformLocation(prog, 'uDim')

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const resize = () => {
      // Cap DPR cleanly for crisp 4K/8K-grade procedural detail without overheating GPUs
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const w = Math.max(1, Math.floor(window.innerWidth * dpr))
      const h = Math.max(1, Math.floor(window.innerHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    resize()
    window.addEventListener('resize', resize)

    let raf = 0
    const startTime = performance.now()

    const draw = (now) => {
      if (document.hidden) {
        raf = requestAnimationFrame(draw)
        return
      }

      gl.useProgram(prog)
      const elapsed = reducedMotion ? 1.5 : (now - startTime) * 0.001
      const enterProgress = reducedMotion
        ? 1.0
        : Math.min((now - enterStartRef.current) / 2100, 1.0)
      const dim = variantRef.current === 'login' ? 1.05 : 0.42

      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, elapsed)
      gl.uniform1f(uEnter, enterProgress)
      gl.uniform1f(uDim, dim)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw)
      }
    }

    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [])

  if (fallback) {
    return (
      <div className={`bhFallback bhFallback--${variant}`} aria-hidden="true">
        <div className="bhFallback__disk" />
        <div className="bhFallback__core" />
      </div>
    )
  }

  return (
    <canvas
      ref={canvasRef}
      className={`blackHoleCanvas blackHoleCanvas--${variant}`}
      aria-hidden="true"
    />
  )
}
