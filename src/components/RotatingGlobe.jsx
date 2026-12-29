import { useEffect, useRef, useState } from 'react'
import dayUrl from '../assets/earth-day.jpg'      // NASA Blue Marble (public domain)
import cloudUrl from '../assets/earth-clouds.jpg' // cloud cover as greyscale

function loadPixels(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      resolve({ w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data })
    }
    img.onerror = reject
    img.src = url
  })
}

// Realistic spinning Earth: satellite texture mapped onto a sphere, tilted axis,
// clouds drifting a little faster than the surface, fixed sunlight and atmosphere glow.
export default function RotatingGlobe({ size = 240, tilt = 23.4, viewLat = 15, speed = 8 /* deg/s */ }) {
  const canvasRef = useRef(null)
  const [ready, setReady] = useState(false)
  const pad = Math.round(size * 0.16)
  const full = size + pad * 2

  useEffect(() => {
    let frame = 0
    let cancelled = false
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const F = Math.round(full * dpr)
    const N = Math.round(size * dpr)
    const off = Math.round(pad * dpr)
    canvas.width = F
    canvas.height = F

    Promise.all([loadPixels(dayUrl), loadPixels(cloudUrl)]).then(([day, cloud]) => {
      if (cancelled) return
      const TW = day.w, TH = day.h

      // Precompute, for each pixel on the disk: texture row, base longitude, lighting.
      const T = (tilt * Math.PI) / 180, V = (viewLat * Math.PI) / 180
      const cT = Math.cos(T), sT = Math.sin(T), cV = Math.cos(V), sV = Math.sin(V)
      // Small globes (top bars) get a more frontal sun and brighter night side so they don't read as dark dots.
      const small = size < 80
      const L = small ? [-0.3, 0.3, 0.9] : [-0.45, 0.4, 0.8], Ln = Math.hypot(...L)
      const ambient = small ? 0.85 : 0.25
      const peak = small ? 1.85 : 1.45 // small globes are boosted overall; the satellite oceans are very dark
      const out = [], rows = [], lons = [], light = [], rim = [], edge = []
      const h = N / 2
      for (let py = 0; py < N; py++) {
        for (let px = 0; px < N; px++) {
          const x = (px + 0.5 - h) / h, y = (h - py - 0.5) / h
          const d2 = x * x + y * y
          if (d2 > 1) continue
          const z = Math.sqrt(1 - d2)
          // sunlight fixed in view space, soft terminator
          const diff = (x * L[0] + y * L[1] + z * L[2]) / Ln
          const t = Math.min(1, Math.max(0, (diff + 0.15) / 0.5))
          light.push(ambient + (peak - ambient) * t * t * (3 - 2 * t))
          rim.push(Math.pow(1 - z, 2.5))
          edge.push(Math.min(1, (1 - Math.sqrt(d2)) * h * 1.5)) // anti-aliased limb
          // view → body coordinates (undo axial tilt, then viewing latitude)
          const xb = x * cT - y * sT
          const yb = x * sT + y * cT
          const y2 = yb * cV + z * sV
          const z2 = -yb * sV + z * cV
          const lat = Math.asin(Math.max(-1, Math.min(1, y2)))
          rows.push(Math.min(TH - 1, Math.floor((0.5 - lat / Math.PI) * TH)) * TW)
          lons.push(Math.atan2(xb, z2) / (2 * Math.PI) + 0.5)
          out.push(((off + py) * F + off + px) * 4)
        }
      }

      const img = ctx.createImageData(F, F)
      const px = img.data
      const dd = day.data, cd = cloud.data
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      let start = null

      function draw(rot) {
        const cloudRot = rot * 1.12
        for (let k = 0; k < out.length; k++) {
          let u = lons[k] - rot
          u -= Math.floor(u)
          let cu = lons[k] - cloudRot
          cu -= Math.floor(cu)
          const ti = (rows[k] + ((u * TW) | 0)) * 4
          const c = (cd[(rows[k] + ((cu * TW) | 0)) * 4] / 255) * 0.9
          const s = light[k], a = rim[k]
          // lift the very dark satellite oceans toward a brighter blue (only bluish pixels)
          let r = dd[ti], g = dd[ti + 1], b = dd[ti + 2]
          const sea = Math.min(1, Math.max(0, (b - Math.max(r, g)) / 40))
          r += 10 * sea; g += 45 * sea; b += 85 * sea
          r = r * (1 - c) + 255 * c
          g = g * (1 - c) + 255 * c
          b = b * (1 - c) + 255 * c
          // light + blue atmospheric haze toward the limb
          r = r * s * (1 - a * 0.6) + 90 * a * s
          g = g * s * (1 - a * 0.6) + 170 * a * s
          b = b * s * (1 - a * 0.6) + 255 * a * Math.max(s, 0.35)
          const o = out[k]
          px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255 * edge[k]
        }
        ctx.putImageData(img, 0, 0)
        // atmosphere glow behind the planet
        ctx.globalCompositeOperation = 'destination-over'
        const cx = F / 2, R = N / 2
        const glow = ctx.createRadialGradient(cx, cx, R * 0.98, cx, cx, R + off)
        glow.addColorStop(0, 'rgba(96,165,250,0.6)')
        glow.addColorStop(0.3, 'rgba(59,130,246,0.2)')
        glow.addColorStop(1, 'rgba(59,130,246,0)')
        ctx.fillStyle = glow
        ctx.beginPath(); ctx.arc(cx, cx, R + off, 0, Math.PI * 2); ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
      }

      function tick(t) {
        if (start === null) start = t
        draw(0.05 + ((t - start) / 1000) * (speed / 360))
        frame = requestAnimationFrame(tick)
      }

      draw(0.05)
      setReady(true)
      if (!reduceMotion) frame = requestAnimationFrame(tick)
    }).catch(() => {})

    return () => { cancelled = true; cancelAnimationFrame(frame) }
  }, [size, tilt, viewLat, speed, pad, full])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Rotating Earth"
      style={{ width: full, height: full, margin: -pad, opacity: ready ? 1 : 0, transition: 'opacity 0.8s ease' }}
    />
  )
}
