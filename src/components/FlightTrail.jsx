import { useLayoutEffect, useState } from 'react'
import { Plane } from 'lucide-react'

// Stable seed from a string (e.g. the trip id) so each trip gets its own trail shape.
export const seedFrom = str => [...String(str || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

// Small deterministic PRNG so a trail keeps the same shape across renders/page loads.
function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

// Irregular wavy path down the middle of a W-wide strip: each bend has its own length and swing,
// with an occasional small loop-the-loop.
function trailPath(height, W, seed) {
  const rand = rng(seed)
  const cx = W / 2
  const f = n => n.toFixed(1)
  let y = 0, side = rand() < 0.5 ? -1 : 1, lastLoop = -Infinity
  let d = `M${cx} 0`
  while (y < height - 8) {
    if (rand() < 0.3 && y - lastLoop > 110 && y > 30 && y < height - 60) {
      // loop: swing out, curl back up across the line, then carry on down
      const r = 4.5 + rand() * 2.5, s = side
      lastLoop = y
      d += `C${f(cx + 2.4 * r * s)} ${f(y)} ${f(cx + 2.4 * r * s)} ${f(y + 2.2 * r)} ${f(cx + 0.3 * r * s)} ${f(y + 2.2 * r)}`
      d += `C${f(cx - 1.7 * r * s)} ${f(y + 2.2 * r)} ${f(cx - 1.5 * r * s)} ${f(y + 0.3 * r)} ${f(cx)} ${f(y + 0.8 * r)}`
      d += `C${f(cx + 1.3 * r * s)} ${f(y + 1.2 * r)} ${f(cx + 0.5 * r * s)} ${f(y + 2.8 * r)} ${f(cx)} ${f(y + 3.4 * r)}`
      y += 3.4 * r
      side = -side
      continue
    }
    const step = 18 + rand() * 26           // 18–44px per bend
    const swing = (2.5 + rand() * 6.5) * side // 2.5–9px either side
    const ny = Math.min(height, y + step)
    d += `C${f(cx + swing)} ${f(y + step * 0.3)} ${f(cx + swing)} ${f(y + step * 0.7)} ${cx} ${f(ny)}`
    y = ny
    side = rand() < 0.8 ? -side : side      // mostly alternate, sometimes bend the same way twice
  }
  return d
}

// Timeline connector drawn as an airplane's contrail. It runs from the centre of the first stop's cloud
// (hidden behind it) down to the middle of the last stop card (`listRef` = the element holding the stop
// items), where a small plane sits, nose up and to the left. Centred on the stop clouds
// (centre: 12px on phones, 18px from sm up).
const CLOUD_CENTER = 26 // cloud is placed at top-3.5 (14px) and is 24px tall
const PLANE = 24
export default function FlightTrail({ seed = 7, listRef }) {
  const [{ start, end }, setSpan] = useState({ start: CLOUD_CENTER, end: 0 })
  const TOP = start
  const W = 24

  // Measure before first paint (so the trail never pops in late), then follow size changes.
  // The trail renders before the stop list, so the list's ref may not be attached yet on the first
  // pass; retry on the next frame in that case.
  useLayoutEffect(() => {
    let ro, raf
    const setup = () => {
      const list = listRef?.current
      if (!list) { raf = requestAnimationFrame(setup); return }
      const measure = () => {
        const first = list.firstElementChild, last = list.lastElementChild
        setSpan({
          start: first ? first.offsetTop + CLOUD_CENTER : CLOUD_CENTER,
          end: last ? Math.round(last.offsetTop + last.offsetHeight / 2) : 0,
        })
      }
      measure()
      ro = new ResizeObserver(measure)
      ro.observe(list)
    }
    setup()
    return () => { cancelAnimationFrame(raf); ro?.disconnect() }
  }, [listRef])

  const GAP = 4 // space between the end of the trail and the plane
  const h = Math.max(0, end - TOP - PLANE / 2 - GAP)
  const d = h > 0 ? trailPath(h, W, seed) : ''
  const gid = `trail-grad-${seed}`

  return (
    <div aria-hidden="true" className="absolute left-0 sm:left-[6px] w-6 pointer-events-none" style={{ top: TOP, height: Math.max(0, end - TOP) + 10 }}>
      {h > 0 && (
        <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} className="overflow-visible block">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="55%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <path d={d} fill="none" stroke={`url(#${gid})`} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
      {end > 0 && (
        <Plane size={PLANE} strokeWidth={1.75} className="absolute text-sky-500 -rotate-90" style={{ left: W / 2 - PLANE / 2, top: end - TOP - PLANE / 2 }} />
      )}
    </div>
  )
}

// Stop number inside a small cloud (replaces the round badge); centred like the old badge.
export function StopCloud({ n, className = '' }) {
  return (
    <svg viewBox="0 0 34 24" width="34" height="24" className={`drop-shadow-sm ${className}`} aria-label={`Stop ${n}`}>
      <path d="M9 22h16.5a5.5 5.5 0 0 0 1.2-10.87A7.5 7.5 0 0 0 12.6 8.2 5.8 5.8 0 0 0 3.6 13.4 4.5 4.5 0 0 0 9 22Z"
        fill="white" stroke="#38bdf8" strokeWidth="1.6" strokeLinejoin="round" />
      <text x="16.5" y="18.2" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1" fontFamily="system-ui, sans-serif">{n}</text>
    </svg>
  )
}
